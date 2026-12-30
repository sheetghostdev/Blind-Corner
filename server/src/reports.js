// Error reports and messages from players: /err and /msg need no key, /own is only for the owner (OWNER_CODES). Nothing that says who sent it is stored.
import { RULES as R, okMode, mark } from './rules.js';
import { take } from './db.js';

// ---- checks. Everything is built anew from checked fields; what is not on the list is not kept
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const str = (v, n, rx) => typeof v === 'string' && v.length <= n && rx.test(v);
const PLAIN = /^[\x20-\x7e]*$/, WHERE = ['start', 'menu', 'room', 'match', 'over', 'home'], KIND = ['err', 'rej', 'loop', 'end', 'slow'], FROM = ['play', 'apk', 'ios', 'web', 'itch'];
export const okVer = v => str(v, 13, /^\d{1,3}\.\d{1,3}\.\d{1,5}$/);
export const verNum = v => { const [a, b, c] = v.split('.').map(Number); return a * 1e8 + b * 1e5 + c; };
// phone and place: the same for errors and messages
function place(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const ok = (o.md === '' || okMode(o.md)) && WHERE.includes(o.w) && FROM.includes(o.pf) && int(o.pl, 0, 16) && str(o.ph, 40, /^[\w .,+()\/-]*$/) && str(o.os, 24, /^[\w. ]*$/) && str(o.wv, 24, /^[\w. ]*$/)
    && str(o.sc, 20, /^\d{2,5}x\d{2,5}@\d(\.\d{1,2})?$/) && int(o.mem, 0, 64) && int(o.gx, 0, 1);
  return ok ? { md: o.md, w: o.w, pf: o.pf, pl: o.pl, ph: o.ph, os: o.os, wv: o.wv, sc: o.sc, mem: o.mem, gx: o.gx } : null;
}
// addresses, mail addresses and long numbers have no business here. The game takes them out already; this is the second look
const scrub = s => s.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '*').replace(/\S+@\S+\.\S+/g, '*').replace(/\b[0-9a-f]{16,}\b/gi, '*').replace(/\d{7,}/g, '*').replace(/\s+/g, ' ').trim();
export function errOk(o) {
  const c = place(o); if (!c) return null;
  if (!okVer(o.v) || !KIND.includes(o.k) || !str(o.m, 200, PLAIN) || !o.m.trim() || !Array.isArray(o.st) || o.st.length > 6 || !o.st.every(l => str(l, 90, /^[\w$.<>[\] :*-]+$/))) return null;
  if (!int(o.up, 0, 99999) || !int(o.x, 1, 1e6) || !int(o.fps, 0, 240) || !Array.isArray(o.sp) || o.sp.length > 10 || !o.sp.every(s => str(s, 20, /^[a-z0-9 -]+$/))) return null;
  return { v: o.v, k: o.k, m: scrub(o.m) || '*', st: o.st, c: { ...c, up: o.up, x: o.x, fps: o.fps, sp: o.sp } };
}
const BAD = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/gu;
export function msgOk(o) {
  const c = place(o); if (!c || !okVer(o.v) || !int(o.kind, 0, 3) || typeof o.tx !== 'string' || o.tx.length > 500) return null;
  const tx = o.tx.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').split('\n').map(l => l.replace(/\t/g, ' ').replace(BAD, '')).join('\n').trim();
  return tx ? { v: o.v, k: o.kind, tx, c } : null;
}

// ---- taking them in
const left = now => 86400 - now % 86400;   // until 00:00 UTC, when the day's room is there again
const FULL = { d: 0, err: 0, msg: 0 };     // once the day is full, this copy of the service says so without asking the database
export const forgetFull = () => { FULL.d = 0; };
async function room(q, what, ip, one, all, now) {
  const d = Math.floor(now / 86400); if (FULL.d !== d) { FULL.d = d; FULL.err = FULL.msg = 0; } if (FULL[what]) return false;
  if (!await take(q, what + ':' + ip, one, 86400, now)) return false;
  if (!await take(q, what, all, left(now), now)) { FULL[what] = 1; return false; }
  return true;
}
export async function errIn(q, o, now, ip, sha) {
  const L = Array.isArray(o.l) && o.l.length >= 1 && o.l.length <= 5 ? o.l.map(errOk) : [null]; if (L.some(e => !e)) return { e: 'err' };
  if (!await room(q, 'err', ip, R.errIp, R.errDay, now)) return { e: 'slow', nx: left(now) };
  const day = Math.floor(now / 86400);
  for (const e of L) {
    const n = s => s.toLowerCase().replace(/\d+/g, '#'), top = e.st[0] || '', bas = mark(e.k + '|' + n(e.m) + '|' + top.replace(/[: ]*[\d:]*$/, '')), sig = e.v + '|' + mark(e.k + '|' + n(e.m) + '|' + top), vn = verNum(e.v);
    const g = await q('SELECT id,cx FROM errs WHERE sig=?', sig).first(), cx = { at: now, ...e.c };
    if (!g && !await take(q, 'errnew', R.errNew, left(now), now)) continue;   // somebody makes up errors: what is known goes on being counted
    const h = (await sha(ip + '|' + e.c.ph + '|' + e.c.sc)).slice(0, 16), one = await q('INSERT INTO errph(d,sig,h) VALUES(?,?,?) ON CONFLICT DO NOTHING RETURNING 1 AS n', day, sig, h).first() ? 1 : 0;
    if (g) {
      let S = []; try { S = JSON.parse(g.cx); } catch (x) { } S = [...S.slice(0, 1), ...S.slice(1).slice(-(R.errCx - 2)), cx];
      await q('UPDATE errs SET c=c+1,la=?,cx=?,pc=CASE WHEN pd=? THEN pc+? ELSE ? END,pm=MAX(pm,CASE WHEN pd=? THEN pc+? ELSE ? END),pd=? WHERE id=?', now, JSON.stringify(S), day, one, one, day, one, one, day, g.id).run();
    } else {
      // done in this version or a newer one: stays hidden. Done only in an older one: it is back
      const f = await q('SELECT MAX(vn) AS v FROM errs WHERE bas=? AND dn=1', bas).first(), was = f && f.v !== null, dn = was && f.v >= vn ? 1 : 0;
      await q('INSERT INTO errs(sig,bas,vn,v,k,m,st,c,fi,la,pd,pc,pm,cx,bk,dn) VALUES(?,?,?,?,?,?,?,1,?,?,?,1,1,?,?,?) ON CONFLICT(sig) DO UPDATE SET c=c+1,la=excluded.la', sig, bas, vn, e.v, e.k, e.m, e.st.join('\n'), now, now, day, JSON.stringify([cx]), was && !dn ? 1 : 0, dn).run();
    }
  }
  return { ok: 1 };
}
export async function msgIn(q, o, now, ip) {
  const m = msgOk(o); if (!m) return { e: 'msg' };
  if (!await room(q, 'msg', ip, R.msgIp, R.msgDay, now)) return { e: 'slow', nx: left(now) };
  await q('INSERT INTO msgs(at,k,tx,v,cx) VALUES(?,?,?,?,?)', now, m.k, m.tx, m.v, JSON.stringify(m.c)).run();
  return { ok: 1 };
}

// ---- the owner. Friend codes with commas between them in OWNER_CODES; the code belongs to the key, so nobody else can take it on
export const isOwner = (env, me) => !!me && typeof env.OWNER_CODES === 'string' && env.OWNER_CODES.toUpperCase().split(',').map(s => s.replace(/[\s-]/g, '')).filter(s => s.length === 6).includes(me.code);
// the newest of each, for the dot. Only ever asked for the owner, but with every /sync of his: so it looks at the last 20 rows and no further
export const ownNew = q => ['errs', 'msgs'].map(t => q(`SELECT MAX(id) AS n FROM (SELECT id,dn FROM ${t} WHERE id>0 ORDER BY id DESC LIMIT 20) WHERE dn=0`));
export async function own(q, o) {
  const J = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  if (o.do === 'errs') {
    const [L, N] = await q.batch([q('SELECT id,v,k,m,c,pm,la,bk,cx FROM errs WHERE dn=0 ORDER BY vn DESC,c DESC,id DESC LIMIT ' + R.ownList), q('SELECT COUNT(*) AS c FROM errs WHERE dn=0')]);
    return { ok: 1, n: N.results[0].c, l: L.results.map(e => { const s = J(e.cx) || [], c = s[s.length - 1] || {}; return { i: e.id, v: e.v, k: e.k, m: e.m, c: e.c, p: e.pm, la: e.la, bk: e.bk, md: c.md || '', w: c.w || '' }; }) };
  }
  if (o.do === 'msgs') {
    const [L, N] = await q.batch([q('SELECT id,at,k,tx,v,cx FROM msgs WHERE dn=0 ORDER BY at DESC,id DESC LIMIT ' + R.ownList), q('SELECT COUNT(*) AS c FROM msgs WHERE dn=0')]);
    return { ok: 1, n: N.results[0].c, l: L.results.map(m => ({ i: m.id, at: m.at, k: m.k, tx: m.tx, v: m.v, cx: J(m.cx) || {} })) };
  }
  if (!int(o.i, 1, Number.MAX_SAFE_INTEGER)) return { e: 'do' };
  if (o.do === 'err') { const e = await q('SELECT * FROM errs WHERE id=?', o.i).first(); return e ? { ok: 1, r: { i: e.id, v: e.v, k: e.k, m: e.m, st: e.st ? e.st.split('\n') : [], c: e.c, p: e.pm, fi: e.fi, la: e.la, bk: e.bk, cx: J(e.cx) || [] } } : { e: 'do' }; }
  if (o.do === 'errdone') { await q('UPDATE errs SET dn=1 WHERE bas=(SELECT bas FROM errs WHERE id=?) AND vn<=(SELECT vn FROM errs WHERE id=?) AND dn=0', o.i, o.i).run(); return { ok: 1 }; }
  if (o.do === 'msgdone') { await q('UPDATE msgs SET dn=1 WHERE id=?', o.i).run(); return { ok: 1 }; }
  return { e: 'do' };
}

// gone after 90 days, done or not
export const oldReports = (q, now) => { const t = now - R.keep * 86400; return [q('DELETE FROM errph WHERE d<?', Math.floor(now / 86400) - 1), q('DELETE FROM errs WHERE la<?', t), q('DELETE FROM msgs WHERE at<?', t)]; };
