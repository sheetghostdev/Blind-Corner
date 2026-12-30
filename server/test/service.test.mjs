import test from 'node:test'; import assert from 'node:assert/strict'; import { verify } from 'node:crypto'; import fs from 'node:fs';
import { world, run, DAY, T0, publicKey } from './world.mjs';
import { scoreOk, dayNum, dayScorable, maxKills, weekOf, weekDays, okKey, codeIn, ABC, originOk } from '../src/rules.js'; import { newCode, forgetAll } from '../src/app.js'; import { goodFor, forgetBoards } from '../src/board.js'; import { dead } from '../src/push.js';
const eq = assert.equal, same = assert.deepEqual;
const SCANS = new Set();   // statements that read a whole table anywhere in the suite

test('register: code, key only as a hash, asking twice, bad keys', async () => {
  const W = world(), a = await W.player('  Jonny\u202e ', { cp: 'a.1.2' });
  eq(a.n, 'Jonny'); assert.match(a.c, new RegExp('^[' + ABC + ']{6}$'));
  const r = await a.api('/register', { n: 'Other' }); eq(r.c, a.c); eq(r.i, a.i); eq(r.n, 'Jonny'); eq(r.new, undefined);
  assert.ok(!JSON.stringify(W.DB.raw.prepare('SELECT * FROM players').all()).includes(a.key));
  for (const k of ['', 'short', 'a'.repeat(40), 'x'.repeat(200), "' OR 1=1 --aaaaaaaaaaaaaaaaaaaaaaaaa"]) eq((await W.call(k, '/register', { n: 'x' })).e, 'key', k);
  eq((await W.call('0123456789abcdef0123456789abcdef', '/sync', { st: 'menu', d: DAY })).status, 401);
  eq((await W.call('0123456789abcdef0123456789abcdef', '/register', { n: 'Ok', cp: '<img>' })).e, 'name');
  eq((await W.call('0123456789abcdef0123456789abcdef', '/register', { n: 7 })).e, 'name');
});
test('register: many keys from one address are stopped, others go on; a whole IPv6 home counts as one', async () => {
  const W = world(), k = i => 'k3y-abcdefghijklmnopqrstuvwxyz-' + String(i).padStart(4, '0'); let ok = 0;
  for (let i = 0; i < 60; i++) if ((await W.call(k(i), '/register', { n: 'P' })).ok) ok++; eq(ok, 40);
  W.ip = '198.51.100.8'; eq((await W.call(k(99), '/register', { n: 'P' })).ok, 1);
  ok = 0; for (let i = 100; i < 160; i++) { W.ip = '2001:db8:1:2::' + i.toString(16); if ((await W.call(k(i), '/register', { n: 'P' })).ok) ok++; } eq(ok, 40);
  W.ip = '2001:db8:1:3::1'; eq((await W.call(k(200), '/register', { n: 'P' })).ok, 1);
  const all = JSON.stringify([W.DB.raw.prepare('SELECT * FROM rl').all(), W.DB.raw.prepare('SELECT * FROM meta').all()]); assert.ok(!/198\.51|2001:db8/.test(all), 'no address is stored');
});
test('codes: clear letters only, typed in any way', () => {
  for (let i = 0; i < 3000; i++) assert.match(newCode(), /^[B-DF-HJ-NP-TV-Z2-9]{6}$/);
  eq(codeIn(' bcd-f 23 '), 'BCDF23'); for (const x of ['BCDF2', 'BCDF230', 'BCDF0O', null, {}, 'A'.repeat(1e4)]) eq(codeIn(x), '');
  eq(okKey('0123456789abcdef0123456789abcdef'), true);
});
test('names are cleaned here too', async () => {
  const W = world(), a = await W.player('fuck you'), b = await W.player('<b>x</b>'); eq(a.n, 'Player'); eq(b.n, '<b>x</b>');   // the phone escapes; it does so for names from other phones already
  eq((await b.sync('menu', { n: 'a\u0000b\u200bc' })).me.n, 'abc'); eq((await b.sync('menu', { n: 'shit' })).me.n, 'Player'); eq((await b.sync('menu', { n: 5 })).e, 'name');
  eq((await b.sync('menu', { n: 'x'.repeat(3000) })).e, 'body'); eq((await b.sync('menu', { n: '\u{1F600}'.repeat(400) })).me.n, '\u{1F600}'.repeat(6));
});

test('days: the date line, the day of grace, impossible days', () => {
  const at = s => Date.parse(s) / 1000, ok = (d, s) => dayScorable(dayNum(d), at(s));
  // 10:01 UTC on the 26th: it is already the 27th in Kiribati (UTC+14); 11:59 UTC: still the 25th at UTC-12
  eq(ok('2026-12-27', '2026-12-26T10:01:00Z'), true); eq(ok('2026-12-27', '2026-12-26T09:59:00Z'), false);
  eq(ok('2026-12-25', '2026-12-26T11:59:00Z'), true); eq(ok('2026-12-24', '2026-12-26T11:59:00Z'), true); eq(ok('2026-12-24', '2026-12-26T12:01:00Z'), false);
  eq(ok('2026-12-23', '2026-12-26T11:59:00Z'), false); eq(ok('2027-01-01', '2026-12-31T10:01:00Z'), true); eq(ok('2028-02-29', '2028-02-29T12:00:00Z'), true);
  for (const d of ['2026-02-31', '2027-02-29', '2026-13-01', '2026-1-1', '26-12-26', 'today', '', null, 20261226, ['2026-12-26'], '2026-12-26 ', '2026-12-26\n']) eq(dayNum(d), null, String(d));
  const w = weekOf(dayNum('2026-12-26')); same(weekDays(w).map(n => new Date(n * 864e5).toISOString().slice(0, 10)), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  for (let n = 20000; n < 20400; n++) assert.ok(weekDays(weekOf(n)).includes(n));
});
test('scores: the first run counts, later ones change nothing; the place comes back', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B');
  same({ ...(await a.score(100, 200)), status: 0 }, { ok: 1, new: 1, k: 100, t: 200, p: 1, n: 1, status: 0 });
  const r = await a.score(140, 300); eq(r.new, 0); eq(r.k, 100); eq((await b.score(120, 210)).p, 1); W.t += 16; eq((await a.api('/board', { d: DAY })).me.p, 2);
  eq((await a.score(5, 20, { d: '2026-12-25' })).new, 1); eq((await a.score(5, 20, { d: '2026-12-28' })).e, 'day');
});
test('scores: at the same moment from two devices only one is kept', async () => {
  const W = world(), a = await W.player('A'), R = await Promise.all([a.score(10, 40), a.score(20, 60), a.score(30, 80)]); eq(R.reduce((n, r) => n + r.new, 0), 1); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM scores').get().c, 2);
  const s = W.DB.raw.prepare('SELECT b,k FROM scores ORDER BY b').all(); eq(s[0].k, s[1].k, 'the week holds the same run');
});
test('scores: impossible runs are refused, real bot runs all pass', async () => {
  const W = world(), a = await W.player('A'), bad = (o, w) => W.call(a.key, '/score', { ...run(50, 100), ...o }).then(r => eq(r.e, 'score', w || JSON.stringify(o)));
  await bad({ k: 9999 }); await bad({ k: 50.5 }); await bad({ k: -1 }); await bad({ k: '50' }); await bad({ k: null }); await bad({ t: 1e9 }); await bad({ t: 0 }, '50 kills in no time'); await bad({ sq: '' }, 'digits missing'); await bad({ sq: '3333333' }); await bad({ sq: '39' }); await bad({ by: '<script>' }); await bad({ tw: 7 }); await bad({ tw: undefined }); await bad({ k: maxKills(100) + 1 }); await bad({ k: NaN });
  eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM scores').get().c, 0);
  // the highest bot results of PROJECT.md and /tmp/fd: 503 kills in 607 s, 229 in 389, 84 in 106, 250 in 375
  for (const [k, t] of [[503, 607], [229, 389], [84, 106], [250, 375], [26, 50], [11, 27], [0, 0], [0, 3]]) { const p = await W.player('B'); eq((await p.score(k, t)).ok, 1, k + ' in ' + t); }
});
test('scores: a very long run is held and says so, only its owner sees it', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'); eq((await a.score(1500, 1500)).held, 1); const r = await b.api('/board', { d: DAY }); eq(r.n, 0); eq(r.l.length, 0);
  const m = await a.api('/board', { d: DAY }); eq(m.me.held, 1); eq(m.me.p, 1); await W.friends(a, b); eq((await b.api('/board', { d: DAY, f: 1 })).n, 0); eq((await b.sync()).f.l[0].k, undefined);
});
test('board: order, ties, around you, all, friends, week', async () => {
  const W = world(), P = []; for (let i = 0; i < 130; i++) { const p = await W.player('P' + i); P.push(p); await p.score(200 - i, 400); }
  const x = await W.player('X'), y = await W.player('Y'); await x.score(200, 400); await y.score(200, 390); W.t += 100;
  const r = await P[129].api('/board', { d: DAY }); eq(r.n, 132); eq(r.l.length, 100); same(r.l.slice(0, 4).map(l => l[0]), [1, 1, 3, 4]); eq(r.l[2][2], 'Y'); same(r.me, { p: 132, k: 71, t: 400 }); same(r.a.map(l => l[0]), [130, 131, 132]); eq(r.a[2][1], P[129].i);
  const m = await P[110].api('/board', { d: DAY }); eq(m.me.p, 113); same(m.a.map(l => l[0]), [111, 112, 113, 114, 115]);
  await W.friends(x, P[50]); const f = await x.api('/board', { d: DAY, f: 1 }); same(f.l.map(l => [l[0], l[2], l[4]]), [[1, 'X', 200], [2, 'P50', 150]]);
  W.t += 86400; await x.score(10, 40, { d: '2026-12-27', v: 2 }); await P[3].score(50, 90, { d: '2026-12-27', v: 2 }); W.t += 100;
  const w = await x.api('/board', { d: '2026-12-27', w: 1 }); eq(w.l[0][2], 'P3'); eq(w.l[0][4], 247); eq(w.l[0][5], 490); eq(w.me.k, 210); eq(w.n, 132);
  eq((await x.api('/board', { d: '2026-12-27' })).n, 2); eq((await x.api('/board', { d: '2026-12-10' })).e, 'day'); eq((await x.api('/board', { d: 'x' })).e, 'day');
});
test('board: my score shows at once although the finished board is old, and the board is made again in time', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'); await a.score(50, 100); eq((await b.api('/board', { d: DAY })).n, 1);
  await b.score(60, 100); const r = await b.api('/board', { d: DAY }); same(r.l.map(l => l[2]), ['B', 'A']); eq(r.n, 2); eq((await a.api('/board', { d: DAY })).l.length, 1); W.t += 20; eq((await a.api('/board', { d: DAY })).l.length, 2);
  forgetBoards(); eq((await a.api('/board', { d: DAY })).l.length, 2);
});
test('board: a score taken off is gone for others', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'); await a.score(90, 200); W.DB.raw.exec(`UPDATE players SET hid=1 WHERE id=${a.i}; UPDATE scores SET hid=1 WHERE p=${a.i}; DELETE FROM snap`); forgetBoards();
  eq((await b.api('/board', { d: DAY })).n, 0); eq((await b.api('/board', { d: DAY, w: 1 })).n, 0); W.t += 86400; await a.score(90, 200, { d: '2026-12-27', v: 2 }); eq((await b.api('/board', { d: '2026-12-27' })).n, 0); eq((await b.api('/board', { d: '2026-12-27', w: 1 })).n, 0);
});

test('friends: ask, accept, see each other, remove', async () => {
  const W = world(), a = await W.player('Ann', { cp: '1.2.3' }), b = await W.player('Bob'); await a.score(77, 150);
  same({ ...(await a.api('/friend', { do: 'add', c: b.c.toLowerCase() })), status: 0 }, { ok: 1, s: 'sent', i: b.i, n: 'Bob', status: 0 });
  same((await b.sync()).q.l, [{ i: a.i, n: 'Ann', cp: '1.2.3' }]); same((await a.sync()).f.l, [{ i: b.i, n: 'Bob', w: 1 }], 'before the answer nothing but the name');
  eq((await a.api('/friend', { do: 'yes', i: b.i })).e, 'who', 'nobody accepts for the other'); eq((await b.api('/friend', { do: 'yes', i: a.i })).s, 'friends');
  await a.sync('room', { room: 'k3x', mode: 'zom' }); const s = (await b.sync()).f.l[0]; same(s, { i: a.i, n: 'Ann', cp: '1.2.3', s: 3, k: 77, t: 150 }, 'state, but no room code');
  W.t += 200; eq((await b.sync()).f.l[0].s, 0); eq((await b.sync()).f.l[0].l, 0); W.t += 5 * 3600; eq((await b.sync()).f.l[0].l, 5);
  await a.sync('match', { room: 'k3x', mode: 'zom' }); W.t += 1200; eq((await b.sync()).f.l[0].s, 2); W.t += 3600; eq((await b.sync()).f.l[0].s, 0); await a.sync(); eq((await b.sync()).f.l[0].s, 1); await a.sync('away'); eq((await b.sync()).f.l[0].s, 0);
  await b.api('/friend', { do: 'drop', i: a.i }); same((await a.sync()).f.l, []); same((await b.sync()).f.l, []); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM rel').get().c, 0);
});
test('friends: both ask at once, refuse, not again and again, take back, own code, unknown code', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'), add = (p, q) => p.api('/friend', { do: 'add', c: q.c });
  await add(a, b); eq((await add(b, a)).s, 'friends'); eq((await add(a, b)).s, 'friends'); await a.api('/friend', { do: 'drop', i: b.i });
  for (let i = 0; i < 2; i++) { eq((await add(a, b)).s, 'sent'); eq((await add(a, b)).s, 'sent'); await b.api('/friend', { do: 'no', i: a.i }); } eq((await add(a, b)).e, 'slow');
  eq((await add(b, a)).s, 'sent'); await b.api('/friend', { do: 'drop', i: a.i }); same((await a.sync()).q.l, []);
  eq((await add(a, a)).e, 'self'); eq((await a.api('/friend', { do: 'add', c: 'BBBCCC' })).e, 'none'); for (const o of [{}, { do: 'yes' }, { do: 'yes', i: a.i }, { do: 'yes', i: -5 }, { do: 'yes', i: '1' }, { do: 'constructor', i: 5 }]) assert.ok((await a.api('/friend', o)).e);
});
test('friends: blocked players see nothing and cannot tell', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'); await W.friends(a, b); await a.score(50, 100); await b.score(40, 100); await b.sync('room', { room: 'rr', mode: 'ffa' }); await b.api('/invite', { do: 'send', i: a.i, room: 'rr', mode: 'ffa' });
  await a.api('/friend', { do: 'block', i: b.i }); same((await a.sync()).i.l, []); same((await b.sync()).f.l, []); same((await a.sync()).f.l, []);
  const none = await b.api('/friend', { do: 'add', c: 'BBBCCC' }); same(await b.api('/friend', { do: 'add', c: a.c }), none, 'the same answer as for a code that does not exist');
  eq((await b.api('/invite', { do: 'send', i: a.i, room: 'rr', mode: 'ffa' })).e, 'who'); const r = await b.api('/board', { d: DAY }); same(r.l.map(l => [l[1], l[2]]), [[0, 'Player'], [b.i, 'B']]); eq((await b.api('/board', { d: DAY, f: 1 })).n, 1);
  await b.api('/friend', { do: 'unblock', i: a.i }); eq((await b.api('/friend', { do: 'add', c: a.c })).e, 'none', 'the blocked one cannot lift it'); eq((await b.api('/friend', { do: 'yes', i: a.i })).e, 'who'); eq((await a.api('/friend', { do: 'add', c: b.c })).e, 'blocked');
  same((await a.api('/friend', { do: 'blocked' })).l, [{ i: b.i, n: 'B' }]); same((await b.api('/friend', { do: 'blocked' })).l, []);
  await b.api('/friend', { do: 'block', i: a.i }); await a.api('/friend', { do: 'unblock', i: b.i }); eq((await a.api('/friend', { do: 'add', c: b.c })).e, 'none', 'still blocked from the other side'); await b.api('/friend', { do: 'unblock', i: a.i }); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM rel').get().c, 0); await W.friends(a, b);
});
test('friends: a block and a yes at the same moment never end as friends', async () => {
  for (let k = 0; k < 20; k++) { const W = world(), a = await W.player('A'), b = await W.player('B'); await a.api('/friend', { do: 'add', c: b.c }); await Promise.all(k % 2 ? [a.api('/friend', { do: 'block', i: b.i }), b.api('/friend', { do: 'yes', i: a.i })] : [b.api('/friend', { do: 'yes', i: a.i }), a.api('/friend', { do: 'block', i: b.i })]); same(W.DB.raw.prepare('SELECT f,x FROM rel ORDER BY x').all().map(r => ({ ...r })), [{ f: 0, x: 1 }, { f: 0, x: 2 }]); }
});
test('friends: 100 at most, 30 open questions', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'), c = await W.player('C'), ins = W.DB.raw.prepare('INSERT INTO rel(a,b,f,x,at) VALUES(?,?,?,0,0)');
  for (let i = 1; i < 100; i++) ins.run(a.i, i, 1); await W.friends(b, a); eq((await a.api('/friend', { do: 'add', c: c.c })).e, 'full'); eq((await c.api('/friend', { do: 'add', c: a.c })).e, 'theirs');
  for (let i = 1; i < 31; i++) ins.run(c.i, i, 2); eq((await c.api('/friend', { do: 'add', c: b.c })).e, 'many');
});

const room = { room: 'abcd', mode: 'zom' };
test('invites: in the game at once, room code only for the invited, ends with the room', async () => {
  const W = world(), a = await W.player('Ann'), b = await W.player('Bob'), c = await W.player('Cat'); await W.friends(a, b); await W.friends(a, c); await b.sync(); await c.sync('match', { room: 'zz', mode: 'br' }); await a.sync('room', room);
  same((await a.api('/invite', { do: 'send', i: b.i, ...room })).r, { [b.i]: 'game' }); const s = await b.sync(); same(s.i.l, [{ i: a.i, n: 'Ann', ...room, e: W.t + 600 }]); eq(s.nx, 15); same((await a.sync('room', room)).o.l, [{ i: b.i, s: 'seen' }]);
  assert.ok(!JSON.stringify(await c.sync('match', { room: 'zz', mode: 'br' })).includes('abcd'), 'the others learn no code');
  eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'wait'); W.t += 46; same((await a.api('/invite', { do: 'send', i: 'all', ...room })).r, { [b.i]: 'game', [c.i]: 'later' });
  await a.sync('away'); W.t += 60; eq((await b.sync()).i.l.length, 1, 'looking at a message does not end it'); await a.sync('room', room); eq((await b.sync()).i.l.length, 1); await a.sync('menu'); same((await b.sync()).i.l, [], 'left the room: over');
  W.t += 60; await a.sync('room', room); await a.api('/invite', { do: 'send', i: b.i, ...room }); await b.api('/invite', { do: 'no', i: a.i }); same((await b.sync()).i.l, []); W.t += 60; eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'wait', 'after a no: five minutes'); W.t += 300; await b.sync(); eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'game');
  await b.sync(); for (let i = 0; i < 9; i++) { W.t += 60; await a.sync('room', room); } eq((await b.sync()).i.l.length, 1); W.t += 61; await a.sync('room', room); same((await b.sync()).i.l, [], 'ten minutes');
});
test('invites: only friends, only real rooms, not for others', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'), c = await W.player('C'); await W.friends(a, b); const inv = (p, o) => p.api('/invite', { do: 'send', ...room, ...o });
  eq((await inv(c, { i: a.i })).e, 'who'); same((await inv(c, { i: 'all' })).r, {}); await a.api('/friend', { do: 'add', c: c.c }); eq((await inv(a, { i: c.i })).e, 'who', 'asked is not accepted');
  for (const o of [{ room: 'ABC' }, { room: '' }, { room: 'abc def' }, { room: 'x'.repeat(11) }, { mode: '<b>' }, { mode: 1 }]) eq((await inv(a, { i: b.i, ...o })).e, 'room'); eq((await inv(a, { i: a.i })).e, 'who'); eq((await inv(a, { i: [b.i] })).e, 'who');
  await inv(a, { i: b.i }); await c.api('/invite', { do: 'no', i: a.i }); await c.api('/invite', { do: 'end' }); eq((await b.sync()).i.l.length, 1); await b.api('/friend', { do: 'drop', i: a.i }); same((await b.sync()).i.l, []); let n = 0; for (let i = 0; i < 70; i++) if (!(await inv(a, { i: 'all' })).e) n++; assert.ok(n <= 60);
});
test('push: only when the game is not open, right text, one access token, dead phones forgotten', async () => {
  const W = world({ push: 1 }), a = await W.player('Ann'), b = await W.player('Bob'), tok = 'fid-of-bob_1234567890'; await W.friends(a, b); eq((await b.api('/push', { do: 'on', fid: tok, os: 'a' })).ok, 1); W.t += 500; await a.sync('room', room);
  same((await a.api('/invite', { do: 'send', i: b.i, ...room })).r, { [b.i]: 'push' }); await W.done(); eq(W.sent.length, 1); const m = W.sent[0]; eq(m.u, 'https://fcm.googleapis.com/v1/projects/test-project/messages:send'); eq(m.h.Authorization, 'Bearer at1');
  same(m.m.notification, { title: 'Blind Corner', body: 'Ann invites you to play Zombies' }); same(m.m.data, { k: 'inv', r: 'abcd', m: 'zom', e: String(W.t + 600) }); eq(m.m.android.ttl, '600s'); eq(m.m.fid, tok); assert.ok(Object.values(m.m.data).every(v => typeof v === 'string'));
  const [h, c, s] = new URLSearchParams(W.jwt).get('assertion').split('.'); assert.ok(verify('sha256', Buffer.from(h + '.' + c), publicKey, Buffer.from(s, 'base64url'))); const cl = JSON.parse(Buffer.from(c, 'base64url')); eq(cl.aud, 'https://oauth2.googleapis.com/token'); eq(cl.exp - cl.iat, 3600); eq(JSON.parse(Buffer.from(h, 'base64url')).alg, 'RS256');
  await b.sync(); W.t += 50; eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'game'); await W.done(); eq(W.sent.length, 1, 'open game: no push'); W.t += 20; await a.sync('room', room); await W.done(); eq(W.sent.length, 1); W.t += 25; await a.sync('room', room); await W.done(); eq(W.sent.length, 2, 'not picked up after 40 s: push after all'); W.t += 15; same((await a.sync('room', room)).o.l, [{ i: b.i, s: 'push' }]); await W.done(); eq(W.sent.length, 2); eq(W.tokens, 1);
  W.dead.add(tok); W.t += 200; await a.sync('room', room); await a.api('/invite', { do: 'send', i: b.i, ...room }); await W.done(); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM tokens').get().c, 0); W.t += 50; eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'later');
  await b.api('/push', { do: 'on', fid: 'another-fid-1234567890', os: 'i' }); W.ps = 503; W.t += 50; eq((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i], 'push'); await W.done(); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM tokens').get().c, 1, 'a tired Firebase is no dead phone');
});
test('push: tokens belong to one player, five at most, nobody removes those of others; which errors mean dead', async () => {
  const W = world({ push: 1 }), a = await W.player('A'), b = await W.player('B'), T = i => 'token-number-00000000-' + i, on = (p, i) => p.api('/push', { do: 'on', fid: T(i), os: 'a' }), who = i => (W.DB.raw.prepare('SELECT p FROM tokens WHERE tok=?').get(T(i)) || {}).p;
  await on(a, 0); await b.api('/push', { do: 'off', fid: T(0) }); eq(who(0), a.i); await on(b, 0); eq(who(0), b.i); for (let i = 1; i < 9; i++) { W.t++; await on(a, i); } eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM tokens WHERE p=?').get(a.i).c, 5); eq(who(8), a.i); for (const o of [{ fid: 'x' }, { fid: 'a b'.repeat(10) }, { fid: T(1), do: 'on', os: 'w' }, { fid: T(1) }]) assert.ok((await a.api('/push', o)).e);
  const D = (s, d) => dead(Response.json({ error: { details: d } }, { status: s })); eq(await D(403, [{ errorCode: 'SENDER_ID_MISMATCH' }]), true); eq(await D(400, [{ fieldViolations: [{ field: 'message.fid' }] }]), true); eq(await D(400, [{ fieldViolations: [{ field: 'message.android.ttl' }] }]), false); eq(await D(429, [{ errorCode: 'QUOTA_EXCEEDED' }]), false); eq(await D(404, []), false); eq(await dead(new Response('<html>', { status: 502 })), false);
});
test('push: a broken or missing secret changes nothing else', async () => {
  for (const v of [undefined, '', 'nonsense', '{}', '{"private_key":1}', JSON.stringify({ project_id: 'abcd', client_email: 'x', private_key: 'not a key' })]) { const W = world({ env: { FCM_SERVICE_ACCOUNT: v } }), a = await W.player('A'), b = await W.player('B'); await W.friends(a, b); await b.api('/push', { do: 'on', fid: 'fid-1234567890-1234567890', os: 'a' }); W.t += 500; const e = console.error; console.error = () => {}; assert.ok(['later', 'push'].includes((await a.api('/invite', { do: 'send', i: b.i, ...room })).r[b.i])); await W.done(); console.error = e; eq((await b.sync()).i.l.length, 1); eq(W.sent.length, 0); }
});

test('sync: nothing new = a tiny answer, and the pace', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'); eq((await a.sync()).nx, 90, 'no friends: seldom'); await W.friends(a, b); await b.sync(); eq((await a.sync()).nx, 8); const r = await a.sync(), h = { f: r.f.h, q: r.q.h, i: r.i.h }; const s = await a.sync('menu', { h }); same(s, { ok: 1, nx: 8, status: 200 });
  W.t += 200; const x = await a.sync('menu', { h }); eq(x.nx, 20); eq(x.f.l[0].s, 0); for (const bad of [{ st: 'x' }, { st: 'toString' }, { d: '2020-01-01' }, { h: 'x', d: 5 }, { st: 'room', room: 'ABC', mode: 'zom' }, { st: 'room', room: 'abc' }]) assert.ok((await a.sync('menu', bad)).e, JSON.stringify(bad)); eq((await a.sync('menu', { h: [1, 2] })).ok, 1);
  W.env.SYNC_PACE = '200'; eq((await a.sync()).nx, 40);
});
test('one key against the data of another', async () => {
  const W = world(), a = await W.player('A'), b = await W.player('B'), c = await W.player('C'); await W.friends(a, b); await a.score(60, 120); const before = W.has(a.i);
  // every call c can make, with the ids of a and b in every field he could think of
  for (const p of ['/sync', '/score', '/friend', '/invite', '/push', '/report', '/board']) for (const o of [{ i: a.i, do: 'drop' }, { i: a.i, do: 'yes' }, { i: a.i, do: 'no' }, { i: a.i, do: 'end' }, { i: a.i, id: a.i, me: a.i, a: a.i, p: a.i, do: 'send', ...room, d: DAY, st: 'menu', k: 1, t: 1, sq: '', by: '', tw: 'fast', n: 'Hacked' }]) await c.api(p, o);
  const n = W.DB.raw.prepare('SELECT n FROM players WHERE id=?').get(a.i).n; eq(n, 'A'); eq(W.has(a.i) - W.DB.raw.prepare('SELECT COUNT(*) c FROM reports WHERE t=?').get(a.i).c, before); eq((await b.sync()).f.l.length, 1); eq((await a.api('/board', { d: DAY })).me.k, 60);
  const all = JSON.stringify([await c.sync(), await c.api('/board', { d: DAY }), await c.api('/friend', { do: 'blocked' })]); assert.ok(!all.includes(a.c) && !all.includes(b.c), 'no friend code of a stranger anywhere'); assert.ok(!JSON.stringify([await b.sync(), await b.api('/board', { d: DAY })]).includes(a.key));
});
test('hostile input: nothing breaks, nothing leaks', async () => {
  const W = world(), a = await W.player('A'), bad = ['', 'null', '[]', '5', '"x"', '{', '{"d":', '\u0000', '{"__proto__":{"ok":1},"constructor":{"prototype":{}}}', '{"st":{"$gt":""},"d":["2026-12-26"]}', '[' .repeat(2000), '{"n":"' + 'a'.repeat(5000) + '"}', "{\"c\":\"' OR 1=1;DROP TABLE players;--\",\"do\":\"add\"}", '{"do":"add","c":"%27%22"}', '{"i":1e400,"do":"yes"}', '{"i":9007199254740993,"do":"block"}', '{"i":1.5,"do":"block"}'];
  for (const p of ['/register', '/sync', '/score', '/board', '/friend', '/invite', '/push', '/report', '/delete']) for (const x of bad) { const r = await W.call(a.key, p, x); assert.ok(r.ok || r.e, p + x.slice(0, 20)); assert.ok(r.status < 500, p + ' ' + x.slice(0, 40)); assert.ok(!/SQL|at |Error|node:/.test(JSON.stringify(r)), JSON.stringify(r)); }
  eq((await a.sync()).ok, 1, 'still there: delete needs sure:true');
  for (const p of ['/', '/players', '/__proto__', '/constructor', '/sync/', '/../sync2']) eq((await W.call(a.key, p, {})).e, 'path'); eq((await W.raw('/sync')).status, 404); eq((await W.raw('/sync', { method: 'DELETE' })).status, 404);
  const big = new ReadableStream({ start(c) { for (let i = 0; i < 50; i++) c.enqueue(new Uint8Array(1000).fill(97)); c.close(); } }); eq((await (await W.raw('/sync', { method: 'POST', duplex: 'half', headers: { Authorization: 'Bearer ' + a.key }, body: big })).json()).e, 'body', 'size counted, not believed'); eq((await (await W.raw('/sync', { method: 'POST', headers: { Authorization: 'Bearer ' + a.key }, body: new Uint8Array([0xff, 0xfe, 0x7b]) })).json()).e, 'body');
});
test('database down or the free day used up: a clean answer', async () => {
  const W = world(), a = await W.player('A'), e = console.error; console.error = () => {}; W.DB.log.fail = 'D1_ERROR: exceeded daily limit SECRET DETAILS'; const r = await a.sync(); console.error = e; same(r, { e: 'busy', nx: 300, status: 503 }); W.DB.log.fail = null; eq((await a.sync()).ok, 1);
});
test('origins', async () => {
  const W = world({ env: { EXTRA_ORIGINS: 'https://other.example, https://two.example' } }), go = (o, m = 'OPTIONS') => W.raw('/health', { method: m, headers: { Origin: o } });
  for (const o of ['https://sheetghostdev.github.io', 'https://appassets.androidplatform.net', 'blindcorner://localhost', 'https://html-classic.itch.zone', 'http://localhost:8921', 'http://127.0.0.1:8000', 'https://two.example']) { const r = await go(o); eq(r.status, 204, o); eq(r.headers.get('Access-Control-Allow-Origin'), o); eq(r.headers.get('Vary'), 'Origin'); }
  for (const o of ['https://evil.example', 'https://sheetghostdev.github.io.evil.example', 'http://sheetghostdev.github.io', 'null', 'https://localhost.evil.example', 'http://localhost:80@evil.example', 'https://claude.ai']) { const r = await go(o); eq(r.status, 403, o); eq(r.headers.get('Access-Control-Allow-Origin'), null); } eq(originOk('', undefined), false);
  same(await (await W.raw('/health')).json(), { ok: 1, db: 1, push: 0, turn: 0 });
});
test('quick limits: per address and per key, with Cloudflare counter or without', async () => {
  const W = world(), a = await W.player('A'); let n = 0; for (let i = 0; i < 80; i++) if ((await a.sync()).e === 'slow') n++; eq(n, 20); W.t += 60; eq((await a.sync()).ok, 1);
  n = 0; for (let i = 0; i < 300; i++) if ((await W.raw('/health')).status === 429) n++; assert.ok(n >= 60); const keys = []; W.t += 60; W.env.RL_IP = { limit: async o => (keys.push(o.key), { success: false }) }; eq((await a.sync()).status, 429); assert.match(keys[0], /^[0-9a-f]{24}$/, 'the counter gets the hash, not the address');
});
test('report: three older players hide a name, a new name shows again', async () => {
  const W = world(), a = await W.player('Rude'), R = []; for (let i = 0; i < 4; i++) R.push(await W.player('R' + i)); await a.score(50, 100); const nm = async () => { W.t += 60; return (await R[3].api('/board', { d: DAY })).l[0][2]; };
  for (const r of R.slice(0, 3)) await r.api('/report', { i: a.i }); eq(await nm(), 'Rude', 'keys made today do not count'); await a.sync('menu', { n: 'Ruder' }); await a.sync('menu', { n: 'Rude' }); W.t += 86400; for (let i = 0; i < 5; i++) await R[0].api('/report', { i: a.i }); eq(await nm(), 'Rude', 'one player counts once'); await R[1].api('/report', { i: a.i }); await R[2].api('/report', { i: a.i }); eq(await nm(), 'Player'); await a.sync('menu', { n: 'Kind' }); eq(await nm(), 'Kind'); eq((await a.api('/report', { i: a.i })).e, 'who');
});
test('delete my data: really all of it, and the same key starts anew', async () => {
  const W = world({ push: 1 }), a = await W.player('Gone'), b = await W.player('B'), c = await W.player('C'); await W.friends(a, b); await a.api('/friend', { do: 'add', c: c.c }); await a.score(50, 100); await a.score(40, 100, { d: '2026-12-25' }); await a.api('/push', { do: 'on', fid: 'fid-1234567890-1234567890', os: 'a' }); await a.sync('room', room); await a.api('/invite', { do: 'send', i: b.i, ...room }); await b.api('/report', { i: a.i }); await a.api('/report', { i: b.i }); await b.api('/board', { d: DAY }); await b.api('/board', { d: DAY, w: 1 });
  eq((await a.api('/delete', {})).e, 'do'); eq((await a.api('/delete', { sure: true })).ok, 1); eq(W.has(a.i), 0);
  for (const t of ['players', 'rel', 'scores', 'snap', 'invites', 'tokens', 'reports', 'rl', 'meta']) { const s = JSON.stringify(W.DB.raw.prepare('SELECT * FROM ' + t).all()); assert.ok(!s.includes(String(a.i)) && !s.includes('Gone'), t); }
  eq((await b.api('/board', { d: DAY })).n, 0); same((await b.sync()).f.l, []); same((await c.sync()).q.l, []); eq((await a.sync()).e, 'key'); const r = await a.api('/register', { n: 'New' }); eq(r.new, 1); assert.notEqual(r.i, a.i);
});
test('delete my data: another server that still has the board in memory lets go of it within a minute', async () => {
  const W = world(), a = await W.player('Gone'), b = await W.player('B'); await a.score(50, 100, { d: '2026-12-25' }); W.t += 3 * 86400; const old = { d: '2026-12-25' }; eq((await b.api('/board', old)).n, 1);
  W.DB.raw.exec(`DELETE FROM scores WHERE p=${a.i}; DELETE FROM players WHERE id=${a.i}; DELETE FROM snap`); W.t += 61; eq((await b.api('/board', old)).n, 0);
});
test('cleaning up: old boards, old invites, unused keys, the salts', async () => {
  const W = world(), a = await W.player('Old'), b = await W.player('B'); await W.friends(a, b); await a.score(50, 100); await a.sync('room', room); await a.api('/invite', { do: 'send', i: b.i, ...room }); const day = i => new Date((T0 + i * 86400) * 1000).toISOString().slice(0, 10);
  W.t += 7 * 86400; await W.tidy(); eq((await b.sync('menu', { d: day(7) })).f.l.length, 1); eq((await b.api('/board', { d: DAY })).n, 1, 'seven days back can still be seen'); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM invites').get().c, 0);
  W.t += 20 * 86400; await W.tidy(); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM scores').get().c, 0); for (let i = 60; i <= 400; i += 20) { W.t = T0 + i * 86400; await b.sync('menu', { d: day(i) }); } W.t += 3 * 86400; await W.tidy(); eq(W.has(a.i), 0); eq(W.DB.raw.prepare('SELECT COUNT(*) c FROM players').get().c, 1); assert.ok(W.DB.raw.prepare("SELECT COUNT(*) c FROM meta WHERE k LIKE 'salt%'").get().c <= 1); for (const s of W.DB.log.scans) SCANS.add(s);
});
test('cost: rows read and written for each call, with 2,000 players on the board', async t => {
  const W = world(), a = await W.player('Me'), raw = W.DB.raw, N = 2000, fr = 25, day = dayNum(DAY), P = raw.prepare('INSERT INTO players(id,kh,code,n,made,used,seen,st) VALUES(?,?,?,?,1,1,?,1)'), S = raw.prepare('INSERT INTO scores(b,p,s,k,t,at) VALUES(?,?,?,?,?,0)'), L = raw.prepare('INSERT INTO rel(a,b,f,x,at) VALUES(?,?,1,0,0)');
  raw.exec('BEGIN'); for (let i = 1; i <= N; i++) { const k = i * 7919 % 500, s = i % 900; P.run(i, 'h' + i, 'c' + i, 'P' + i, W.t); S.run(day, i, k * 1e6 + s, k, s); if (i <= fr) { L.run(a.i, i); L.run(i, a.i); } } raw.exec('COMMIT');
  const M = {}, go = async (n, f) => { W.DB.count(); const r = await f(); await W.done(); M[n] = W.DB.count(); return r; };
  await go('score', () => a.score(20, 100)); forgetBoards(); raw.exec('DELETE FROM snap'); await go('board, made anew', () => a.api('/board', { d: DAY })); await go('board, finished', () => a.api('/board', { d: DAY })); forgetBoards(); await go('board, finished, other server', () => a.api('/board', { d: DAY })); await go('board of friends', () => a.api('/board', { d: DAY, f: 1 })); await go('sync, 25 friends', () => a.sync()); W.t += 15; await go('sync, 15 s later', () => a.sync()); W.t += 40; await go('sync, 55 s later', () => a.sync()); await a.sync('room', room); await go('invite all, 25 friends', () => a.api('/invite', { do: 'send', i: 'all', ...room }));
  for (const [n, c] of Object.entries(M)) t.diagnostic(`${n}: about ${c.read} rows read, ${c.written} written, ${c.trips} trips`); t.diagnostic('a board of 2,000 is good for ' + goodFor(N) + ' s');
  // the 1,000,000th player is as cheap as the first: only what must read a whole table does
  assert.ok(M['sync, 15 s later'].read < 120 && M['sync, 15 s later'].written === 0); assert.ok(M['board, finished'].read < 60); assert.ok(M['score'].written <= 8);
  for (const s of W.DB.log.scans) SCANS.add(s);
});
test('the moderation lines in README.md work as they stand', async () => {
  const md = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8'), [LIST, OFF, HELD, REL, NAME, GONE] = [...md.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]), W = world(), a = await W.player('A'), b = await W.player('B'), raw = W.DB.raw, put = (q, i) => q.replaceAll('PLAYER', String(i));
  await a.score(40, 100, { d: '2026-12-25' }); await b.score(30, 100); await a.score(1300, 1300); eq(raw.prepare(LIST).all().length, 2); eq(raw.prepare(HELD).all()[0].id, a.i);
  raw.exec(put(REL, a.i)); W.t += 61; let r = await b.api('/board', { d: DAY }); eq(r.l[0][4], 1300); r = await b.api('/board', { d: DAY, w: 1 }); eq(r.l[0][4], 1340);
  raw.exec(put(OFF, a.i)); W.t += 61; eq((await b.api('/board', { d: DAY })).n, 1); eq((await b.api('/board', { d: DAY, w: 1 })).n, 1); raw.exec(put(NAME, b.i)); W.t += 61; eq((await a.api('/board', { d: DAY })).l.find(l => l[1] === b.i)[2], 'Player');
  await W.friends(a, b); raw.exec(GONE.replaceAll('CODE', b.c)); eq(W.has(b.i), 0); assert.ok(W.has(a.i) > 0);
});
test('no statement reads a whole table, except cleaning up and deleting', async () => {
  const src = ['app', 'board', 'friends', 'reports', 'lobby'].map(f => fs.readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8')).join(''); assert.ok(!/prepare\(/.test(src), 'prepared in one place only');
  assert.ok(SCANS.size, 'the plans were looked at'); const ok = [/^DELETE FROM snap/, /^DELETE FROM (invites|rl|errs|msgs|games) WHERE (at|e|la)</, /^DELETE FROM meta WHERE k LIKE/, /^DELETE FROM reports WHERE t=\? OR f=/]; for (const s of SCANS) assert.ok(ok.some(r => r.test(s)), 'reads everything: ' + s);
});

test('New Year daily: only Countdown counts on 31 December and 1 January, and only then', () => {
  const r = (d, tw) => scoreOk({ d, k: 40, t: 90, by: 'Zombie', sq: '333', tw, v: 2 });
  for (const d of ['2026-12-31', '2027-01-01', '2027-12-31']) { assert.ok(r(d, 'count')); assert.equal(r(d, 'half'), null); assert.equal(r(d, 'big'), null); }
  for (const d of ['2026-12-30', '2027-01-02', '2026-12-26']) { assert.ok(r(d, 'half')); assert.equal(r(d, 'count'), null); }
});

test('harder daily from 27 December 2026: only scores marked v 2', () => {
  const r = (d, v, k = 60, t = 118) => scoreOk({ d, k, t, by: 'Zombie', sq: '333', tw: 'fast', v });
  assert.ok(r('2026-12-26')); assert.equal(r('2026-12-27'), null); assert.ok(r('2026-12-27', 2)); assert.equal(r('2026-12-28', 1), null);
  assert.ok(r('2026-12-27', 2, 155, 119)); assert.equal(r('2026-12-26', undefined, 155, 119), null); assert.equal(r('2026-12-27', 2, 9000), null);
});
