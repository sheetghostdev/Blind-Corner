// q(sql, ...values) = a prepared statement. There is no other way to the database in this code
export function sql(db) { const q = (s, ...v) => db.prepare(s).bind(...v); q.batch = L => db.batch(L); return q; }
// slow limits, exact, in D1: n times in w seconds. At the limit nothing is written any more
export async function take(q, k, n, w, now) {
  return !!await q(`INSERT INTO rl(k,e,n) VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN rl.e<=? THEN 1 ELSE rl.n+1 END,e=CASE WHEN rl.e<=? THEN excluded.e ELSE rl.e END
    WHERE rl.e<=? OR rl.n<? RETURNING n`, k, now + w, now, now, now, n).first();
}
