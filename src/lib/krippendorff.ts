// krippendorff.ts
// EXACT replica of the workbook's Krippendorff's alpha (sheets 20_KAlpha_Coding,
// 21_KAlpha_Results, 22_KAlpha_Dashboard). This is standard binary nominal
// Krippendorff's alpha; the workbook just factors it into helper columns.
//
// Per label/stage:  alpha = 1 - (G * (D - 1)) / (2 * E * F)
//   D = sum of Valid_Raters      (raters who gave 0/1), over units with >= 2 raters
//   E = sum of Count_0
//   F = sum of Count_1
//   G = sum of Disagreement_Term = (2 * Count_0 * Count_1) / (Valid_Raters - 1)
//
// Alpha is computed ONLY on the 9 "main" labels below — LAUGH_MARKER,
// REACTION_MARKER, HASHTAG, MENTION, URL, and NEEDS_REVIEW are excluded.
// These 9 are exactly the labels annotators can set in the reliability task.

export const MAIN_KALPHA_LABELS = [
  "ABBR", "ORTHO", "ELONG", "CS", "EMOJI", "SLANG", "MORPH",
  "CAPS", "PUNC",
] as const;

export type Binary = 0 | 1;

/** One rater's submission for one sentence. Omit or set labels=null for NEEDS_REVIEW. */
export interface Labeling {
  sentenceId: string;
  labels: Record<string, Binary> | null; // null => abstained (NEEDS_REVIEW); rater excluded
  needsReview: boolean;
}

export type AlphaStatus =
  | "OK"
  | "Insufficient ratings"
  | "Perfect agreement, all 1; alpha undefined"
  | "Perfect agreement, all 0; alpha undefined"
  | "Insufficient variation";

export interface LabelAlpha {
  label: string;
  D: number;              // Valid Ratings (sum of Valid_Raters over included units)
  E: number;              // Total 0
  F: number;              // Total 1
  G: number;              // Observed Sum
  units: number;          // # sentences with >= 2 raters (Included? = Yes)
  status: AlphaStatus;
  alpha: number | null;   // number when status === "OK", else null
  interpretation: string; // "Reliable" | "Review Needed" | "Revise Rulebook" | status text
}

export interface AlphaReport {
  threshold: number;
  perLabel: LabelAlpha[];
  weightedAlpha: number | "Insufficient variation"; // sum(alpha*D)/sum(D) over numeric labels
  pooledAlpha: number | "Insufficient variation";   // one alpha over pooled counts
  labelsComputed: number;
  labelsReliable: number;
}

// --- exact H5 branch logic -------------------------------------------------
function alphaFromAggregates(
  D: number, E: number, F: number, G: number,
): { status: AlphaStatus; alpha: number | null } {
  if (D < 2) return { status: "Insufficient ratings", alpha: null };
  if (G === 0 && E === 0 && F > 0)
    return { status: "Perfect agreement, all 1; alpha undefined", alpha: null };
  if (G === 0 && F === 0 && E > 0)
    return { status: "Perfect agreement, all 0; alpha undefined", alpha: null };
  if (E === 0 || F === 0)
    return { status: "Insufficient variation", alpha: null };
  return { status: "OK", alpha: 1 - (G * (D - 1)) / (2 * E * F) };
}

// --- I5 interpretation bands ----------------------------------------------
function interpret(alpha: number | null, status: AlphaStatus): string {
  if (alpha === null) return status;
  if (alpha >= 0.8) return "Reliable";
  if (alpha >= 0.67) return "Review Needed";
  return "Revise Rulebook";
}

/**
 * Compute the per-label and overall alpha exactly as the workbook does,
 * for one stage (e.g. the Reliability Subset, 3 raters per sentence).
 */
export function computeAlphaReport(
  labelings: Labeling[],
  threshold = 0.8,
  labelKeys: readonly string[] = MAIN_KALPHA_LABELS,
): AlphaReport {
  // group rows by sentence
  const bySentence = new Map<string, Labeling[]>();
  for (const l of labelings) {
    const arr = bySentence.get(l.sentenceId) ?? [];
    arr.push(l);
    bySentence.set(l.sentenceId, arr);
  }

  const perLabel: LabelAlpha[] = labelKeys.map((label) => {
    let D = 0, E = 0, F = 0, G = 0, units = 0;
    for (const rows of bySentence.values()) {
      let k0 = 0, k1 = 0;
      for (const r of rows) {
        if (r.needsReview || r.labels == null) continue; // rater abstained
        const v = r.labels[label];
        if (v === 0) k0++;
        else if (v === 1) k1++;
      }
      const m = k0 + k1;         // Valid_Raters
      if (m < 2) continue;       // Included? = No
      units++;
      D += m;
      E += k0;
      F += k1;
      G += (2 * k0 * k1) / (m - 1); // Disagreement_Term
    }
    const { status, alpha } = alphaFromAggregates(D, E, F, G);
    return { label, D, E, F, G, units, status, alpha, interpretation: interpret(alpha, status) };
  });

  // Overall Weighted Alpha: sum(alpha * D) / sum(D) over labels with a numeric alpha
  let wNum = 0, wDen = 0;
  for (const r of perLabel) {
    if (r.alpha !== null) { wNum += r.alpha * r.D; wDen += r.D; }
  }
  const weightedAlpha: number | "Insufficient variation" =
    wDen === 0 ? "Insufficient variation" : wNum / wDen;

  // Overall Pooled Alpha: pool all main-label counts, then one alpha
  const sumD = perLabel.reduce((s, r) => s + r.D, 0);
  const sumE = perLabel.reduce((s, r) => s + r.E, 0);
  const sumF = perLabel.reduce((s, r) => s + r.F, 0);
  const sumG = perLabel.reduce((s, r) => s + r.G, 0);
  const pooledAlpha: number | "Insufficient variation" =
    sumD < 2 || sumE === 0 || sumF === 0
      ? "Insufficient variation"
      : 1 - (sumG * (sumD - 1)) / (2 * sumE * sumF);

  return {
    threshold,
    perLabel,
    weightedAlpha,
    pooledAlpha,
    labelsComputed: perLabel.filter((r) => r.alpha !== null).length,
    labelsReliable: perLabel.filter((r) => r.alpha !== null && r.alpha >= threshold).length,
  };
}

