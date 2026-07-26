import { supabase, isSupabaseConfiguredFlag } from './supabase';
import { LABEL_COLUMNS } from './supabaseSchema';
import { buildAssignmentPlan } from './assignmentPlan';
import { replaceAssignments } from './assignmentPersistence';
import { fetchAllRows, fetchRowsByIds } from './supabasePagination';
import { demoSentenceIds, shouldRemoveDemoSeeds } from './importPlanning';
import { isAssignmentAnnotator } from './annotatorFilters';

export { isAssignmentAnnotator };

function assertSupabaseOk(response, action) {
  if (response?.error) {
    throw new Error(`${action}: ${response.error.message}`);
  }
  return response;
}

function getAnnotatorSliceIndex(userProfile) {
  const marker = [userProfile?.email, userProfile?.name, userProfile?.id]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (marker.includes('annotator2')) return 1;
  if (marker.includes('annotator3')) return 2;
  if (marker.includes('annotator1')) return 0;
  const source = userProfile?.id || userProfile?.email || '';
  return Math.abs(String(source).split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 3;
}

function sliceForAnnotator(rows, userProfile) {
  const ordered = [...rows].sort((a, b) => {
    const left = a.original_index ?? 0;
    const right = b.original_index ?? 0;
    if (left !== right) return left - right;
    return String(a.id).localeCompare(String(b.id));
  });
  const chunkSize = Math.floor(ordered.length / 3);
  const remainder = ordered.length % 3;
  const slices = [chunkSize, chunkSize, chunkSize];
  for (let i = 0; i < remainder; i += 1) slices[i] += 1;
  const index = getAnnotatorSliceIndex(userProfile);
  const start = slices.slice(0, index).reduce((sum, count) => sum + count, 0);
  return ordered.slice(start, start + slices[index]);
}

export async function upsertUserProfile(profile) {
  const payload = {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    photo_url: profile.photoURL || null,
    role: profile.role || 'annotator',
    status: profile.status || 'active',
    reliability_shuffle_order: profile.reliabilityShuffleOrder || null,
  };
  return assertSupabaseOk(await supabase.from('users').upsert(payload, { onConflict: 'id' }).select().maybeSingle(), 'Save user profile');
}

export async function getSentencesForAnnotator(userProfile, task) {
  if (task === 'normalization') {
    const userId = userProfile?.id || userProfile?.uid;
    if (!userId) return [];

    let assignments = await fetchAllRows(
      supabase,
      'assignments',
      'sentence_id',
      'sentence_id',
      1000,
      (query) => query.eq('user_id', userId).eq('task', 'normalization'),
    );

    if (!assignments || assignments.length === 0) {
      try {
        await createAssignments();
        assignments = await fetchAllRows(
          supabase,
          'assignments',
          'sentence_id',
          'sentence_id',
          1000,
          (query) => query.eq('user_id', userId).eq('task', 'normalization'),
        );
      } catch (err) {
        console.warn('Assignment creation skipped; using deterministic test slice.', err);
      }
    }

    const sentenceIds = (assignments || []).map((entry) => entry.sentence_id);
    if (sentenceIds.length > 0) {
      // Reliability sentences are a SUBSET of the main set, so normalization
      // covers every assigned sentence regardless of the in_reliability flag.
      const assignedSentences = await fetchRowsByIds(
        supabase,
        'sentences',
        '*',
        'id',
        sentenceIds,
      );
      return assignedSentences.sort((left, right) => (
        (left.original_index ?? 0) - (right.original_index ?? 0)
        || String(left.id).localeCompare(String(right.id))
      ));
    }

    const fallbackRows = await fetchAllRows(supabase, 'sentences', '*', 'original_index');
    return sliceForAnnotator(fallbackRows, userProfile);
  }

  if (task === 'reliability') {
    return fetchAllRows(
      supabase,
      'sentences',
      '*',
      'original_index',
      1000,
      (query) => query.eq('in_reliability', true),
    );
  }

  return [];
}

export async function saveNormalization(userId, sentenceId, normalizedText, needsReview = false, notes = '') {
  const payload = {
    sentence_id: sentenceId,
    user_id: userId,
    normalized_text: normalizedText,
    needs_review: needsReview,
    notes,
    submitted_at: new Date().toISOString(),
  };

  const upsertResponse = assertSupabaseOk(
    await supabase
      .from('normalizations')
      .upsert(payload, { onConflict: 'sentence_id,user_id' })
      .select()
      .maybeSingle(),
    'Save normalization',
  );

  // The upsert's own .select() normally returns the saved row. Only fall
  // back to an explicit read-back when it doesn't (e.g. RLS allows insert
  // but the select needs verifying) so the common path is one round-trip.
  if (upsertResponse.data) {
    return upsertResponse;
  }

  const readBackResponse = assertSupabaseOk(
    await supabase
      .from('normalizations')
      .select('*')
      .eq('sentence_id', sentenceId)
      .eq('user_id', userId)
      .maybeSingle(),
    'Verify saved normalization',
  );

  if (!readBackResponse.data) {
    throw new Error(
      'Save normalization: row was not readable after save. Check RLS policies for normalizations select/insert/update.',
    );
  }

  return { ...upsertResponse, data: readBackResponse.data };
}

export async function saveLabeling(userId, sentenceId, labels, needsReview = false) {
  const payload = {
    sentence_id: sentenceId,
    user_id: userId,
    labels: labels || {},
    needs_review: needsReview,
    submitted_at: new Date().toISOString(),
  };
  return assertSupabaseOk(await supabase.from('labelings').upsert(payload, { onConflict: 'sentence_id,user_id' }).select().maybeSingle(), 'Save reliability labels');
}

export async function loadExistingNormalization(userId) {
  const response = await supabase.from('normalizations').select('*').eq('user_id', userId);
  assertSupabaseOk(response, 'Load existing normalizations');
  return response.data || [];
}

export async function loadExistingLabeling(userId) {
  const response = await supabase.from('labelings').select('*').eq('user_id', userId);
  assertSupabaseOk(response, 'Load existing reliability labels');
  return response.data || [];
}

// Assignment rebuilding is triggered from several places in the same tab.
// Share one in-flight run locally; the persistence layer also uses an upsert
// so concurrent tabs cannot fail when they rebuild the same assignment key.
let createAssignmentsInFlight = null;

export function createAssignments() {
  if (createAssignmentsInFlight) return createAssignmentsInFlight;
  createAssignmentsInFlight = runCreateAssignments().finally(() => {
    createAssignmentsInFlight = null;
  });
  return createAssignmentsInFlight;
}

async function runCreateAssignments() {
  const { data: annotators, error: annotatorError } = await supabase
    .from('users')
    .select('id, name, email, role, status')
    .order('name', { ascending: true });

  if (annotatorError) throw annotatorError;
  const distributionAnnotators = (annotators || []).filter(isAssignmentAnnotator).slice(0, 3);

  if (distributionAnnotators.length === 0) {
    return {
      assignments: 0,
      normalizationAssignments: 0,
      reliabilityAssignments: 0,
      annotators: 0,
    };
  }

  // Normalization covers ALL sentences; reliability-flagged ones are a subset
  // that additionally get labeled by all annotators (see below).
  const sentences = await fetchAllRows(
    supabase,
    'sentences',
    'id, original_index, in_reliability',
    'original_index',
  );

  const plan = buildAssignmentPlan(sentences, distributionAnnotators);

  await replaceAssignments(supabase, plan.assignments);

  return {
    assignments: plan.assignments.length,
    normalizationAssignments: plan.normalizationAssignments,
    reliabilityAssignments: plan.reliabilityAssignments,
    annotators: distributionAnnotators.length,
  };
}
// rows: [{ id, noisy_text }], already parsed (quote-aware) by the caller —
// no re-serialization/re-splitting here, so embedded commas/newlines in the
// text survive untouched.
//
// Reliability imports are expected to reference sentences that already exist
// from a normalization import (their Sentence_ID matches an existing row's
// id) — that's what makes reliability a subset of main rather than a
// separate pool. So a reliability-mode upsert intentionally omits
// original_index: for a matching existing row it leaves that row's ordering
// untouched and only flips in_reliability; for a brand-new row (reliability
// imported before its matching normalization row) it's left null until the
// normalization import fills it in.
export async function importSentenceRows(rows, options = {}) {
  const inReliability = Boolean(options.inReliability);
  const sentenceRows = (rows || []).map((row, index) => {
    const payload = {
      id: row.id,
      noisy_text: row.noisy_text,
      in_reliability: inReliability,
    };
    if (!inReliability) {
      payload.original_index = index;
    }
    return payload;
  });

  if (sentenceRows.length === 0) return { imported: 0 };

  if (shouldRemoveDemoSeeds(sentenceRows, isSupabaseConfiguredFlag)) {
    const { error: demoDeleteError } = await supabase
      .from('sentences')
      .delete()
      .in('id', demoSentenceIds);
    if (demoDeleteError) throw demoDeleteError;
  }

  const { error } = await supabase.from('sentences').upsert(sentenceRows, { onConflict: 'id' });
  if (error) throw error;
  return { imported: sentenceRows.length };
}

export async function loadReliabilitySummary() {
  const { data } = await supabase.from('labelings').select('sentence_id, labels');
  return data || [];
}

export async function getDatasetCounts() {
  // Return total sentences and total reliability-marked sentences
  // Try head/count query first (works with Supabase). If the client
  // doesn't return `count` (e.g. fallback local client), fall back to
  // fetching rows and using their length.
  const totalResp = await supabase.from('sentences').select('*', { count: 'exact', head: true });
  if (totalResp.error) {
    // If head/count isn't supported, fall back to selecting rows
    const { data: allRows, error: allErr } = await supabase.from('sentences').select('id');
    if (allErr) throw allErr;
    const totalCount = Array.isArray(allRows) ? allRows.length : 0;

    const { data: relRows, error: relErr } = await supabase.from('sentences').select('id').eq('in_reliability', true);
    if (relErr) throw relErr;
    const relCount = Array.isArray(relRows) ? relRows.length : 0;

    return { total: totalCount, reliability: relCount };
  }

  // If the response included a count value, use it.
  const totalCount = typeof totalResp.count === 'number' ? totalResp.count : null;

  const relResp = await supabase.from('sentences').select('*', { count: 'exact', head: true }).eq('in_reliability', true);
  const relCount = typeof relResp.count === 'number' ? relResp.count : null;

  // Final fallback: if counts are not available, request rows and compute lengths
  if (totalCount === null || relCount === null) {
    const { data: allRows, error: allErr } = await supabase.from('sentences').select('id');
    if (allErr) throw allErr;
    const finalTotal = Array.isArray(allRows) ? allRows.length : 0;

    const { data: relRows, error: relErr } = await supabase.from('sentences').select('id').eq('in_reliability', true);
    if (relErr) throw relErr;
    const finalRel = Array.isArray(relRows) ? relRows.length : 0;

    return { total: finalTotal, reliability: finalRel };
  }

  return { total: totalCount || 0, reliability: relCount || 0 };
}

export async function getAdminReliabilityReport() {
  const { data: labelings } = await supabase.from('labelings').select('sentence_id, labels, user_id');
  const { data: users } = await supabase.from('users').select('id, name').eq('role', 'annotator');

  const userMap = new Map((users || []).map((user) => [user.id, user.name]));
  const grouped = new Map();
  (labelings || []).forEach((entry) => {
    const current = grouped.get(entry.sentence_id) || [];
    current.push({ userId: entry.user_id, userName: userMap.get(entry.user_id) || entry.user_id, labels: entry.labels || {} });
    grouped.set(entry.sentence_id, current);
  });

  return Array.from(grouped.entries()).map(([sentenceId, entries]) => ({ sentenceId, entries }));
}

export function getLabelKeys() {
  return LABEL_COLUMNS;
}

// Clears every saved answer (normalizations + labelings) without touching
// the imported dataset, task distribution, or accounts - for wiping test
// answers before handing the site to real annotators, without needing to
// re-import 15k/3k sentences or re-run distribution afterward.
//
// Uses a NOT-NULL-column match-everything predicate (sentence_id is `not
// null` on both tables) rather than a sentinel-value comparison, matching
// the fix in assignmentPersistence.js - a numeric-sentinel predicate like
// `.neq('id', -1)` silently matches nothing (deletes 0 rows) once a column
// isn't the type it assumes.
export async function resetAnnotatorProgress() {
  const errors = [];

  const normResponse = await supabase.from('normalizations').delete().not('sentence_id', 'is', null);
  if (normResponse?.error) errors.push(`Normalizations: ${normResponse.error.message}`);

  const labelResponse = await supabase.from('labelings').delete().not('sentence_id', 'is', null);
  if (labelResponse?.error) errors.push(`Labelings: ${labelResponse.error.message}`);

  if (errors.length > 0) {
    throw new Error(`Failed to reset some progress: ${errors.join('; ')}`);
  }

  return { reset: true };
}

export async function deleteAllData() {
  // Keep users to preserve auth state
  const errors = [];
  
  const { error: sentenceError } = await supabase.from('sentences').delete().neq('id', -1);
  if (sentenceError) errors.push(`Sentences: ${sentenceError.message}`);
  
  const { error: normError } = await supabase.from('normalizations').delete().neq('sentence_id', -1);
  if (normError) errors.push(`Normalizations: ${normError.message}`);
  
  const { error: labelError } = await supabase.from('labelings').delete().neq('sentence_id', -1);
  if (labelError) errors.push(`Labelings: ${labelError.message}`);
  
  const { error: assignError } = await supabase.from('assignments').delete().neq('id', -1);
  if (assignError) errors.push(`Assignments: ${assignError.message}`);
  
  if (errors.length > 0) {
    throw new Error(`Failed to delete some data: ${errors.join('; ')}`);
  }
  
  return { deleted: true };
}
