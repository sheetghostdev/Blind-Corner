import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { world } from './world.mjs'; import { RULES as R } from '../src/rules.js'; import { hasTurn } from '../src/lobby.js';
const eq = assert.equal, same = assert.deepEqual, KEY = c => (c + '-').repeat(3).slice(0, 14) + '0123456789abcdefghijklmnopqrst';
const post = async (W, o, ip) => { const a = W.ip; if (ip) W.ip = ip; const r = await W.raw('/game', { method: 'POST', body: typeof o === 'string' ? o : JSON.stringify(o) }); W.ip = a; const j = await r.json(); j.status = r.status; return j; };
const on = (a, n = 1, f = 7, k = 'a', v = 30) => ({ do: 'on', a, k: KEY(k), n, f, v });
const get = async (W, p = '/games?v=30', h = {}) => { const r = await W.raw(p, { headers: h }); const j = await r.json(); j.status = r.status; j.cors = r.headers.get('access-control-allow-origin'); return j; };
const later = (W, s) => { W.t += s; };

test('a game is in the list while it says so, with people and places, most people first', async () => {
  const W = world(); eq((await post(W, on('ffa-1', 1))).nx, R.gameBeat); await post(W, on('br-1', 3, 5, 'b')); eq((await post(W, on('zom-2', 4, 0, 'c'))).nx, R.gameBeatFull);
  let r = await get(W); same(r.l, [['br-1', 3, 5, 0], ['ffa-1', 1, 7, 0]]); same(r.c, { ffa: 1, br: 3, zom: 4 }, 'a full game counts, but is not offered');
  later(W, R.gameBeat); await post(W, on('ffa-1', 2, 6)); later(W, R.gameBeat * 2); r = await get(W); same(r.l, [['ffa-1', 2, 6, 2]], 'who is silent falls out'); same(r.c, { ffa: 2, zom: 4 });
  await post(W, { do: 'off', k: KEY('a') }); later(W, 5); same((await get(W)).l, []);
});
test('only the phone that opened it can change or remove it; its secret is in no answer', async () => {
  const W = world(); await post(W, on('sq-1')); await post(W, on('sq-1', 8, 0, 'x')); await post(W, { do: 'off', k: KEY('x') }); const r = await get(W); same(r.l, [['sq-1', 1, 7, 0]]); assert.ok(!JSON.stringify(r).includes(KEY('a')));
  await post(W, on('ffa-3', 2, 6)); later(W, 5); same((await get(W)).l, [['ffa-3', 2, 6, 0]], 'the same game under another address'); await post(W, on('ffa-0', 2, 0)); later(W, 5); const z = await get(W); same(z.l, []); same(z.c, { ffa: 2 }, 'locked: counted, not offered');
});
test('another protocol does not see it', async () => { const W = world(); await post(W, on('ffa-1')); await post(W, on('ffa-2', 1, 7, 'b', 31)); same((await get(W)).l.map(g => g[0]), ['ffa-1']); same((await get(W, '/games?v=31')).l.map(g => g[0]), ['ffa-2']); eq((await get(W, '/games')).e, 'game'); });
test('every field is checked', async () => {
  const W = world(), bad = { a: ['', 'ffa', 'ffa-', 'FFA-1', 'xx-1', 'ffa-123456789', 'ffa-1/..', 5, '__proto__-1', 'ffa-<b>'], k: ['', 'short', 7, 'a'.repeat(40)], n: [0, 17, 1.5, '2', null], f: [-1, 16, '1'], v: [0, 1000, '30'], do: ['', 'x', 1] };
  for (const [k, L] of Object.entries(bad)) for (const v of L) eq((await post(W, { ...on('ffa-1'), [k]: v })).e, 'game', k + ' ' + JSON.stringify(v)); for (const b of ['', '[]', '{', '{"a":"' + 'x'.repeat(500) + '"}']) eq((await post(W, b)).e, 'body');
  same((await get(W)).l, []); eq((await W.raw('/game')).status, 404); eq((await W.raw('/games', { method: 'POST', body: '{}' })).status, 404);
});
test('limits: one address cannot fill the list, and the list has an end', async () => {
  const W = world(); W.env.RL_IP = { limit: async () => ({ success: true }) }; let k = 0; for (let i = 0; i < R.gameIp + 20; i++) { const r = await post(W, on('ffa-' + (i + 1).toString(36), 1, 7, 'q' + i)); if (r.ok) k++; else eq(r.status, 429); } eq(k, R.gameIp);
  eq((await post(W, on('sq-1', 1, 7, 'b'), '10.0.0.1')).e, 'full'); eq((await post(W, on('ffa-1', 2, 6, 'q0'))).ok, 1, 'who is in stays in'); const r = await get(W); eq(r.l.length, R.gameList); assert.ok(JSON.stringify(r).length < 1500);
  later(W, 600); await W.tidy(); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM games').get().c, 0); eq((await post(W, on('sq-1', 1, 7, 'b'), '10.0.0.1')).ok, 1);
});
test('the game page may read it, other pages may not', async () => { const W = world(), O = 'https://sheetghostdev.github.io'; eq((await get(W, '/games?v=30', { Origin: O })).cors, O); eq((await get(W, '/games?v=30', { Origin: 'https://evil.example' })).status, 403); eq((await get(W, '/turn', { Origin: 'https://evil.example' })).status, 403); eq((await get(W, '/turn')).e, 'origin'); });
test('how the calls went: numbers by day, nothing else', async () => {
  const W = world(); await get(W, '/games?v=30&ok=1&no=2'); await get(W, '/games?v=30&no=3&rl=1&al=1'); await get(W, '/games?v=30&no=999&ok=x'); same(W.DB.raw.prepare('SELECT k,n FROM net ORDER BY k').all().map(r => ({ ...r })), [{ k: 'alone', n: 1 }, { k: 'direct', n: 1 }, { k: 'failed', n: 5 }, { k: 'relay', n: 1 }]);
  await post(W, on('ffa-1')); const all = JSON.stringify(['games', 'net'].map(t => W.DB.raw.prepare('SELECT * FROM ' + t).all())); assert.ok(!all.includes(W.ip));
  const md = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8'), L = [...md.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]).filter(s => /FROM net/.test(s)); eq(L.length, 1); const x = W.DB.raw.prepare(L[0]).all()[0]; eq(x.direct, 1); eq(x.failed, 5); eq(x.day, '2026-12-26');
  later(W, 61 * 86400); await W.tidy(); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM net').get().c, 0);
});
const O = { Origin: 'https://sheetghostdev.github.io' }, ICE = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp', 'javascript:alert(1)'], username: 'u1', credential: 'c1' }] };
const relay = (W, f) => { W.env.TURN_KEY_ID = '0123456789abcdef0123456789abcdef'; W.env.TURN_KEY_API_TOKEN = 'token-token-token-token'; W.asked = []; W.deps.fetch = async (u, o) => { W.asked.push([u, o]); return f(); }; };
test('no relay key: an empty answer, no call to anybody', async () => { const W = world(); W.deps.fetch = () => { throw new Error('no'); }; const r = await get(W, '/turn', O); same(r.l, []); eq(r.s, R.turnNo); eq(hasTurn({ TURN_KEY_ID: '', TURN_KEY_API_TOKEN: '' }), false); eq((await (await W.raw('/health')).json()).turn, 0); });
test('with a key: passwords for a few hours, checked, the key itself never leaves', async () => {
  const W = world(); relay(W, () => Response.json(ICE, { status: 201 })); const r = await get(W, '/turn', O); eq(r.l.length, 2); same(r.l[1], { urls: ICE.iceServers[1].urls.slice(0, 2), username: 'u1', credential: 'c1' }); eq(r.s, R.turnLife - 3600); eq((await (await W.raw('/health')).json()).turn, 1);
  assert.match(W.asked[0][0], /^https:\/\/rtc\.live\.cloudflare\.com\/v1\/turn\/keys\/0123456789abcdef0123456789abcdef\/credentials\/generate-ice-servers$/); eq(JSON.parse(W.asked[0][1].body).ttl, R.turnLife); assert.ok(!JSON.stringify(r).includes('token-token') && !JSON.stringify(r).includes('0123456789abcdef'));
  let k = 1; for (let i = 0; i < R.turnIp + 10; i++) if ((await get(W, '/turn', O)).l.length) k++; eq(k, R.turnIp);
});
test('the relay service is down or answers nonsense: empty', async () => { for (const f of [() => { throw new Error('down'); }, () => new Response('no', { status: 500 }), () => Response.json({}), () => Response.json({ iceServers: [{ urls: 'http://x', username: 'a', credential: 'b' }] }), () => Response.json({ iceServers: 5 })]) { const W = world(); relay(W, f); same((await get(W, '/turn', O)).l, []); } });
test('cost: a day with 100 and with 1,000 players online', async t => {
  const W = world(), M = {}, go = async (n, f) => { W.DB.count(); await f(); M[n] = W.DB.count(); };
  for (let i = 0; i < 60; i++) await post(W, on('ffa-' + i, 2, 6, 'q' + i), '10.0.1.' + i); await post(W, on('sq-1')); later(W, 20);
  await go('look', () => get(W)); await go('look again within 2 s', () => get(W)); await go('sign of life', () => post(W, on('sq-1', 2))); await go('new game', () => post(W, on('sq-2', 1, 7, 'z'))); await go('over', () => post(W, { do: 'off', k: KEY('z') })); await go('how it went', () => { later(W, 9); return get(W, '/games?v=30&ok=1&no=1'); }); relay(W, () => Response.json(ICE)); await go('relay', () => get(W, '/turn', O));
  for (const [k, c] of Object.entries(M)) t.diagnostic(`${k}: about ${c.read} rows read, ${c.written} written, ${c.trips} trips`);
  eq(M['look again within 2 s'].read, 0); eq(M['sign of life'].written, 1); assert.ok(M['new game'].written <= 2);
  // one player: 25 minutes online, 3 searches, the mode screen 5 times; the share who hold a game themselves (few players: nearly everybody)
  for (const [n, hosts] of [[100, .8], [1000, .55]]) { const beats = hosts * 25 * 60 / R.gameBeat * 1.15, rq = n * (beats + 8 + 1 + hosts * 3), wr = n * (beats * M['sign of life'].written + hosts * 1.5 * (M['new game'].written + M.over.written) + 3 * M['how it went'].written + M.relay.written), rd = n * (8 * Math.max(M.look.read, 1) + beats * 2); t.diagnostic(`${n} players a day: ${Math.round(rq)} requests, ${Math.round(wr)} rows written, ${Math.round(rd)} read`); assert.ok(rq < 50000 && wr < 50000 && rd < 2500000); }
  await W.tidy(); const ok = [/^SELECT a,n,f,v,at FROM games/, /^INSERT INTO games/, /^DELETE FROM (games|net) WHERE [ed]</]; for (const s of W.DB.log.scans) if (/games|net/.test(s)) assert.ok(ok.some(r => r.test(s)), 'reads everything: ' + s);
});
