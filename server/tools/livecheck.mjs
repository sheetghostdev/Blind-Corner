// Run after a deployment: two made-up players on the real service become friends, one invites the other, both are deleted again. No score is sent. usage: node livecheck.mjs URL
const U = process.argv[2], O = 'https://sheetghostdev.github.io', day = new Date().toISOString().slice(0, 10);
const key = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
const call = async (k, p, o) => { const t = Date.now(), r = await fetch(U + p, { method: 'POST', headers: { Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', Origin: O, 'User-Agent': 'blind-corner-check' }, body: JSON.stringify(o) }); const j = await r.json(); j.ms = Date.now() - t; j.cors = r.headers.get('access-control-allow-origin'); return j; };
const ok = (c, t, x) => { console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : JSON.stringify(x)); if (!c) process.exitCode = 1; };
const A = key(), B = key();
try {
  const a = await call(A, '/register', { n: 'CheckA' }), b = await call(B, '/register', { n: 'CheckB' });
  ok(a.ok && b.ok && a.c !== b.c, 'two players', [a, b]); ok(a.cors === O, 'the web page may call it', a.cors);
  const s0 = await call(B, '/sync', { st: 'menu', d: day, h: {} }); ok(s0.ok, 'sync', s0);
  ok((await call(A, '/friend', { do: 'add', c: b.c })).s === 'sent', 'friend asked'); ok((await call(B, '/friend', { do: 'yes', i: a.i })).s === 'friends', 'accepted');
  const v = await call(A, '/invite', { do: 'send', i: b.i, room: 'check1', mode: 'zom' }); ok(v.ok && v.r[b.i] === 'game', 'invited', v);
  await call(A, '/sync', { st: 'room', room: 'check1', mode: 'zom', d: day, h: {} });
  const s = await call(B, '/sync', { st: 'menu', d: day, h: {} }); ok(s.i && s.i.l.length === 1 && s.i.l[0].room === 'check1', 'the invite arrives', s);
  const w = await call(A, '/board', { d: day }); ok(w.ok && Array.isArray(w.l), 'leaderboard', w);
  ok((await call(A, '/err', { l: [] })).e === 'err' && (await call(A, '/msg', {})).e === 'msg', 'reports: both doors are there, and refuse what is empty');
  ok((await call(A, '/own', { do: 'errs' })).e === 'path', 'reports: nobody but the owner can read them');
  ok((await call(key(), '/sync', { st: 'menu', d: day, h: {} })).e === 'key', 'a strange key gets nothing');
  console.log('ms per call:', [a, b, s0, v, s, w].map(x => x.ms).join(' '));
} finally {
  for (const k of [A, B]) ok((await call(k, '/delete', { sure: true })).ok, 'deleted');
}
