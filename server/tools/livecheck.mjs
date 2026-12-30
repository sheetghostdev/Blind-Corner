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
  // games strangers can join: a made-up protocol number, so that no real phone ever sees this entry
  const T = Date.now(), G = async (p, o) => { const r = await fetch(U + p, { ...(o ? { method: 'POST', body: JSON.stringify(o) } : {}), headers: { Origin: O, 'User-Agent': 'blind-corner-check' } }); return r.json(); }, g = { a: 'ffa-chk' + T.toString(36).slice(-4), k: key(), v: 999, n: 2, f: 6 };
  // right after a deploy some of Cloudflare's machines still answer with the version before: wait until ten answers in a row are the new one
  for (let good = 0, t0 = Date.now(); good < 10 && Date.now() - t0 < 90000;) { if ((await G('/turn')).e === 'path') { good = 0; await new Promise(r => setTimeout(r, 2000)); } else good++; }
  const g1 = await G('/game', { ...g, do: 'on' }); ok(g1.ok && g1.nx > 0, 'a game is announced', g1);
  const g2 = await G('/games?v=999'); ok(g2.ok && g2.l.some(x => x[0] === g.a && x[1] === 2) && g2.c.ffa >= 2, 'and in the list', g2);
  ok(!JSON.stringify(g2).includes(g.k), 'its secret is not in the list'); ok((await G('/game', { do: 'off', k: g.k })).ok, 'and gone');
  const h = await G('/health'), t = await G('/turn'); ok(t.ok && Array.isArray(t.l) && (h.turn ? t.l.some(s => s.username) : !t.l.length), h.turn ? 'the relay gives a password' : 'no relay set up, and the game is told so', h.turn ? { n: t.l && t.l.length } : t);
  console.log('ms per call:', [a, b, s0, v, s, w].map(x => x.ms).join(' '));
} finally {
  for (const k of [A, B]) ok((await call(k, '/delete', { sure: true })).ok, 'deleted');
}
