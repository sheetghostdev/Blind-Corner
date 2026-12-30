// node:sqlite in the shape of a D1 database, as strict as D1 where it matters here. Also looks at every statement's plan and counts rows, by estimate:
// each row that comes back counts once for every table and once more for every index that does not hold all it needs. The true number is `rows_read` in Cloudflare's dashboard.
import { DatabaseSync } from 'node:sqlite'; import fs from 'node:fs';
export function d1() {
  const db = new DatabaseSync(':memory:'), plans = new Map(), log = { read: 0, written: 0, scans: new Set(), trips: 0, fail: null };
  for (const f of fs.readdirSync(new URL('../migrations/', import.meta.url)).sort()) db.exec(fs.readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));
  const IX = { players: 3, rel: 1, scores: 2, snap: 1, invites: 2, tokens: 2, reports: 1, rl: 1, meta: 1, errs: 4, errph: 1, msgs: 2, games: 1, net: 1 };
  class S {
    constructor(q, v) { this.q = q; this.v = v || []; }
    bind(...v) { if (v.length > 100) throw new Error('D1: too many parameters'); for (const x of v) if (x === undefined || (typeof x === 'number' && !Number.isFinite(x)) || !['string', 'number'].includes(typeof x) && x !== null) throw new Error('D1_TYPE_ERROR ' + typeof x); return new S(this.q, v); }
    go() {
      if (log.fail) throw new Error(log.fail);
      if ((this.q.match(/\?/g) || []).length !== this.v.length) throw new Error('wrong number of parameters: ' + this.q);
      const w = /^\s*(INSERT|UPDATE|DELETE)/i.test(this.q);
      if (!plans.has(this.q)) { const P = db.prepare('EXPLAIN QUERY PLAN ' + this.q).all(...this.v).map(r => r.detail); plans.set(this.q, P); for (const l of P) if (/^SCAN (?!CONSTANT|\(|\d)/.test(l)) log.scans.add(this.q); }
      const rows = db.prepare(this.q).all(...this.v).map(r => ({ ...r })), P = plans.get(this.q), ch = w ? db.prepare('SELECT changes() c').get().c : 0;
      const per = P.filter(l => /^(SEARCH|SCAN)/.test(l)).reduce((n, l) => n + (/USING INDEX/.test(l) ? 2 : 1), 0), seen = /^\s*SELECT.*COUNT\(\*\) AS c/.test(this.q) ? rows.reduce((n, r) => n + r.c, 0) : /FROM rel WHERE a=\? AND [fx]/.test(this.q) ? db.prepare('SELECT COUNT(*) c FROM rel WHERE a=?').get(this.v[0]).c : Math.max(rows.length, ch), read = Math.max(1, seen) * per;
      const tb = (/(?:INTO|UPDATE|FROM)\s+(\w+)/i.exec(this.q) || [])[1], ins = /^\s*(INSERT|DELETE)/i.test(this.q), wr = w ? ch * (ins || tb === 'scores' ? IX[tb] || 1 : 1) : 0;
      log.read += read; log.written += wr;
      return { success: true, results: rows, meta: { changes: ch, rows_read: read, rows_written: wr } };
    }
    async all() { log.trips++; return this.go(); } async run() { log.trips++; return this.go(); } async first() { log.trips++; return this.go().results[0] ?? null; }
  }
  return {
    log, plans, raw: db, prepare: q => new S(q),
    async batch(L) { if (!L.length) throw new Error('D1: empty batch'); log.trips++; db.exec('BEGIN'); try { const r = L.map(s => s.go()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    count() { const o = { read: log.read, written: log.written, trips: log.trips }; log.read = log.written = log.trips = 0; return o; },
  };
}
