// Numbers and checks. No platform code here.
export const RULES = {
  friends: 100, sent: 30, received: 50, blocks: 200, devices: 5,
  inviteLife: 600, inviteWait: 45, inviteWaitNo: 300, pushAfter: 40, pushMax: 30,
  days: 7,            // earlier days that can be looked at
  heldFrom: 1200,     // a run longer than this is held back until somebody has looked at it (best bot with a tenth of the damage: 623 s)
  heldHard: 480,      // the same since the harder daily (best bot about 230 s)
  body: 3000,         // bytes in a request
  nameReports: 3, unused: 365,
  // error reports and messages: sizes in bytes; a day from one address and from everybody (requests, with up to 5 errors each); new kinds of errors a day; samples kept; days kept; rows the owner sees at once
  errBody: 9000, msgBody: 4000, errIp: 15, errDay: 1000, errNew: 300, errCx: 5, msgIp: 8, msgDay: 200, keep: 90, ownList: 100,
  // games strangers can join: seconds between two signs of life of an open game and of one nobody can join now, entries at most, in one answer, seconds an answer is kept; new entries a day from one address (a mobile network hides many phones behind one)
  gameBeat: 45, gameBeatFull: 90, gameMax: 400, gameList: 40, gameKeep: 2, gameIp: 400,
  // the relay: seconds a password lives, a day from one address and from everybody, seconds a phone waits before it asks again while there is none
  turnLife: 4 * 3600, turnIp: 60, turnDay: 8000, turnNo: 6 * 3600,
};

// ---- days. The game sends its own day (local date). A day is whole days since 1970, as fdDn in the game
const DAY = /^(20\d\d)-(\d\d)-(\d\d)$/;
export function dayNum(d) {
  const m = typeof d === 'string' && DAY.exec(d); if (!m) return null;
  const n = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5;
  return new Date(n * 864e5).toISOString().slice(0, 10) === d ? n : null;   // no 31 February
}
// now in seconds. The clocks of the world run from UTC-12 to UTC+14
export const dayFirst = now => Math.floor((now - 12 * 3600) / 86400), dayLast = now => Math.floor((now + 14 * 3600) / 86400);
export const dayScorable = (n, now) => n !== null && n >= dayFirst(now) - 1 && n <= dayLast(now);     // one day of grace for phones that were offline
export const dayVisible = (n, now) => n !== null && n >= dayFirst(now) - RULES.days && n <= dayLast(now);
export const WK = 1000000, weekOf = n => WK + Math.floor((n + 3) / 7), weekDays = w => Array.from({ length: 7 }, (_, i) => (w - WK) * 7 - 3 + i);   // Monday to Sunday

// ---- scores of Four Doors
// How many monsters the daily can have let in at most by 0:00, 0:30, 1:00 ... 25:00: the highest of 1,100 days of the game's own plan (fdPlan), "Crowd" days included.
const SPAWN = [0,29,59,91,122,152,189,215,243,273,318,359,401,437,479,515,563,610,658,703,756,822,870,936,994,1073,1133,1210,1289,1359,1432,1545,1620,1709,1804,1903,2038,2124,2217,2327,2442,2548,2679,2800,2929,3011,3129,3246,3356,3490,3625];
// From 27 December 2026 the daily is harder and shorter (game 1.0.79, FDHV in the game): its own limits, and a score of these days has v: 2. An older game plays the easy one, so it is not on the board
const HARD = '2026-12-27', SPAWN2 = [0,33,61,91,134,170,226,279,345,411,524,619,722,837,950,1076,1192,1322,1418,1548,1663,1760,1860,2015,2138,2219,2366,2433,2620,2723,2826,2916,3023,3136,3262,3393,3520,3659,3733,3860,3989,4164,4236,4344,4465,4600,4728,4837,4968,5065,5199];
export function maxKills(t, hard) { const SP = hard ? SPAWN2 : SPAWN, z = SP.length - 1, i = Math.min(z, Math.floor(t / 30)), j = Math.min(z, i + 1), part = Math.min(1, t / 30 - i); return Math.ceil((SP[i] + (SP[j] - SP[i]) * part) * 1.15 + 8); }
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
// null = not a possible run
export function scoreOk(o) {
  if (!int(o.k, 0, 99999) || !int(o.t, 0, 36000)) return null;
  if (typeof o.sq !== 'string' || !/^[123]{0,80}$/.test(o.sq) || typeof o.tw !== 'string' || !/^[a-z]{2,10}$/.test(o.tw)) return null;
  if (typeof o.by !== 'string' || !/^[A-Za-z ]{0,20}$/.test(o.by)) return null;
  const q = Math.min(80, Math.floor(o.t / 30)); if (o.sq.length > q || o.sq.length < q - 1) return null;   // the game writes one digit every 30 s
  const hard = typeof o.d === 'string' && o.d >= HARD; if (hard && o.v !== 2) return null;
  if (o.k > maxKills(o.t, hard)) return null;
  if (typeof o.d === 'string' && /-(12-31|01-01)$/.test(o.d) !== (o.tw === 'count')) return null;   // 31 December and 1 January have their own daily (Countdown, game 1.0.72). An older game plays another one that day: not comparable, so not on the board
  return { k: o.k, t: o.t, s: o.k * 1000000 + o.t, held: o.t > (hard ? RULES.heldHard : RULES.heldFrom) };
}

// ---- texts
export const okKey = k => /^[A-Za-z0-9_-]{32,64}$/.test(k) && new Set(k).size >= 10;
export const okRoom = r => typeof r === 'string' && /^[a-z0-9]{1,10}$/.test(r);
export const okMode = m => typeof m === 'string' && /^[a-z0-9]{2,8}$/.test(m);
export const okCard = c => typeof c === 'string' && /^[0-9a-z.]{0,90}$/.test(c);   // the game's `cp`: letters, digits and dots, 90 at most (cdParse checks the rest on the phone)
export const okId = i => int(i, 1, Number.MAX_SAFE_INTEGER);
export const okFid = t => typeof t === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(t);   // Firebase installation id (22 characters today). The old registration tokens are being retired
const MODES = { zom: 'Zombies', delve: 'Delve', sq: 'Squad Showdown', ffa: 'Free for all', br: 'Battle royale', sg: 'Survival games' };
export const modeName = m => Object.hasOwn(MODES, m) ? MODES[m] : 'Blind Corner';
// friend codes: 6 of 29 clear characters. No 0 O 1 I, and no vowels, so that no words come out
export const ABC = 'BCDFGHJKLMNPQRSTVWXYZ23456789';
export const codeIn = c => { const v = typeof c === 'string' ? c.slice(0, 40).toUpperCase().replace(/[\s-]/g, '') : ''; return v.length === 6 && [...v].every(x => ABC.includes(x)) ? v : ''; };

// ---- where the game runs. A browser rule only: it stops other web pages, not somebody with his own program
const ORIGINS = new Set([
  'https://sheetghostdev.github.io',
  'https://appassets.androidplatform.net',     // Android app
  'blindcorner://localhost',                   // iPhone app
  'https://html-classic.itch.zone', 'https://html.itch.zone',
]);
export function originOk(o, extra) {
  return ORIGINS.has(o) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(o) || (typeof extra === 'string' && extra.split(',').map(s => s.trim()).filter(Boolean).includes(o));
}
// a short mark for "has this changed"
export function mark(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}
