// Friends, blocks, invites. Every change writes both sides in one transaction, and asks again inside the statement whether it is still allowed.
import { RULES as R, codeIn, okId, okRoom, okMode, modeName } from './rules.js';
import { shown } from './board.js';
import { push, account } from './push.js';
import { take } from './db.js';

const pair = (q, a, b) => q('SELECT f,x FROM rel WHERE a=? AND b=?', a, b).first();
const noInv = (q, a, b, now) => q('UPDATE invites SET e=?,no=1 WHERE ((t=? AND f=?) OR (t=? AND f=?)) AND e>?', now, a, b, b, a, now);
const gone = (q, a, b) => q('DELETE FROM rel WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND f=0 AND x=0', a, b, b, a);

export async function friend(q, me, o, now) {
  const c = o.do;
  if (c === 'blocked') return { ok: 1, l: (await q('SELECT r.b AS i,p.n,p.nx FROM rel r JOIN players p ON p.id=r.b WHERE r.a=? AND r.x&1 LIMIT 300', me.id).all()).results.map(r => ({ i: r.i, n: shown(r.n, r.nx) })) };
  if (c === 'add') {
    const code = codeIn(o.c); if (!code) return { e: 'code' }; if (code === me.code) return { e: 'self' };
    if (!await take(q, 'add:' + me.id, 60, 86400, now)) return { e: 'slow' };
    const h = await q('SELECT id,n,nx FROM players WHERE code=?', code).first(), r = h && await pair(q, me.id, h.id);
    if (!h || (r && r.x & 2)) return { e: 'none' };   // blocked by that player looks like a code that does not exist
    if (r && r.x & 1) return { e: 'blocked' };
    const who = { i: h.id, n: shown(h.n, h.nx) };
    if (r && r.f === 1) return { ok: 1, s: 'friends', ...who }; if (r && r.f === 2) return { ok: 1, s: 'sent', ...who };
    if (r && r.f === 3) return yes(q, me, h.id, now);
    const [A, B] = await q.batch([q('SELECT f,COUNT(*) AS c FROM rel WHERE a=? GROUP BY f', me.id), q('SELECT f,COUNT(*) AS c FROM rel WHERE a=? GROUP BY f', h.id)]), n = (L, f) => (L.results.find(x => x.f === f) || { c: 0 }).c;
    if (n(A, 1) >= R.friends) return { e: 'full' }; if (n(A, 2) >= R.sent) return { e: 'many' };
    if (n(B, 1) >= R.friends || n(B, 3) >= R.received) return { e: 'theirs' };
    if (!await take(q, 'ask:' + me.id + ':' + h.id, 3, 7 * 86400, now)) return { e: 'slow' };   // no asking again and again after a no
    const I = 'INSERT INTO rel(a,b,f,x,at) VALUES(?,?,?,0,?) ON CONFLICT(a,b) DO UPDATE SET f=excluded.f,at=excluded.at WHERE f=0 AND x=0';
    await q.batch([q(I, me.id, h.id, 2, now), q(I, h.id, me.id, 3, now)]);
    return { ok: 1, s: 'sent', ...who };
  }
  const i = o.i; if (!okId(i) || i === me.id) return { e: 'who' };
  if (c === 'yes') return yes(q, me, i, now);
  if (c === 'no' || c === 'drop') {   // a request turned down (3), taken back (2), or a friend removed (1)
    const f = c === 'no' ? [3, 2] : null, D = f ? 'DELETE FROM rel WHERE a=? AND b=? AND x=0 AND f=' : 'DELETE FROM rel WHERE a=? AND b=? AND x=0 AND f IN (1,2,3)';
    await q.batch([q(D + (f ? f[0] : ''), me.id, i), q(D + (f ? f[1] : ''), i, me.id), ...(f ? [] : [noInv(q, me.id, i, now)])]);
    return { ok: 1 };
  }
  if (c === 'block') {
    if (!await take(q, 'blk:' + me.id, 100, 86400, now)) return { e: 'slow' };
    if (!await q('SELECT 1 AS y FROM players WHERE id=?', i).first()) return { e: 'who' };
    if ((await q('SELECT COUNT(*) AS c FROM rel WHERE a=? AND x&1', me.id).first()).c >= R.blocks) return { e: 'full' };
    const I = 'INSERT INTO rel(a,b,f,x,at) VALUES(?,?,0,?,?) ON CONFLICT(a,b) DO UPDATE SET f=0,x=rel.x|excluded.x,at=excluded.at';
    await q.batch([q(I, me.id, i, 1, now), q(I, i, me.id, 2, now), noInv(q, me.id, i, now)]);
    return { ok: 1 };
  }
  if (c === 'unblock') {
    await q.batch([q('UPDATE rel SET x=x&~1 WHERE a=? AND b=?', me.id, i), q('UPDATE rel SET x=x&~2 WHERE a=? AND b=?', i, me.id), gone(q, me.id, i)]);
    return { ok: 1 };
  }
  return { e: 'do' };
}
async function yes(q, me, i, now) {
  const [A, B] = await q.batch([q('SELECT COUNT(*) AS c FROM rel WHERE a=? AND f=1', me.id), q('SELECT COUNT(*) AS c FROM rel WHERE a=? AND f=1', i)]);
  if (A.results[0].c >= R.friends) return { e: 'full' }; if (B.results[0].c >= R.friends) return { e: 'theirs' };
  const U = 'UPDATE rel SET f=1,at=? WHERE a=? AND b=? AND x=0 AND f=', [r] = await q.batch([q(U + 3, now, me.id, i), q(U + 2, now, i, me.id)]);
  if (!r.meta.changes) return { e: 'who' };
  const h = await q('SELECT n,nx FROM players WHERE id=?', i).first();
  return { ok: 1, s: 'friends', i, n: h ? shown(h.n, h.nx) : 'Player' };
}

// ---- who is there. A match sends nothing, so it counts as running for up to 45 minutes after the last word
export const pace = env => Math.min(1000, Math.max(50, +env.SYNC_PACE || 100)) / 100;
export const live = (st, seen, now, pc) => st === 2 ? (now - seen < 2700 ? 2 : 0) : st && now - seen < 100 * Math.max(1, pc) ? st : 0;

export async function invite(q, env, d, me, o, now) {
  if (o.do === 'no') { if (!okId(o.i)) return { e: 'who' }; await q('UPDATE invites SET no=1,e=? WHERE t=? AND f=? AND no=0', now, me.id, o.i).run(); return { ok: 1 }; }
  if (o.do === 'end') { await endInvites(q, me, now); return { ok: 1 }; }
  if (o.do !== 'send') return { e: 'do' };
  if (!okRoom(o.room) || !okMode(o.mode)) return { e: 'room' };
  const all = o.i === 'all'; if (!all && !okId(o.i)) return { e: 'who' };
  if (!await take(q, 'inv:' + me.id, 60, 3600, now)) return { e: 'slow' };
  const S = 'SELECT p.id,p.st,p.seen FROM rel r JOIN players p ON p.id=r.b WHERE r.a=? AND r.f=1 AND r.x=0', pc = pace(env);
  let F = (await (all ? q(S, me.id) : q(S + ' AND r.b=?', me.id, o.i)).all()).results.map(p => ({ i: p.id, s: live(p.st, p.seen, now, pc) }));
  if (all) F = F.filter(p => p.s); else if (!F.length) return { e: 'who' };
  if (!F.length) return { ok: 1, r: {} };
  const e = now + R.inviteLife, can = !!account(env);
  // in the menus or a room the game picks it up itself; if it has not after 40 s, sync() below pushes after all
  const W = await q.batch([q('UPDATE players SET st=3,room=?,mode=?,seen=?,ou=? WHERE id=?', o.room, o.mode, now, e, me.id),
    ...F.map(p => q(`INSERT INTO invites(t,f,room,mode,at,e,got,ps,no) SELECT b,a,?,?,?,?,0,?,0 FROM rel WHERE a=? AND b=? AND f=1 AND x=0
      ON CONFLICT(t,f) DO UPDATE SET room=excluded.room,mode=excluded.mode,at=excluded.at,e=excluded.e,got=0,ps=excluded.ps,no=0 WHERE invites.at<=excluded.at-(CASE invites.no WHEN 1 THEN ${R.inviteWaitNo} ELSE ${R.inviteWait} END)`, o.room, o.mode, now, e, can && (p.s === 0 || p.s === 2) ? 1 : 0, me.id, p.i))]);
  const r = {}, P = []; F.forEach((p, n) => { r[p.i] = !W[n + 1].meta.changes ? 'wait' : p.s === 1 || p.s === 3 ? 'game' : 'later'; if (r[p.i] === 'later') P.push(p.i); });
  for (const i of await pushTo(q, env, d, me, P, o.room, o.mode, e)) r[i] = 'push';
  return { ok: 1, r };
}
export async function endInvites(q, me, now) { await q.batch([q('UPDATE invites SET e=? WHERE f=? AND e>?', now, me.id, now), q('UPDATE players SET ou=0 WHERE id=?', me.id)]); }
// gives back the players who have a phone to push to; the sending itself goes on after the answer
export async function pushTo(q, env, d, me, L, room, mode, e) {
  if (!L.length || !account(env)) return new Set();
  const T = (await q.batch(L.slice(0, R.pushMax).map(i => q('SELECT tok,p FROM tokens WHERE p=? LIMIT ' + R.devices, i)))).flatMap(r => r.results).slice(0, R.pushMax);
  const text = shown(me.n, me.nx) + ' invites you to play ' + modeName(mode);
  const job = push(env, d, T.map(t => ({ tok: t.tok, i: me.id, text, room, mode, e }))).then(D => D.length && q.batch(D.map(t => q('DELETE FROM tokens WHERE tok=?', t)))).catch(() => console.error('push failed'));
  if (d.later) d.later(job); else await job;
  return new Set(T.map(t => t.p));
}
