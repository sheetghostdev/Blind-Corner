import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { world, DAY, T0 } from './world.mjs'; import { RULES as R } from '../src/rules.js'; import { errOk, msgOk, verNum } from '../src/reports.js';
const eq = assert.equal, same = assert.deepEqual;
const place = { md: 'zom', w: 'match', pf: 'play', pl: 2, ph: 'Pixel 8', os: 'Android 15', wv: 'Chrome 143', sc: '844x390@3', mem: 8, gx: 1 };
const err = (o = {}) => ({ v: '1.0.90', k: 'loop', m: "Cannot read properties of undefined (reading 'x')", st: ['drawBody 2045:311', 'loop 9000:5'], ...place, up: 12, x: 40, fps: 0, sp: ['home', 'modes', 'zom'], ...o });
const msg = (o = {}) => ({ v: '1.0.90', kind: 1, tx: 'The door does not open', ...place, ...o });
const post = async (W, path, o, ip) => { const a = W.ip; if (ip) W.ip = ip; const r = await W.raw(path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: typeof o === 'string' ? o : JSON.stringify(o) }); W.ip = a; const j = await r.json(); j.status = r.status; return j; };
const n = (W, t, w = '1') => W.DB.raw.prepare(`SELECT COUNT(*) c FROM ${t} WHERE ${w}`).get().c;
const boss = async (W, name = 'Boss') => { const p = await W.player(name); W.env.OWNER_CODES = 'XXXXXX, ' + p.c.slice(0, 3).toLowerCase() + ' ' + p.c.slice(3); return p; };

test('errors: no account needed, the same one is one row, another version another row', async () => {
  const W = world(); eq((await post(W, '/err', { l: [err()] })).ok, 1); eq((await post(W, '/err', { l: [err({ ph: 'SM-S911B' })] })).ok, 1); eq((await post(W, '/err', { l: [err()] })).ok, 1); eq((await post(W, '/err', { l: [err()] }, '198.51.100.9')).ok, 1);
  let e = W.DB.raw.prepare('SELECT * FROM errs').all(); eq(e.length, 1); eq(e[0].c, 4); eq(e[0].pm, 3, 'two phones at one address, one at another'); eq(n(W, 'players'), 0);
  W.t += 86400; await post(W, '/err', { l: [err()] }); e = W.DB.raw.prepare('SELECT * FROM errs').all(); eq(e[0].pc, 1, 'a new day counts anew'); eq(e[0].pm, 3); eq(e[0].la - e[0].fi, 86400);
  await post(W, '/err', { l: [err({ v: '1.0.91' }), err({ m: 'x is not a function' }), err({ st: ['drawBody 2045:900'] })] }); eq(n(W, 'errs'), 4);
  await post(W, '/err', { l: [err({ m: 'No tile 1234' })] }); await post(W, '/err', { l: [err({ m: 'No tile 77' })] }); eq(n(W, 'errs'), 5, 'numbers in the message do not matter');
});
test('errors: a few samples, the first and the newest', async () => {
  const W = world(), o = await boss(W); for (let i = 0; i < 12; i++) { W.t += 60; await post(W, '/err', { l: [err({ up: i })] }, '203.0.113.' + i); }
  const l = await o.api('/own', { do: 'errs' }), r = (await o.api('/own', { do: 'err', i: l.l[0].i })).r; same(r.cx.map(c => c.up), [0, 8, 9, 10, 11]); eq(r.c, 12); same(r.st, err().st); eq(r.cx[4].ph, 'Pixel 8');
});
test('errors: every field is checked, nothing half right gets in', async () => {
  const W = world(), bad = { v: ['1.0', '', 7, '1.0.90; DROP', '1.0.9000000'], k: ['x', null], m: ['', ' ', 'x'.repeat(201), 'caf\u00e9', 'a\nb', 5], st: ['x', Array(7).fill('a 1:1'), ['x'.repeat(91)], ['<b> 1:1"'], [5]], md: ['ZOM', 'x'.repeat(9), 1], w: ['moon'], pf: ['pc'], pl: [-1, 17, 1.5, '2'], ph: ['x'.repeat(41), '<img>'], os: ["';--"], wv: ['\u202e'], sc: ['big', '1x1@1'], mem: [65, null], gx: [2, true], up: [-1, 1e6], x: [0, NaN], fps: [999], sp: [['Jonathan\u00e9'], Array(11).fill('a'), 'a', [1], ['A']] };
  for (const [k, L] of Object.entries(bad)) for (const v of L) { assert.equal(errOk(err({ [k]: v })), null, k + ' ' + JSON.stringify(v)); }
  for (const k of Object.keys(err())) { const e = err(); delete e[k]; eq(errOk(e), null, 'without ' + k); }
  assert.ok(errOk(err())); assert.ok(errOk(err({ st: [], sp: [], md: '' })));
  eq(errOk(err({ name: 'Jon', key: 'x' })).c.name, undefined, 'what is not on the list is not kept');
  for (const b of [{}, { l: [] }, { l: Array(6).fill(err()) }, { l: [err(), err({ v: 'x' })] }, { l: [null] }, { l: 'x' }]) eq((await post(W, '/err', b)).e, 'err'); eq(n(W, 'errs'), 0);
  for (const b of ['', '[]', '{', 'null', '"x"']) eq((await post(W, '/err', b)).e, 'body'); eq((await post(W, '/err', '{"l":"' + 'x'.repeat(R.errBody) + '"}')).e, 'body'); eq((await W.raw('/err')).status, 404);
  const s = errOk(err({ m: 'Failed at https://sheetghostdev.github.io/Blind-Corner/?r=tiger42 by jon@mail.example key 0123456789abcdef0123456789abcdef 12345678' })).m; assert.ok(!/tiger|jon@|abcdef|12345678/.test(s), s);
  const big = err({ m: 'x'.repeat(200), st: Array(6).fill('y'.repeat(90)), sp: Array(10).fill('z'.repeat(20)), ph: 'p'.repeat(40) }); assert.ok(JSON.stringify({ l: Array(5).fill(big) }).length < R.errBody, 'five of the longest fit');
});
test('messages: text is kept as text, cleaned of what cannot be seen', async () => {
  const W = world(), o = await boss(W), t = '<img src=x onerror=alert(1)>\n\n\n\n"quoted" \u202eabc\u0000 \u{1F600}'; eq((await post(W, '/msg', msg({ tx: t }))).ok, 1);
  const r = await o.api('/own', { do: 'msgs' }); eq(r.n, 1); eq(r.l[0].tx, '<img src=x onerror=alert(1)>\n\n"quoted" abc \u{1F600}'); eq(r.l[0].k, 1); eq(r.l[0].cx.ph, 'Pixel 8'); eq(r.l[0].cx.tx, undefined);
  for (const b of [{ tx: '' }, { tx: ' \n\t\u200b' }, { tx: 'x'.repeat(501) }, { tx: 5 }, { kind: 4 }, { kind: '1' }, { v: '' }, { ph: '<' }]) eq((await post(W, '/msg', msg(b))).e, 'msg', JSON.stringify(b).slice(0, 40));
  eq((await post(W, '/msg', msg({ tx: '\u{1F600}'.repeat(250) }), '198.51.100.10')).ok, 1); eq((await post(W, '/msg', msg({ tx: '\u6f22'.repeat(500) }), '198.51.100.11')).ok, 1); assert.ok(msgOk(msg({ tx: '\n'.repeat(400) + 'a' })));
});
test('limits: one address, everybody, made-up errors; the rest of the service goes on', async () => {
  const W = world(), a = await W.player('A'); let k = 0, r; for (let i = 0; i < 30; i++) { r = await post(W, '/err', { l: [err()] }); if (r.ok) k++; } eq(k, R.errIp); eq(r.status, 429); assert.ok(r.nx > 3600 && r.nx <= 86400);
  k = 0; for (let i = 0; i < 20; i++) if ((await post(W, '/msg', msg())).ok) k++; eq(k, R.msgIp);
  W.t += 120; k = 0; for (let i = 0; i < R.msgDay + 50; i++) if ((await post(W, '/msg', msg(), '10.1.' + (i >> 8) + '.' + (i & 255))).ok) k++; eq(k, R.msgDay - R.msgIp);
  k = 0; for (let i = 0; i < R.errDay + 60; i++) if ((await post(W, '/err', { l: [err({ m: 'made up ' + String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0) % 26, 97 + (i / 676 | 0)) })] }, '10.2.' + (i >> 8) + '.' + (i & 255))).ok) k++; eq(k, R.errDay - R.errIp); eq(n(W, 'errs'), R.errNew);
  W.DB.count(); await post(W, '/err', { l: [err()] }, '10.9.9.9'); eq(W.DB.count().written, 0, 'a full day costs nothing more'); eq((await a.sync()).ok, 1);
  W.t += 86400; eq((await post(W, '/err', { l: [err()] }, '10.9.9.9')).ok, 1); eq((await post(W, '/msg', msg(), '10.9.9.9')).ok, 1);
});
test('only the owner can read: everybody else gets what an unknown address gets', async () => {
  const W = world(), o = await boss(W), b = await W.player('B'); await post(W, '/err', { l: [err()] }); await post(W, '/msg', msg()); const un = await b.api('/nothing', { do: 'errs' }); same(un, { e: 'path', status: 404 });
  for (const q of [{ do: 'errs' }, { do: 'msgs' }, { do: 'err', i: 1 }, { do: 'errdone', i: 1 }, { do: 'msgdone', i: 1 }, {}, 'x']) { same(await b.api('/own', q), un); same(await W.call('0123456789abcdef0123456789abcdef', '/own', q), un); same(await W.call('short', '/own', q), un); }
  eq((await W.raw('/own')).status, 404); eq((await W.raw('/own', { method: 'POST', body: '{"do":"errs"}' })).status, 404); eq(n(W, 'errs', 'dn=1') + n(W, 'msgs', 'dn=1'), 0); eq((await o.api('/own', { do: 'errs' })).n, 1);
  eq((await b.sync()).w, undefined); same((await o.sync()).w.l, [1, 1]);
  for (const c of [undefined, '', ' , ,', 5, '*', o.c.slice(0, 5)]) { W.env.OWNER_CODES = c; same(await o.api('/own', { do: 'errs' }), un, String(c)); eq((await o.sync()).w, undefined); }
  W.env.OWNER_CODES = b.c + ',' + o.c; eq((await b.api('/own', { do: 'errs' })).n, 1); eq((await o.api('/own', { do: 'errs' })).n, 1); eq((await o.api('/own', { do: 'x' })).e, 'do'); eq((await o.api('/own', { do: 'err', i: 99 })).e, 'do');
});
test('nothing stored says who sent it', async () => {
  const W = world(), a = await W.player('Jonathan'); await W.call(a.key, '/err', { l: [err()] }); await W.call(a.key, '/msg', msg()); const all = JSON.stringify(['errs', 'errph', 'msgs'].map(t => W.DB.raw.prepare('SELECT * FROM ' + t).all()));
  for (const x of [a.key, a.c, String(a.i), 'Jonathan', W.ip, W.DB.raw.prepare('SELECT kh FROM players').get().kh]) assert.ok(!all.includes(x), x);
});
test('done: hidden in this version and older ones, back in a newer one', async () => {
  const W = world(), o = await boss(W), go = async v => { W.t += 5; await post(W, '/err', { l: [err({ v, st: ['drawBody ' + v.slice(4) + ':7'] })] }, '10.0.0.' + W.t % 250); }, list = async () => (await o.api('/own', { do: 'errs' })).l;
  await go('1.0.90'); await go('1.0.89'); let l = await list(); same(l.map(e => e.v), ['1.0.90', '1.0.89']); eq((await o.sync()).w.l[0], 2);
  await o.api('/own', { do: 'errdone', i: l[0].i }); eq((await list()).length, 0); eq((await o.sync()).w.l[0], 0); await go('1.0.90'); await go('1.0.88'); eq((await list()).length, 0); eq((await o.sync()).w.l[0], 0, 'no dot for it either');
  await go('1.0.100'); l = await list(); eq(l.length, 1); eq(l[0].v, '1.0.100'); eq(l[0].bk, 1); assert.ok(verNum('1.0.100') > verNum('1.0.99') && verNum('2.0.0') > verNum('1.9.99999'));
  await post(W, '/msg', msg()); const m = (await o.api('/own', { do: 'msgs' })).l[0]; eq((await o.sync()).w.l[1], m.i); await o.api('/own', { do: 'msgdone', i: m.i }); eq((await o.api('/own', { do: 'msgs' })).n, 0); eq((await o.sync()).w.l[1], 0);
});
test('60 and more: newest version first, then the most frequent; an answer the game can take', async () => {
  const W = world(), o = await boss(W); for (let i = 0; i < 130; i++) { W.t += 1; const e = err({ m: 'E' + 'x'.repeat(190) + String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0)), v: '1.0.' + (88 + i % 3) }); for (let j = 0; j <= i % 4; j++) await post(W, '/err', { l: [e] }, '10.0.' + j + '.' + i); if (i % 1 === 0) await post(W, '/msg', msg({ tx: '\u6f22'.repeat(500) }), '10.4.0.' + i); }
  W.t += 100; W.DB.count(); const r = await o.api('/own', { do: 'errs' }), m = await o.api('/own', { do: 'msgs' }); eq(r.n, 130); eq(r.l.length, 100); eq(m.n, 130); eq(m.l.length, 100); assert.ok(JSON.stringify(r).length < 200000 && JSON.stringify(m).length < 200000); same([...r.l].sort((a, b) => verNum(b.v) - verNum(a.v) || b.c - a.c).map(e => e.i + '').length, 100);
  for (let i = 1; i < r.l.length; i++) { const a = r.l[i - 1], b = r.l[i]; assert.ok(verNum(a.v) > verNum(b.v) || (a.v === b.v && a.c >= b.c)); if (m.l[i]) assert.ok(m.l[i - 1].at >= m.l[i].at); }
});
test('gone after 90 days, the counting of phones after two', async () => {
  const W = world(); await post(W, '/err', { l: [err()] }); await post(W, '/msg', msg()); W.t += 3 * 86400; await W.tidy(); eq(n(W, 'errph'), 0); eq(n(W, 'errs') + n(W, 'msgs'), 2); W.t = T0 + 89 * 86400; await W.tidy(); eq(n(W, 'errs') + n(W, 'msgs'), 2); W.t = T0 + 91 * 86400; await W.tidy(); eq(n(W, 'errs') + n(W, 'msgs'), 0);
});
test('cost of a report, and of the owner looking', async t => {
  const W = world(), o = await boss(W); await post(W, '/err', { l: [err()] }); await post(W, '/err', { l: [err()] }, '10.0.0.1'); const M = {}, go = async (n, f) => { W.DB.count(); await f(); M[n] = W.DB.count(); };
  await go('error, known', () => post(W, '/err', { l: [err()] }, '10.0.0.2')); await go('error, new', () => post(W, '/err', { l: [err({ m: 'new' })] }, '10.0.0.3')); await go('five new errors', () => post(W, '/err', { l: ['a', 'b', 'c', 'd', 'e'].map(m => err({ m })) }, '10.0.0.4')); await go('message', () => post(W, '/msg', msg(), '10.0.0.5')); await go('owner, list', () => o.api('/own', { do: 'errs' })); await o.sync(); W.t += 15; await go('owner, sync', () => o.sync());
  for (const [k, c] of Object.entries(M)) t.diagnostic(`${k}: about ${c.read} rows read, ${c.written} written, ${c.trips} trips`); assert.ok(M['error, known'].written <= 5); assert.ok(M['five new errors'].written * R.errDay <= 45000, 'the worst day leaves half of the free plan'); 
  const src = fs.readFileSync(new URL('../src/reports.js', import.meta.url), 'utf8'); assert.ok(!/prepare\(/.test(src)); const ok = [/^DELETE FROM (errs|msgs) WHERE (la|at)</]; await W.tidy(); for (const s of W.DB.log.scans) if (/errs|msgs|errph/.test(s)) assert.ok(ok.some(r => r.test(s)), 'reads everything: ' + s);
});
test('the lines in README.md work as they stand', async () => {
  const W = world(), md = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8'), L = [...md.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]).filter(s => /FROM (errs|msgs)/.test(s)); eq(L.length, 2); await post(W, '/err', { l: [err()] }); await post(W, '/msg', msg()); const [e, m] = L.map(s => W.DB.raw.prepare(s).all()); eq(e[0].times, 1); eq(m[0].kind, 'broke'); assert.match(e[0].last, /^2026-12-26 12/);
});
test('health and the owner setting in wrangler.toml', async () => {
  const W = world(); same(await (await W.raw('/health')).json(), { ok: 1, db: 1, push: 0, turn: 0 }); const w = fs.readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8'); eq((w.match(/^OWNER_CODES = "[A-Za-z0-9 ,-]*"$/gm) || []).length, 1, 'deploy.sh looks for this line');
});
