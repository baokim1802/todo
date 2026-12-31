// A tiny Supabase client, so the project has no dependencies. Supabase is a few HTTP APIs:
//   /auth/v1       sign in, email links, passwords (it hands out a short-lived access token)
//   /rest/v1       the tables, as JSON (each request carries the token; Row Level Security checks it)
//   /storage/v1    photos
//
// `storage` keeps the session between visits: { load() -> session | null, save(session | null) }.

const PAGE_SIZE = 500; // rows in one request. Supabase allows at most 1000
export const HTTP = { BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, SERVER_ERROR: 500 };
const DEFAULT_SESSION_SECONDS = 3600;
const REFRESH_BEFORE_MS = 60_000;
const ENDED_SESSION = ['session_not_found', 'bad_jwt'];
const DUPLICATE = 'Duplicate'; // what storage answers when a file is there already

/** True when there was no answer at all, so it is worth trying again later. */
export const isOffline = (err) => !err.status && err instanceof TypeError;

export function createClient({ url, publishableKey, storage }) {
  const base = url.replace(/\/+$/, '');
  let session = storage.load();
  let refreshing = null;

  const signedOut = (message) => Object.assign(new Error(message), { status: HTTP.UNAUTHORIZED });

  async function send(path, { method = 'GET', body, token, headers = {} } = {}) {
    const isBytes = body instanceof Uint8Array;
    const res = await fetch(base + path, {
      method,
      headers: {
        apikey: publishableKey,
        ...(body === undefined || isBytes ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined || isBytes ? body : JSON.stringify(body),
    });
    if (res.ok) return res;
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON: the status is all there is */ }
    // The session was ended somewhere else: forget it, so the app goes back to the sign-in page.
    if (token && ENDED_SESSION.includes(data?.error_code)) {
      keep(null);
      throw signedOut('Your sign-in ended. Please sign in again.');
    }
    const message = data?.msg || data?.message || data?.error_description || data?.error || `The server answered with error ${res.status}.`;
    throw Object.assign(new Error(message), { status: res.status, reason: data?.error, code: data?.code });
  }

  async function call(path, options) {
    const text = await (await send(path, options)).text();
    return text ? JSON.parse(text) : null;
  }

  function keep(s) {
    session = s && {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: Number(s.expires_at) || Math.floor(Date.now() / 1000) + (Number(s.expires_in) || DEFAULT_SESSION_SECONDS),
      user: s.user ? { id: s.user.id, email: s.user.email } : null,
    };
    storage.save(session);
  }

  /** A valid access token, refreshed when it is about to expire. */
  async function token() {
    const stored = storage.load(); // another tab may have refreshed it already
    if (stored && (!session || stored.expires_at > session.expires_at)) session = stored;
    if (!session) throw signedOut('Please sign in.');
    if (session.expires_at * 1000 > Date.now() + REFRESH_BEFORE_MS) return session.access_token;
    refreshing ||= call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })
      .then(keep, (err) => {
        if (!err.status || err.status >= HTTP.SERVER_ERROR) throw err; // no internet, or Supabase is down: keep the session and try again later
        keep(null);
        throw signedOut('Your sign-in expired. Please sign in again.');
      })
      .finally(() => { refreshing = null; });
    await refreshing;
    return session.access_token;
  }

  const rest = async (path, options) => call(`/rest/v1/${path}`, { ...options, token: await token() });
  const RETURN_ROW = { Prefer: 'return=representation' };

  return {
    get user() { return session?.user || null; },

    async signIn(email, password) {
      keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
    },
    /** Emails a link to choose a new password. */
    async sendReset(email, redirectTo) {
      await call(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', body: { email } });
    },
    /** Signs in with the tokens an email link puts in the address after '#'. */
    async useLinkTokens(params) {
      const tokens = Object.fromEntries(params);
      keep({ ...tokens, user: await call('/auth/v1/user', { token: tokens.access_token }) });
    },
    async setPassword(password) {
      await call('/auth/v1/user', { method: 'PUT', token: await token(), body: { password } });
    },
    /** Signs out this device only. */
    async signOut() {
      const t = session?.access_token;
      keep(null);
      if (t) await call('/auth/v1/logout?scope=local', { method: 'POST', token: t }).catch(() => {});
    },

    /** Every row the query matches, fetched in parts. The query must include an order that never ties. */
    async select(table, query) {
      const rows = [];
      for (;;) {
        const part = await rest(`${table}?${query}&limit=${PAGE_SIZE}&offset=${rows.length}`);
        rows.push(...part);
        if (part.length < PAGE_SIZE) return rows;
      }
    },
    async insert(table, row) {
      const [saved] = await rest(table, { method: 'POST', body: row, headers: RETURN_ROW });
      return saved;
    },
    /** Changes the row the filter matches. Returns null when there is none. */
    async update(table, filter, patch) {
      const [saved] = await rest(`${table}?${filter}`, { method: 'PATCH', body: patch, headers: RETURN_ROW });
      return saved ?? null;
    },
    remove: (table, filter) => rest(`${table}?${filter}`, { method: 'DELETE' }),

    /** Stores a locked file. One that is there already stays as it is: a file never changes after it is made. */
    async upload(bucket, path, bytes) {
      try {
        await call(`/storage/v1/object/${bucket}/${path}`, { method: 'POST', token: await token(), body: bytes, headers: { 'Content-Type': 'application/octet-stream' } });
      } catch (err) {
        if (err.reason !== DUPLICATE && err.status !== HTTP.CONFLICT) throw err;
      }
    },
    async download(bucket, path) {
      const res = await send(`/storage/v1/object/authenticated/${bucket}/${path}`, { token: await token() });
      return new Uint8Array(await res.arrayBuffer());
    },
    async removeFiles(bucket, paths) {
      await call(`/storage/v1/object/${bucket}`, { method: 'DELETE', token: await token(), body: { prefixes: paths } });
    },
  };
}
