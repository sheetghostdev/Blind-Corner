// The boards. b = a day, or a week (sum of its days). One finished board is kept per b and made again only when it is old, so looking at it stays cheap.
import { RULES, WK, weekOf, weekDays, dayFirst, scoreOk } from './rules.js';
const TOP = 100, mem = new Map();
export const forgetBoards = () => mem.clear();
export const shown = (n, nx) => nx ? 'Player' : n;
// seconds a board is good for. The more players, the longer: one board costs at most about 500,000 rows a day, however many look at it
export const goodFor = (n, over) => over ? 21600 : Math.max(15, Math.ceil((n + 3 * Math.min(n, TOP)) * 86400 / 500000));
const isOver = (b, now) => b >= WK ? b < weekOf(dayFirst(now) - 1) : b < dayFirst(now) - 1;

async function make(q, b, now) {
  const [H, T] = await q.batch([
    q('SELECT s/1000000 AS k,COUNT(*) AS c FROM scores WHERE b=? AND hid=0 GROUP BY s/1000000', b),
    q('SELECT s.p,s.s,p.n,p.cp,p.nx FROM scores s JOIN players p ON p.id=s.p WHERE s.b=? AND s.hid=0 ORDER BY s.s DESC LIMIT ' + TOP, b)]);
  const o = { at: now, h: H.results.map(r => [r.k, r.c]).sort((x, y) => y[0] - x[0]), l: T.results.map(r => [r.p, r.s, shown(r.n, r.nx), r.cp]) }; o.n = o.h.reduce((n, r) => n + r[1], 0);
  await q('INSERT INTO snap(b,at,n,js) VALUES(?,?,?,?) ON CONFLICT(b) DO UPDATE SET at=excluded.at,n=excluded.n,js=excluded.js', b, now, o.n, JSON.stringify({ h: o.h, l: o.l })).run();
  return o;
}
async function snap(q, b, now) {
  const over = isOver(b, now), ok = o => o && now - o.at < goodFor(o.n, over); let o = mem.get(b);
  if (!ok(o) || now - o.got >= 60) {   // after a minute the store is asked again: somebody may have deleted his data
    const r = await q('SELECT at,n,js FROM snap WHERE b=?', b).first(); o = r && { at: r.at, n: r.n, ...JSON.parse(r.js) };
    if (!r) o = await make(q, b, now);
    // only one request makes the new board; the others show the old one meanwhile
    else if (!ok(o) && (await q('UPDATE snap SET at=? WHERE b=? AND at=?', now, b, r.at).run()).meta.changes) o = await make(q, b, now);
    if (mem.size > 30) mem.clear(); o.got = now; mem.set(b, o);
  }
  return o;
}
// same kills and same seconds = same place
const places = L => { let p = 0; return L.map((r, i) => { if (!i || L[i - 1][1] !== r[1]) p = i + 1; return p; }); };
const row = (p, r, hide) => hide && hide.has(r[0]) ? [p, 0, 'Player', '', ...kt(r[1])] : [p, r[0], r[2], r[3], ...kt(r[1])], kt = s => [Math.floor(s / 1000000), s % 1000000];

async function mine(q, me, b, o, my) {   // own row put into the finished board, which may be older than the score
  const L = o.l.filter(r => r[0] !== me.id), z = my ? L.findIndex(r => r[1] <= my.s) : -1;
  if (my && (z >= 0 || L.length < TOP)) { L.splice(z < 0 ? L.length : z, 0, [me.id, my.s, me.n, me.cp]); L.length = Math.min(L.length, TOP); }
  const P = places(L), i = L.findIndex(r => r[0] === me.id); let pl = 0;
  if (i >= 0) pl = P[i];
  else if (my) {
    pl = 1 + o.h.reduce((n, r) => n + (r[0] > my.k ? r[1] : 0), 0) + (await q('SELECT COUNT(*) AS c FROM (SELECT 1 FROM scores WHERE b=? AND hid=0 AND s>? AND s<? LIMIT 500)', b, my.s, (my.k + 1) * 1000000).first()).c;
    pl = Math.max(pl, P[P.length - 1] + 1);
  }
  return { L, P, pl, n: Math.max(o.n, pl, L.length) };
}
export async function board(q, me, b, now) {
  const [o, [M, X]] = await Promise.all([snap(q, b, now), q.batch([q('SELECT s,k,t,hid FROM scores WHERE b=? AND p=?', b, me.id), q('SELECT b FROM rel WHERE a=? AND x>0', me.id)])]);
  const my = M.results[0], hide = new Set(X.results.map(r => r.b)), { L, P, pl, n } = await mine(q, me, b, o, my), out = { n, l: L.map((r, i) => row(P[i], r, hide)), at: o.at };
  if (my) {
    out.me = { p: pl, k: my.k, t: my.t, ...(my.hid === 2 ? { held: 1 } : {}) };
    if (!L.some(r => r[0] === me.id)) {   // the ones around you
      const S = 'SELECT s.p,s.s,p.n,p.cp,p.nx FROM scores s JOIN players p ON p.id=s.p WHERE s.b=? AND s.hid=0 AND ', [U, D] = await q.batch([q(S + 's.s>? ORDER BY s.s ASC LIMIT 2', b, my.s), q(S + 's.s<=? AND s.p<>? ORDER BY s.s DESC LIMIT 2', b, my.s, me.id)]);
      const u = U.results, w = D.results, g = r => [r.p, r.s, shown(r.n, r.nx), r.cp];
      out.a = [...u.map((r, i) => row(pl - 1 - i, g(r), hide)).reverse(), row(pl, [me.id, my.s, me.n, me.cp]), ...w.map((r, i) => row(r.s === my.s ? pl : pl + 1 + i, g(r), hide))];
    }
  }
  return out;
}
export async function friendBoard(q, me, b) {
  const [F, M] = await q.batch([q('SELECT s.p,s.s,p.n,p.cp,p.nx FROM rel r JOIN scores s ON s.b=? AND s.p=r.b JOIN players p ON p.id=r.b WHERE r.a=? AND r.f=1 AND r.x=0 AND s.hid=0', b, me.id), q('SELECT s,k,t,hid FROM scores WHERE b=? AND p=?', b, me.id)]);
  const L = F.results.map(r => [r.p, r.s, shown(r.n, r.nx), r.cp]), my = M.results[0]; if (my) L.push([me.id, my.s, me.n, me.cp]);
  L.sort((x, y) => y[1] - x[1]); const P = places(L), i = L.findIndex(r => r[0] === me.id);
  return { n: L.length, l: L.map((r, j) => row(P[j], r)), ...(my ? { me: { p: P[i], k: my.k, t: my.t, ...(my.hid === 2 ? { held: 1 } : {}) } } : {}) };
}
// The first run of a day is written once; what comes later for the same day changes nothing
export async function score(q, me, day, o, now) {
  const v = scoreOk(o); if (!v) return { e: 'score' };
  let old = await q('SELECT s,k,t,hid FROM scores WHERE b=? AND p=?', day, me.id).first(), nw = 0;
  if (!old) {
    const w = weekOf(day), hid = me.hid ? 1 : v.held ? 2 : 0;
    const [I] = await q.batch([
      q('INSERT INTO scores(b,p,s,k,t,hid,at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING', day, me.id, v.s, v.k, v.t, hid, now),
      q(`INSERT INTO scores(b,p,s,k,t,hid,at) SELECT ?,p,SUM(k)*1000000+SUM(t),SUM(k),SUM(t),?,? FROM scores WHERE p=? AND b IN (?,?,?,?,?,?,?) AND hid=0 GROUP BY p ON CONFLICT(b,p) DO UPDATE SET s=excluded.s,k=excluded.k,t=excluded.t,at=excluded.at`, w, me.hid ? 1 : 0, now, me.id, ...weekDays(w)),
      ...(hid ? [] : [q('UPDATE players SET ld=?,lk=?,lt=? WHERE id=? AND ld<=?', day, v.k, v.t, me.id, day)])]);
    nw = I.meta.changes; old = nw ? { ...v, hid } : await q('SELECT s,k,t,hid FROM scores WHERE b=? AND p=?', day, me.id).first();
  }
  const { pl, n } = await mine(q, me, day, await snap(q, day, now), old);
  return { ok: 1, new: nw, k: old.k, t: old.t, p: pl, n, ...(old.hid === 2 ? { held: 1 } : {}) };
}
