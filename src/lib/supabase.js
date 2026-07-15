import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const isPlaceholderValue = (value) => !value || value.includes('placeholder');
const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey && !isPlaceholderValue(supabaseUrl) && !isPlaceholderValue(supabaseAnonKey));

if (!isSupabaseConfigured) {
  console.warn('Supabase environment variables are not configured. A local fallback mode is active until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.');
}

const KNOWN_TEST_ACCOUNTS = {
  'admin@tahimik.com': { id: 'demo-admin', password: 'Adm#74-Zenith-2026', role: 'admin', name: 'Admin User' },
  'annotator1@tahimik.com': { id: 'demo-annotator-1', password: 'A1.vega_2026!R', role: 'annotator', name: 'Annotator 1' },
  'annotator2@tahimik.com': { id: 'demo-annotator-2', password: 'Breeze@A2-4926', role: 'annotator', name: 'Annotator 2' },
  'annotator3@tahimik.com': { id: 'demo-annotator-3', password: 'Cobalt_3#Annotate', role: 'annotator', name: 'Annotator 3' },
};

function getKnownTestAccount(email, password) {
  const account = KNOWN_TEST_ACCOUNTS[(email || '').trim().toLowerCase()];
  if (!account || account.password !== (password || '').trim()) return null;
  return account;
}
const DEMO_AUTH_KEY = 'tahimik-demo-auth';
const FALLBACK_STORE_KEY = 'tahimik-fallback-store';
const AUTH_CHANGED_EVENT = 'tahimik-auth-changed';

function readDemoSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEMO_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeDemoSession(session) {
  if (typeof window === 'undefined') return;
  if (session) {
    window.localStorage.setItem(DEMO_AUTH_KEY, JSON.stringify(session));
  } else {
    window.localStorage.removeItem(DEMO_AUTH_KEY);
  }
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

function createEmptyFallbackStore() {
  return {
    users: [
      { id: 'demo-admin', email: 'admin@tahimik.com', name: 'Admin User', role: 'admin', status: 'active', created_at: new Date().toISOString() },
      { id: 'demo-annotator-1', email: 'annotator1@tahimik.com', name: 'Annotator 1', role: 'annotator', status: 'active', created_at: new Date().toISOString() },
      { id: 'demo-annotator-2', email: 'annotator2@tahimik.com', name: 'Annotator 2', role: 'annotator', status: 'active', created_at: new Date().toISOString() },
      { id: 'demo-annotator-3', email: 'annotator3@tahimik.com', name: 'Annotator 3', role: 'annotator', status: 'active', created_at: new Date().toISOString() },
    ],
    sentences: [
      { id: 'demo-s1', noisy_text: 'omg i luv u sooo muchh!!!', in_reliability: true, original_index: 0 },
      { id: 'demo-s2', noisy_text: 'plz send the file ASAPpp', in_reliability: true, original_index: 1 },
      { id: 'demo-s3', noisy_text: 'im gonna be there 2morrow lol', in_reliability: true, original_index: 2 },
    ],
    normalizations: [],
    labelings: [],
    assignments: [],
  };
}

function readFallbackStore() {
  if (typeof window === 'undefined') return createEmptyFallbackStore();
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORE_KEY);
    if (!raw) return createEmptyFallbackStore();
    const parsed = JSON.parse(raw);
    return { ...createEmptyFallbackStore(), ...parsed };
  } catch {
    return createEmptyFallbackStore();
  }
}

function writeFallbackStore(store) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(FALLBACK_STORE_KEY, JSON.stringify(store));
}

const fallbackStore = readFallbackStore();

function getTableRows(table) {
  if (!fallbackStore[table]) fallbackStore[table] = [];
  return fallbackStore[table];
}

function persistFallbackStore() {
  writeFallbackStore(fallbackStore);
}

function getConflictValue(row, conflictKey) {
  if (!conflictKey) return row.id;
  return conflictKey.split(',').map((key) => String(row[key.trim()] ?? '')).join('|');
}

function createFallbackQuery(table) {
  const query = {
    table,
    filters: [],
    sort: null,
    slice: null,
    operation: 'select',
    payload: null,
    conflictKey: null,
    columns: null,
    select(columns) {
      query.columns = columns;
      if (!['upsert', 'insert', 'delete'].includes(query.operation)) {
        query.operation = 'select';
      }
      return query;
    },
    eq(column, value) {
      query.filters.push((row) => row[column] === value);
      return query;
    },
    neq(column, value) {
      query.filters.push((row) => row[column] !== value);
      return query;
    },
    not(column, operator, value) {
      if (operator === 'is' && value === null) {
        query.filters.push((row) => row[column] !== null && row[column] !== undefined);
      } else {
        query.filters.push((row) => row[column] !== value);
      }
      return query;
    },
    in(column, values) {
      const valueSet = new Set(values || []);
      query.filters.push((row) => valueSet.has(row[column]));
      return query;
    },
    or(expression) {
      const clauses = String(expression || '')
        .split(',')
        .map((clause) => clause.trim())
        .filter(Boolean)
        .map((clause) => {
          const match = clause.match(/^([^.]*)\.ilike\.\%(.*)\%$/);
          if (!match) return null;
          const [, column, value] = match;
          const needle = value.toLowerCase();
          return (row) => String(row[column] || '').toLowerCase().includes(needle);
        })
        .filter(Boolean);
      if (clauses.length > 0) {
        query.filters.push((row) => clauses.some((clause) => clause(row)));
      }
      return query;
    },
    order(column, options = {}) {
      query.sort = { column, ascending: options.ascending !== false };
      return query;
    },
    range(from, to) {
      query.slice = { from, to };
      return query;
    },
    upsert(payload, options = {}) {
      query.operation = 'upsert';
      query.payload = payload;
      query.conflictKey = options.onConflict || null;
      return query;
    },
    insert(payload) {
      query.operation = 'insert';
      query.payload = payload;
      return query;
    },
    delete() {
      query.operation = 'delete';
      return query;
    },
    maybeSingle() {
      return Promise.resolve(query.executeSingle());
    },
    executeSingle() {
      const result = query.execute();
      const data = result.data;
      return {
        data: Array.isArray(data) ? data[0] ?? null : data,
        error: result.error,
      };
    },
    execute() {
      const rows = getTableRows(query.table);
      const filtered = rows.filter((row) => query.filters.every((filter) => filter(row)));
      const sorted = query.sort ? [...filtered].sort((a, b) => {
        const direction = query.sort.ascending ? 1 : -1;
        const left = a[query.sort.column];
        const right = b[query.sort.column];
        if (left === right) return 0;
        return left > right ? direction : -direction;
      }) : filtered;
      const paged = query.slice
        ? sorted.slice(query.slice.from, query.slice.to + 1)
        : sorted;

      switch (query.operation) {
        case 'upsert': {
          const incoming = Array.isArray(query.payload) ? query.payload : [query.payload];
          const nextRows = [...rows];
          incoming.forEach((item) => {
            const conflictValue = getConflictValue(item, query.conflictKey);
            const index = nextRows.findIndex((entry) => getConflictValue(entry, query.conflictKey) === conflictValue);
            if (index >= 0) {
              nextRows[index] = { ...nextRows[index], ...item };
            } else {
              nextRows.push(item);
            }
          });
          fallbackStore[query.table] = nextRows;
          persistFallbackStore();
          return { data: nextRows, error: null };
        }
        case 'insert': {
          const incoming = Array.isArray(query.payload) ? query.payload : [query.payload];
          const nextRows = [...rows, ...incoming];
          fallbackStore[query.table] = nextRows;
          persistFallbackStore();
          return { data: nextRows, error: null };
        }
        case 'delete': {
          const remaining = rows.filter((row) => query.filters.some((filter) => !filter(row)));
          fallbackStore[query.table] = remaining;
          persistFallbackStore();
          return { data: [], error: null };
        }
        case 'select':
        default: {
          return { data: paged, error: null, count: filtered.length };
        }
      }
    },
    then(resolve, reject) {
      return Promise.resolve(query.execute()).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(query.execute()).catch(reject);
    },
    finally(callback) {
      return Promise.resolve(query.execute()).finally(callback);
    },
  };

  return query;
}

function createFallbackSupabaseClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session: readDemoSession() } }),
      signInWithPassword: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table) => createFallbackQuery(table),
    channel: () => ({
      on() {
        return this;
      },
      subscribe() {
        return this;
      },
    }),
    removeChannel: async () => ({ status: 'ok' }),
  };
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createFallbackSupabaseClient();

export const isSupabaseConfiguredFlag = isSupabaseConfigured;
export const getSupabaseSession = async () => {
  if (!isSupabaseConfigured) {
    return { data: { session: readDemoSession() } };
  }
  return supabase.auth.getSession();
};

export const signInWithEmailPassword = async (email, password) => {
  if (!isSupabaseConfigured) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const normalizedPassword = (password || '').trim();
    if (!normalizedEmail || !normalizedPassword) {
      return { data: null, error: new Error('Please enter your email and password.') };
    }

    const account = getKnownTestAccount(normalizedEmail, normalizedPassword);
    if (!account) {
      return { data: null, error: new Error('Invalid credentials. Use the registered admin or annotator account.') };
    }

    const demoUser = {
      id: account.id,
      email: normalizedEmail,
      role: account.role,
      user_metadata: {
        full_name: account.name,
        avatar_url: null,
        role: account.role,
      },
    };

    const session = {
      user: demoUser,
      access_token: 'demo-token',
      refresh_token: 'demo-refresh',
    };

    writeDemoSession(session);
    return { data: { user: demoUser, session }, error: null };
  }

  const result = await supabase.auth.signInWithPassword({ email, password });
  if (!result.error) return result;

  const account = getKnownTestAccount(email, password);
  const message = String(result.error?.message || '').toLowerCase();
  const canBootstrap = account && (message.includes('invalid') || message.includes('credentials') || message.includes('not found'));
  if (!canBootstrap) return result;

  const signUpResult = await supabase.auth.signUp({
    email: (email || '').trim().toLowerCase(),
    password: (password || '').trim(),
    options: {
      data: {
        full_name: account.name,
        role: account.role,
      },
    },
  });

  if (signUpResult.error) return result;
  if (!signUpResult.data?.session) {
    return {
      data: signUpResult.data,
      error: new Error('Account was created, but Supabase email confirmation is enabled. Disable confirmation for the test accounts or confirm the email in Supabase, then sign in again.'),
    };
  }
  return signUpResult;
};

export const signOutSupabase = async () => {
  if (!isSupabaseConfigured) {
    writeDemoSession(null);
    return { error: null };
  }
  return supabase.auth.signOut();
};






