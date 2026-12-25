import { d1 } from './d1.mjs'; import { handle, tidyUp, forgetAll } from '../src/app.js'; import { forget } from '../src/push.js'; import { generateKeyPairSync } from 'node:crypto';
export const T0 = Date.UTC(2026, 11, 26, 12) / 1000, DAY = '2026-12-26';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });   // made for this run only
export { publicKey };
export function world(opt = {}) {
  forgetAll(); forget();
  const W = { t: T0, DB: d1(), sent: [], tokens: 0, dead: new Set(), jobs: [], ip: '198.51.100.7', env: null, ps: null };
  W.env = { DB: W.DB, SYNC_PACE: '100', ...(opt.push ? { FCM_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'test-project', client_email: 'robot@test-project.example', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }) } : {}), ...opt.env };
  W.deps = { now: () => W.t, later: p => W.jobs.push(p), fetch: async (u, o) => {
    if (u.includes('oauth2')) { W.tokens++; W.jwt = o.body; return Response.json({ access_token: 'at' + W.tokens, expires_in: 3599 }); }
    const m = JSON.parse(o.body).message; if (W.dead.has(m.fid)) return Response.json({ error: { code: 404, status: 'NOT_FOUND', details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }] } }, { status: 404 });
    if (W.ps) return Response.json({ error: { code: W.ps } }, { status: W.ps }); W.sent.push({ u, h: o.headers, m }); return Response.json({ name: 'x' });
  } };
  W.raw = async (path, init = {}) => { const r = await handle(new Request('https://s.example' + path, { ...init, headers: { 'CF-Connecting-IP': W.ip, ...init.headers } }), W.env, W.deps); return r; };
  W.call = async (key, path, o, h) => { const r = await W.raw(path, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...h }, body: typeof o === 'string' ? o : JSON.stringify(o || {}) }); const j = await r.json(); j.status = r.status; return j; };
  W.done = async () => { await Promise.all(W.jobs.splice(0)); };
  W.tidy = () => tidyUp(W.env, W.deps);
  let n = 0;
  W.player = async (name, more) => {
    const key = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('') + 'ghijkl', a = W.ip; W.ip = '203.0.113.' + n++ % 250 + (n > 250 ? '.' + n : '');
    const r = await W.call(key, '/register', { n: name, ...more }); W.ip = a; if (!r.ok) throw new Error('register ' + r.e);
    const p = { key, i: r.i, c: r.c, n: r.n, api: (path, o) => W.call(key, path, o), sync: (st = 'menu', o = {}) => W.call(key, '/sync', { st, d: DAY, ...o }), score: (k, t, o = {}) => W.call(key, '/score', { ...run(k, t), ...o }) };
    return p;
  };
  W.friends = async (a, b) => { const r = await a.api('/friend', { do: 'add', c: b.c }); if (r.s !== 'sent') throw new Error('add ' + JSON.stringify(r)); const s = await b.api('/friend', { do: 'yes', i: a.i }); if (s.s !== 'friends') throw new Error('yes'); };
  W.has = i => { let c = 0; for (const [t, cols] of Object.entries({ players: ['id'], rel: ['a', 'b'], scores: ['p'], invites: ['t', 'f'], tokens: ['p'], reports: ['t', 'f'] })) for (const x of cols) c += W.DB.raw.prepare(`SELECT COUNT(*) c FROM ${t} WHERE ${x}=?`).get(i).c; return c; };
  return W;
}
export const run = (k, t) => ({ d: DAY, k, t, by: 'Zombie', tw: 'fast', sq: '3'.repeat(Math.min(80, Math.floor(t / 30))) });
