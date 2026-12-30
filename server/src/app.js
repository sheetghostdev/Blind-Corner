// The service. handle(request, env, deps): env.DB is a D1 database, deps = {now, fetch, later}. Tests run the same code on node:sqlite.
import { RULES as R, ABC, WK, okKey, okRoom, okMode, okCard, okId, okFid, originOk, dayNum, dayScorable, dayVisible, dayFirst, weekOf, mark } from './rules.js';
import { cleanName, badChunk } from './names.js';
import { board, friendBoard, score, shown, forgetBoards } from './board.js';
import { friend, invite, endInvites, pushTo, pace, live } from './friends.js';
import { account } from './push.js';
import { sql, take } from './db.js';
import { gameIn, gamesOut, turnOut, hasTurn, oldGames, forgetGames } from './lobby.js';
import { errIn, msgIn, own, ownNew, isOwner, oldReports, forgetFull } from './reports.js';

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const newId = () => { const b = rnd(6); return 1 + b.reduce((v, x) => v * 256 + x, 0); };   // 48 bits
export function newCode() { for (;;) { let s = ''; while (s.length < 6) { const x = rnd(1)[0]; if (x < 232) s += ABC[x % 29]; } if (!badChunk(s) && !/(.)\1\1/.test(s)) return s; } }

// quick limits: Cloudflare's own counter, or one in memory where that is missing
const cnt = new Map();
async function quick(lim, k, n, now) {
  if (lim) { try { return (await lim.limit({ key: k })).success; } catch (e) { return true; } }
  const m = Math.floor(now / 60); let c = cnt.get(k); if (!c || c[0] !== m) { if (cnt.size > 5000) cnt.clear(); cnt.set(k, c = [m, 0]); } return ++c[1] <= n;
}
// an address is only ever used as a hash with a salt that changes every day and is thrown away
let salt = { d: 0, v: '' };
async function who(q, req, now) {
  const d = Math.floor(now / 86400); let ip = req.headers.get('CF-Connecting-IP') || 'none';
  if (ip.includes(':')) { const [a, b = ''] = ip.toLowerCase().split('::'), A = a.split(':').filter(Boolean), B = b.split(':').filter(Boolean); ip = [...A, ...(ip.includes('::') ? Array(Math.max(0, 8 - A.length - B.length)).fill('0') : []), ...B].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':'); }   // IPv6: a home has a whole /64
  if (salt.d !== d) { await q('INSERT INTO meta(k,v,at) VALUES(?,?,?) ON CONFLICT DO NOTHING', 'salt' + d, hex(rnd(16)), now).run(); salt = { d, v: (await q('SELECT v FROM meta WHERE k=?', 'salt' + d).first()).v }; }
  return (await sha(salt.v + ip)).slice(0, 24);
}
export const forgetAll = () => { salt = { d: 0, v: '' }; cnt.clear(); forgetBoards(); forgetFull(); forgetGames(); };

async function body(req, max = R.body) {
  if (+(req.headers.get('Content-Length') || 0) > max || !req.body) return null;
  const rd = req.body.getReader(), P = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { await rd.cancel(); return null; } P.push(value); }
  const a = new Uint8Array(n); let i = 0; for (const p of P) { a.set(p, i); i += p.length; }
  try { const o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(a)); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (e) { return null; }
}

const CODE = { key: 401, slow: 429, busy: 503, path: 404, origin: 403 };
export async function handle(req, env, d) {
  const o = req.headers.get('Origin'), ok = !!o && originOk(o, env.EXTRA_ORIGINS);
  const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(ok ? { 'Access-Control-Allow-Origin': o } : {}) };
  const out = v => new Response(JSON.stringify(v), { status: v.e ? CODE[v.e] || 400 : 200, headers: H });
  if (o && !ok) return out({ e: 'origin' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...H, 'Access-Control-Allow-Methods': 'POST, GET', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' } });
  try { return out(await route(req, env, d)); }
  catch (e) { console.error('error', String(e && e.message).slice(0, 200)); return out({ e: 'busy', nx: 300 }); }   // also when D1's free day is used up: the game then waits
}

async function route(req, env, d) {
  const q = sql(env.DB), now = d.now(), path = new URL(req.url).pathname;
  const ip = await who(q, req, now); if (!await quick(env.RL_IP, ip, 240, now)) return { e: 'slow', nx: 120 };
  if (path === '/health' && req.method === 'GET') { const r = await q("SELECT v FROM meta WHERE k='schema'").first(); return { ok: 1, db: r ? +r.v : 0, push: account(env) ? 1 : 0, turn: hasTurn(env) ? 1 : 0 }; }
  // these two come without a key, so that they also work for somebody without an account, and so that nothing ties them to one
  if (req.method === 'POST' && (path === '/err' || path === '/msg')) { const o = await body(req, path === '/err' ? R.errBody : R.msgBody); return !o ? { e: 'body' } : path === '/err' ? errIn(q, o, now, ip, sha) : msgIn(q, o, now, ip); }
  // games strangers can join, and the relay: no key either (src/lobby.js). GET without extra headers, so that the browser does not ask first
  if (req.method === 'GET' && path === '/games') return gamesOut(q, new URL(req.url).searchParams, now);
  if (req.method === 'GET' && path === '/turn') return req.headers.get('Origin') ? turnOut(q, env, d, now, ip) : { e: 'origin' };
  if (req.method === 'POST' && path === '/game') { const o = await body(req, 400); return o ? gameIn(q, o, now, ip, env) : { e: 'body' }; }
  if (path === '/own') return owner(q, req, env, now);
  const f = Object.hasOwn(PATHS, path) && PATHS[path]; if (!f || req.method !== 'POST') return { e: 'path' };
  const m = /^Bearer (\S{1,100})$/.exec(req.headers.get('Authorization') || ''), key = m ? m[1] : ''; if (!okKey(key)) return { e: 'key' };
  const o = await body(req); if (!o) return { e: 'body' };
  const kh = await sha(key), me = await q('SELECT * FROM players WHERE kh=?', kh).first();
  if (path === '/register') return register(q, me, kh, ip, o, now);
  if (!me) return { e: 'key' };
  if (!await quick(env.RL_KEY, 'k' + me.id, 60, now)) return { e: 'slow', nx: 60 };
  return f(q, me, o, now, env, d);
}

// the owner's page. Whoever is not the owner gets what an unknown address gets, whatever he sends
async function owner(q, req, env, now) {
  const no = { e: 'path' }, m = /^Bearer (\S{1,100})$/.exec(req.headers.get('Authorization') || ''); if (req.method !== 'POST' || !m || !okKey(m[1])) return no;
  const me = await q('SELECT id,code FROM players WHERE kh=?', await sha(m[1])).first(); if (!isOwner(env, me)) return no;
  if (!await quick(env.RL_KEY, 'k' + me.id, 60, now)) return { e: 'slow', nx: 60 };
  const o = await body(req); return o ? own(q, o) : { e: 'body' };
}

const mineOf = p => ({ ok: 1, i: p.id, c: p.code, n: p.n });
async function register(q, me, kh, ip, o, now) {
  if (me) return mineOf(me);   // asking twice is harmless: the answer may have got lost the first time
  if (typeof o.n !== 'string' || (o.cp !== undefined && !okCard(o.cp))) return { e: 'name' };
  if (!await take(q, 'reg:' + ip, 40, 86400, now) || !await take(q, 'reg', 4000, 86400, now)) return { e: 'slow' };
  const n = cleanName(o.n), day = Math.floor(now / 86400);
  for (let i = 0; i < 6; i++) {
    await q('INSERT INTO players(id,kh,code,n,cp,made,used,seen) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING', newId(), kh, newCode(), n, o.cp || '', day, day, now).run();
    const p = await q('SELECT id,code,n FROM players WHERE kh=?', kh).first(); if (p) return { ...mineOf(p), new: 1 };   // not there: id or code was taken, once more
  }
  return { e: 'busy' };
}

const ST = { away: 0, menu: 1, match: 2, room: 3 };
async function sync(q, me, o, now, env, d) {
  const st = Object.hasOwn(ST, o.st) ? ST[o.st] : -1, day = dayNum(o.d); if (st < 0 || !dayVisible(day, now)) return { e: 'sync' };
  const inRoom = st >= 2 && o.room !== undefined; if (inRoom && (!okRoom(o.room) || !okMode(o.mode))) return { e: 'room' };
  // away (another app in front) keeps the room for a moment, so that own invites do not end by looking at a message
  const room = st ? inRoom ? o.room : '' : me.room, mode = st ? inRoom ? o.mode : '' : me.mode, W = [], today = Math.floor(now / 86400), h = o.h && typeof o.h === 'object' ? o.h : {}, pc = pace(env);
  let ren = 0;
  if (o.n !== undefined || o.cp !== undefined) {
    if ((o.n !== undefined && typeof o.n !== 'string') || (o.cp !== undefined && !okCard(o.cp))) return { e: 'name' };
    const n = o.n === undefined ? me.n : cleanName(o.n), cp = o.cp === undefined ? me.cp : o.cp;
    if ((n !== me.n || cp !== me.cp) && await take(q, 'name:' + me.id, 60, 86400, now)) { ren = 1; if (n !== me.n) W.push(q('UPDATE players SET n=?,cp=?,nx=0 WHERE id=?', n, cp, me.id), q('DELETE FROM reports WHERE t=?', me.id)); else W.push(q('UPDATE players SET cp=? WHERE id=?', cp, me.id)); }
  }
  // "still here" is written every 45 s at most: writing is what the free plan has least of
  if (st !== me.st || room !== me.room || mode !== me.mode || now - me.seen >= 45 || me.used !== today) W.push(q('UPDATE players SET st=?,room=?,mode=?,seen=?,used=? WHERE id=?', st, room, mode, now, today, me.id));
  const out = me.ou > now; if (out && room !== me.room) W.push(q('UPDATE invites SET e=? WHERE f=? AND e>?', now, me.id, now), q('UPDATE players SET ou=0 WHERE id=?', me.id));
  if (st === 0) { if (W.length) await q.batch(W); return { ok: 1 }; }
  const boss = isOwner(env, me), n0 = W.length, A = await q.batch([...W,
    q('SELECT p.id,p.n,p.cp,p.nx,p.st,p.seen,p.ld,p.lk,p.lt,p.hid,r.f FROM rel r JOIN players p ON p.id=r.b WHERE r.a=? AND r.f>0', me.id),
    q('SELECT i.f,i.room,i.mode,i.e,i.got,p.n,p.nx,p.st,p.seen,p.room AS pr FROM invites i JOIN players p ON p.id=i.f WHERE i.t=? AND i.e>? AND i.no=0', me.id, now),
    q('SELECT at,n FROM snap WHERE b=?', day),
    ...(out && room && room === me.room ? [q('SELECT t,got,ps,no,at,e FROM invites WHERE f=? AND at>?', me.id, now - R.inviteLife)] : []),
    ...(boss ? ownNew(q) : [])]);
  const M = boss ? A.splice(-2).map(r => r.results[0].n || 0) : null, [P, I, B, O] = A.slice(n0).map(r => r.results), F = [], Q = [];
  for (const p of P) {
    const a = { i: p.id, n: shown(p.n, p.nx), cp: p.cp }; if (p.f === 3) { Q.push(a); continue; } if (p.f === 2) { F.push({ i: p.id, n: a.n, w: 1 }); continue; }   // w: has not answered yet
    a.s = live(p.st, p.seen, now, pc); if (!a.s) { const x = Math.floor((now - p.seen) / 3600); a.l = x < 24 ? x : Math.min(720, x - x % 24); }   // hours, roughly
    if (p.ld === day && !p.hid) { a.k = p.lk; a.t = p.lt; } F.push(a);
  }
  // an invite counts as long as the one who sent it is still in that room
  const L = I.filter(i => i.pr === i.room && (live(i.st, i.seen, now, pc) >= 2 || (!i.st && now - i.seen < 180))).map(i => ({ i: i.f, n: shown(i.n, i.nx), room: i.room, mode: i.mode, e: i.e }));
  if (L.length && I.some(i => !i.got)) await q('UPDATE invites SET got=1 WHERE t=? AND got=0', me.id).run();
  const r = { ok: 1 }, put = (k, v) => { const j = mark(JSON.stringify(v)); if (h[k] !== j) r[k] = { h: j, l: v }; };
  put('f', F); put('q', Q); put('i', L); if (B.length) put('b', [B[0].n, B[0].at]); if (M) put('w', M); if (ren) r.me = { n: W.length ? (o.n === undefined ? me.n : cleanName(o.n)) : me.n };
  if (O) {
    put('o', O.map(i => ({ i: i.t, s: i.no ? 'no' : i.got ? 'seen' : i.ps ? 'push' : 'sent' })));
    const late = O.filter(i => !i.got && !i.ps && !i.no && i.e > now && now - i.at >= R.pushAfter).map(i => i.t);
    if (late.length && account(env)) { await q.batch(late.map(t => q('UPDATE invites SET ps=1 WHERE t=? AND f=?', t, me.id))); await pushTo(q, env, d, me, late, room, mode, O[0].e); }
  }
  r.nx = Math.round((st !== 3 && !L.length && F.some(f => f.s) ? 8 : st === 3 || L.length ? 15 : F.length ? 20 : 90) * pc);   // seconds until the next question; 8 while a friend is about, so that his invite is there at once (28 Dec)
  return r;
}

const PATHS = {
  '/register': register, '/sync': sync,
  '/score': (q, me, o, now) => { const n = dayNum(o.d); return dayScorable(n, now) ? score(q, me, n, o, now) : { e: 'day' }; },
  '/board': async (q, me, o, now) => { const n = dayNum(o.d); if (!dayVisible(n, now)) return { e: 'day' }; const b = o.w === 1 ? weekOf(n) : n; return { ok: 1, ...await (o.f === 1 ? friendBoard(q, me, b) : board(q, me, b, now)) }; },
  '/friend': (q, me, o, now) => friend(q, me, o, now),
  '/invite': (q, me, o, now, env, d) => invite(q, env, d, me, o, now),
  '/push': async (q, me, o, now) => {
    if (!okFid(o.fid)) return { e: 'fid' };
    if (o.do === 'off') { await q('DELETE FROM tokens WHERE tok=? AND p=?', o.fid, me.id).run(); return { ok: 1 }; }
    if (o.do !== 'on' || (o.os !== 'a' && o.os !== 'i')) return { e: 'do' };
    if (!await take(q, 'tok:' + me.id, 20, 86400, now)) return { e: 'slow' };
    await q.batch([q('INSERT INTO tokens(tok,p,os,at) VALUES(?,?,?,?) ON CONFLICT(tok) DO UPDATE SET p=excluded.p,os=excluded.os,at=excluded.at', o.fid, me.id, o.os, now), q('DELETE FROM tokens WHERE p=? AND tok NOT IN (SELECT tok FROM tokens WHERE p=? ORDER BY at DESC,tok=? DESC LIMIT ' + R.devices + ')', me.id, me.id, o.fid)]);
    return { ok: 1 };
  },
  '/report': async (q, me, o, now) => {   // a name somebody finds bad. Three different players, none of them new today, hide it
    if (!okId(o.i) || o.i === me.id) return { e: 'who' }; if (!await take(q, 'rep:' + me.id, 10, 86400, now)) return { e: 'slow' };
    const p = await q('SELECT n FROM players WHERE id=?', o.i).first(); if (!p) return { e: 'who' };
    await q('INSERT INTO reports(t,f,n,at) VALUES(?,?,?,?) ON CONFLICT(t,f) DO UPDATE SET n=excluded.n,at=excluded.at', o.i, me.id, p.n, now).run();
    const c = (await q('SELECT COUNT(*) AS c FROM reports r JOIN players p ON p.id=r.f WHERE r.t=? AND r.n=? AND p.made<?', o.i, p.n, Math.floor(now / 86400)).first()).c;
    if (c >= R.nameReports) await q('UPDATE players SET nx=1 WHERE id=? AND n=?', o.i, p.n).run();
    return { ok: 1 };
  },
  '/delete': async (q, me, o, now) => { if (o.sure !== true) return { e: 'do' }; await erase(q, me.id, now); return { ok: 1 }; },
};

// Everything about one player, on both sides. Finished boards hold names, so they go too and are made again
async function erase(q, id, now) {
  const t = Math.floor(now / 86400), B = []; for (let i = -2; i < R.days + 6; i++) B.push(t - i); for (let i = -1; i < 4; i++) B.push(weekOf(t) - i);
  await q.batch([
    q(`DELETE FROM scores WHERE p=? AND b IN (${B.map(() => '?').join()})`, id, ...B),
    q('DELETE FROM rel WHERE b=? AND a IN (SELECT b FROM rel WHERE a=?)', id, id), q('DELETE FROM rel WHERE a=?', id),
    q('DELETE FROM invites WHERE t=?', id), q('DELETE FROM invites WHERE f=?', id), q('DELETE FROM tokens WHERE p=?', id),
    q('DELETE FROM reports WHERE t=? OR f=?', id, id),
    q(`DELETE FROM rl WHERE k IN (${['add', 'blk', 'inv', 'name', 'tok', 'rep'].map(() => '?').join()})`, ...['add', 'blk', 'inv', 'name', 'tok', 'rep'].map(k => k + ':' + id)),
    q('DELETE FROM rl WHERE k>=? AND k<?', 'ask:' + id + ':', 'ask:' + id + ';'),
    q('DELETE FROM players WHERE id=?', id), q('DELETE FROM snap')]);
  forgetBoards();
}

// every six hours, in small bites
export async function tidyUp(env, d) {
  const q = sql(env.DB), now = d.now(), t = Math.floor(now / 86400), old = dayFirst(now) - R.days - 1;
  await q.batch([
    q('DELETE FROM invites WHERE at<?', now - 3600), q('DELETE FROM rl WHERE e<=?', now),
    q("DELETE FROM meta WHERE k LIKE 'salt%' AND at<?", now - 2 * 86400),
    q('DELETE FROM snap WHERE b<? OR (b>=? AND b<?)', old, WK, weekOf(old)),
    q('DELETE FROM scores WHERE (b,p) IN (SELECT b,p FROM scores WHERE b<? LIMIT 2000)', old),
    q('DELETE FROM scores WHERE (b,p) IN (SELECT b,p FROM scores WHERE b>=? AND b<? LIMIT 2000)', WK, weekOf(old)),
    ...oldReports(q, now), ...oldGames(q, now)]);
  const c = await q("SELECT v FROM meta WHERE k='sweep'").first(), from = c ? +c.v : 0;
  const L = (await q('SELECT id,used FROM players WHERE id>? ORDER BY id LIMIT 5000', from).all()).results, dead = L.filter(p => p.used < t - R.unused).slice(0, 20);
  for (const p of dead) await erase(q, p.id, now);
  const at = dead.length === 20 ? dead[19].id : L.length === 5000 ? L[4999].id : 0;
  await q("INSERT INTO meta(k,v,at) VALUES('sweep',?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,at=excluded.at", String(at), now).run();
}
