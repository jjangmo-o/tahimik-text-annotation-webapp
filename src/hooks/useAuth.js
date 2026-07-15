import { useState, useEffect } from 'react';
import { supabase, getSupabaseSession, isSupabaseConfiguredFlag } from '../lib/supabase';
import { upsertUserProfile } from '../lib/supabaseData';

function normalizeRole(value) {
  return value === 'admin' || value === 'annotator' ? value : 'annotator';
}

function normalizeUser(sessionUser) {
  if (!sessionUser) return null;
  return {
    uid: sessionUser.id,
    id: sessionUser.id,
    email: sessionUser.email,
    displayName: sessionUser.user_metadata?.full_name || sessionUser.email || 'Annotator',
    photoURL: sessionUser.user_metadata?.avatar_url || null,
    role: normalizeRole(sessionUser.user_metadata?.role || sessionUser.role),
  };
}

function normalizeProfileRow(row, fallbackUser) {
  if (!row) return null;
  return {
    ...row,
    id: row.id || fallbackUser?.id || null,
    email: row.email || fallbackUser?.email || null,
    name: row.name || fallbackUser?.displayName || fallbackUser?.email || 'Annotator',
    photoURL: row.photo_url || row.photoURL || fallbackUser?.photoURL || null,
    reliabilityShuffleOrder: row.reliability_shuffle_order || row.reliabilityShuffleOrder || null,
    role: normalizeRole(row.role),
    status: row.status || 'active',
  };
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (sessionUser) => {
    const normalizedUser = normalizeUser(sessionUser);
    if (!normalizedUser) {
      setUser(null);
      setUserProfile(null);
      return;
    }

    setUser(normalizedUser);

    try {
      if (!isSupabaseConfiguredFlag) {
        const fallbackProfile = {
          id: normalizedUser.id,
          email: normalizedUser.email,
          name: normalizedUser.displayName,
          photoURL: normalizedUser.photoURL,
          role: normalizeRole(normalizedUser.role),
          reliabilityShuffleOrder: 'demo-order',
          created_at: new Date().toISOString(),
        };
        await upsertUserProfile(fallbackProfile);
        setUserProfile(fallbackProfile);
        return;
      }

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', normalizedUser.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        const profile = normalizeProfileRow(data, normalizedUser);
        if (data.role !== profile.role) {
          try {
            await upsertUserProfile(profile);
          } catch (updateError) {
            console.warn('Supabase profile role update was skipped:', updateError);
          }
        }
        setUserProfile(profile);
        return;
      }

      const fallbackProfile = {
        id: normalizedUser.id,
        email: normalizedUser.email,
        name: normalizedUser.displayName,
        photoURL: normalizedUser.photoURL,
        role: normalizeRole(normalizedUser.role),
        reliabilityShuffleOrder: 'demo-order',
        created_at: new Date().toISOString(),
      };

      try {
        await upsertUserProfile(fallbackProfile);
      } catch (insertError) {
        console.warn('Supabase profile insert was skipped:', insertError);
      }
      setUserProfile(fallbackProfile);
    } catch (err) {
      console.warn('Supabase profile lookup failed, using fallback profile.', err);
      setUserProfile({
        id: normalizedUser.id,
        email: normalizedUser.email,
        name: normalizedUser.displayName,
        photoURL: normalizedUser.photoURL,
        role: normalizeRole(normalizedUser.role),
        reliabilityShuffleOrder: 'demo-order',
      });
    }
  };

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      const { data: { session } } = await getSupabaseSession();
      if (!active) return;
      if (session?.user) {
        await loadProfile(session.user);
      } else {
        setUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    };

    initialize();

    const handleAuthChange = () => {
      if (!active) return;
      getSupabaseSession().then(({ data: { session } }) => {
        if (!active) return;
        if (session?.user) {
          loadProfile(session.user);
        } else {
          setUser(null);
          setUserProfile(null);
        }
        setLoading(false);
      });
    };

    if (isSupabaseConfiguredFlag) {
      const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (session?.user) {
          loadProfile(session.user);
        } else {
          setUser(null);
          setUserProfile(null);
        }
        setLoading(false);
      });

      window.addEventListener('tahimik-auth-changed', handleAuthChange);

      return () => {
        active = false;
        authListener?.subscription?.unsubscribe();
        window.removeEventListener('tahimik-auth-changed', handleAuthChange);
      };
    }

    window.addEventListener('tahimik-auth-changed', handleAuthChange);

    return () => {
      active = false;
      window.removeEventListener('tahimik-auth-changed', handleAuthChange);
    };
  }, []);

  const refreshProfile = async () => {
    if (!user) return;
    try {
      if (!isSupabaseConfiguredFlag) {
        setUserProfile({
          id: user.id,
          email: user.email,
          name: user.displayName,
          photoURL: user.photoURL,
          role: normalizeRole(user.role),
          reliabilityShuffleOrder: 'demo-order',
        });
        return;
      }

      const { data } = await supabase.from('users').select('*').eq('id', user.id).maybeSingle();
      if (data) {
        setUserProfile(normalizeProfileRow(data, user));
      }
    } catch (err) {
      console.warn('Profile refresh failed.', err);
    }
  };

  return { user, userProfile, loading, refreshProfile };
}
