// Games strangers can join: a tiny list, so that a phone does not have to try addresses one by one. No key, no names, nothing about a person: an entry is a game's public address at the
// PeerJS broker (mode and number), how many people are in it, how many places are free. The game plays the same when none of this answers (it then tries the numbers 1 to 12 itself).
// Also here: the relay for phones that cannot reach each other directly (Cloudflare Realtime TURN), handed out for a few hours, only when its key is set.
import { RULES as R, okKey } from './rules.js';
import { take } from './db.js';
import { pace } from './friends.js';

const MODES = ['ffa', 'sq', 'br', 'sg', 'zom', 'delve', 'rd'];
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const okGame = i => typeof i === 'string' && i.length <= 14 && /^[a-z]{2,5}-[a-z0-9]{1,8}$/.test(i) && MODES.includes(i.split('-')[0]);

// the host's phone: "my game is open, so many are in it" (do: 'on', again every nx seconds and when the number changes) or "it is over" (do: 'off'). k = a secret of that game, so that nobody else can change the entry
export async function gameIn(q, o, now, ip, env) {
  if (!okGame(o.id) || typeof o.k !== 'string' || !okKey(o.k)) return { e: 'game' };
  if (o.do === 'off') { await q('DELETE FROM games WHERE id=? AND k=?', o.id, o.k).run(); return { ok: 1 }; }
  if (o.do !== 'on' || !int(o.v, 1, 999) || !int(o.n, 1, 16) || !int(o.f, 0, 15)) return { e: 'game' };
  const nx = Math.round((o.f ? R.gameBeat : R.gameBeatFull) * pace(env)), e = now + Math.round(nx * 2.5);
  const r = await q('UPDATE games SET n=?,f=?,v=?,e=? WHERE id=? AND k=? RETURNING n', o.n, o.f, o.v, e, o.id, o.k).first();
  if (r) return { ok: 1, nx };
  if (!await take(q, 'game:' + ip, R.gameIp, 86400, now)) return { e: 'slow', nx: 600 };
  // the number belongs to whoever holds it at the broker: an entry that has run out makes room, a live one of another phone does not
  const w = await q(`INSERT INTO games(id,k,n,f,v,at,e) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM games)<?
    ON CONFLICT(id) DO UPDATE SET k=excluded.k,n=excluded.n,f=excluded.f,v=excluded.v,at=excluded.at,e=excluded.e WHERE games.e<=? RETURNING n`, o.id, o.k, o.n, o.f, o.v, now, e, R.gameMax, now).first();
  return w ? { ok: 1, nx } : { e: 'taken', nx: 20 };
}

// what is open: l = [address, people, free places, minutes old], c = people in each mode now, full games too. Kept for a moment in this copy of the service, so a rush costs one look at the table
let KEEP = { t: -99, v: 0, a: null };
export const forgetGames = () => { KEEP = { t: -99, v: 0, a: null }; };
export async function gamesOut(q, u, now) {
  const v = +u.get('v'); if (!int(v, 1, 999)) return { e: 'game' };
  await netIn(q, u, now);
  if (KEEP.a && KEEP.v === v && now - KEEP.t < R.gameKeep && now >= KEEP.t) return KEEP.a;
  const L = (await q('SELECT id,n,f,v,at FROM games WHERE e>? LIMIT ' + R.gameMax, now).all()).results, c = {}, l = [];
  for (const g of L) { if (g.v !== v) continue; const m = g.id.split('-')[0]; c[m] = (c[m] || 0) + g.n; if (g.f > 0) l.push([g.id, g.n, g.f, Math.floor((now - g.at) / 60)]); }
  l.sort((a, b) => b[1] - a[1]);
  const a = { ok: 1, l: l.slice(0, R.gameList), c }; KEEP = { t: now, v, a }; return a;
}
// how the calls from phone to phone went since the last question: numbers only, added up by day (README: "Do the phones reach each other?")
const NET = { ok: 'direct', rl: 'relay', no: 'failed', al: 'alone' };
async function netIn(q, u, now) {
  const L = []; for (const k in NET) { const n = +u.get(k); if (int(n, 1, 30)) L.push(q('INSERT INTO net(d,k,n) VALUES(?,?,?) ON CONFLICT(d,k) DO UPDATE SET n=n+excluded.n', Math.floor(now / 86400), NET[k], n)); }
  if (L.length) await q.batch(L);
}

// the relay. TURN_KEY_ID and TURN_KEY_API_TOKEN are secrets of the Worker; without them the answer is empty and the game goes on as before
export const hasTurn = env => typeof env.TURN_KEY_ID === 'string' && /^[A-Za-z0-9]{8,64}$/.test(env.TURN_KEY_ID.trim()) && typeof env.TURN_KEY_API_TOKEN === 'string' && env.TURN_KEY_API_TOKEN.trim().length > 15;
export async function turnOut(q, env, d, now, ip) {
  if (!hasTurn(env)) return { ok: 1, l: [], s: R.turnNo };
  // so many a day from one address and from everybody: whoever takes them for something else cannot run up a bill
  if (!await take(q, 'turn:' + ip, R.turnIp, 86400, now) || !await take(q, 'turn', R.turnDay, 86400 - now % 86400, now)) return { ok: 1, l: [], s: 3600 };
  let r = null; try { r = await d.fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID.trim()}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN.trim(), 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: R.turnLife }) }); r = r.ok ? await r.json() : null; } catch (e) { r = null; }
  const okU = x => typeof x === 'string' && x.length < 120 && /^(stun|turns?):[a-z0-9.-]+:\d{2,5}(\?transport=(udp|tcp))?$/.test(x), l = [];
  for (const s of r && Array.isArray(r.iceServers) ? r.iceServers.slice(0, 4) : []) { const urls = [].concat(s && s.urls || []).filter(okU).slice(0, 8); if (!urls.length) continue; l.push(typeof s.username === 'string' && typeof s.credential === 'string' ? { urls, username: s.username.slice(0, 300), credential: s.credential.slice(0, 300) } : { urls }); }
  return l.some(s => s.username) ? { ok: 1, l, s: R.turnLife - 3600 } : { ok: 1, l: [], s: 600 };   // s = how long the phone may keep the answer; an hour is left for the match that is running
}
export const oldGames = (q, now) => [q('DELETE FROM games WHERE e<?', now - 60), q('DELETE FROM net WHERE d<?', Math.floor(now / 86400) - 60)];
