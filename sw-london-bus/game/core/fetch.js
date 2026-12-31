/* A phone's line drops out. Files of the game are asked for up to three times, and a download that has gone silent is given up and started again. Covers everything that uses fetch: models, compressed textures, data. Each worker has to call steadyFetch itself. Pictures loaded by the browser (Image) are not covered. */
const SILENT = 15000, PAUSE = [800, 2500], own = u => new URL(u, location.href).origin === location.origin;
const real = globalThis.fetch.bind(globalThis);
export const state = { retries: 0, waiting: 0, bytes: 0 };
async function once(url, o) {
  const stop = new AbortController(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => stop.abort(new Error('silent for 15 s: ' + url)), SILENT); };
  try {
    alive(); const r = await real(url, { ...o, signal: stop.signal }); if (r.status >= 500 || r.status === 429) throw new Error(url + ' ' + r.status); if (!r.ok || !r.body) return r;
    const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { alive(); const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; state.bytes += value.length; }
    const all = parts.length === 1 ? parts[0] : new Uint8Array(n); if (parts.length !== 1) { let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } }
    return new Response(all, { status: 200, headers: { 'content-type': r.headers.get('content-type') || '' } });
  } finally { clearTimeout(t); }
}
export function steadyFetch() {
  globalThis.fetch = (u, o = {}) => {
    const url = typeof u === 'string' ? u : u instanceof URL ? u.href : u instanceof Request && u.method === 'GET' ? u.url : null;
    if (!url || o.method && o.method !== 'GET' || o.signal || !/^(https?:|[^:]*$)/.test(url) || !own(url)) return real(u, o);
    return (async () => { state.waiting++; try { for (let i = 0; ; i++) try { return await once(url, o); } catch (e) { if (i >= PAUSE.length) throw e; state.retries++; await new Promise(ok => setTimeout(ok, PAUSE[i])); } } finally { state.waiting--; } })();
  };
}
