// Notifications through Firebase Cloud Messaging (HTTP v1), for Android and iPhone alike.
// Without the secret FCM_SERVICE_ACCOUNT (the service account's JSON) nothing here runs and the rest of the service is not affected.
const b64 = b => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const AUD = 'https://oauth2.googleapis.com/token', SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
let tok = { v: '', e: 0, id: '' };   // access token, kept in memory only
export function account(env) {
  try { const a = JSON.parse(env.FCM_SERVICE_ACCOUNT || ''); return typeof a.private_key === 'string' && typeof a.client_email === 'string' && /^[a-z0-9:.-]{4,60}$/.test(a.project_id) ? a : null; } catch (e) { return null; }
}
export async function jwt(a, now) {
  const der = Uint8Array.from(atob(a.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ iss: a.client_email, scope: SCOPE, aud: AUD, iat: now, exp: now + 3600 }));
  return t + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(t)));
}
async function access(a, d) {
  const now = d.now(); if (tok.id === a.client_email && tok.e > now + 60) return tok.v;
  const r = await d.fetch(AUD, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + await jwt(a, now) });
  const j = r.ok ? await r.json() : null; if (!j || typeof j.access_token !== 'string') throw new Error('no access token');
  tok = { v: j.access_token, e: now + Math.min(3600, j.expires_in | 0), id: a.client_email }; return tok.v;
}
export const forget = () => { tok = { v: '', e: 0, id: '' }; };
export function message(to, m, now) {
  const tag = 'inv' + m.i;
  return { message: { fid: to, notification: { title: 'Blind Corner', body: m.text }, data: { k: 'inv', r: m.room, m: m.mode, e: String(m.e) },
    android: { priority: 'HIGH', ttl: Math.max(1, m.e - now) + 's', notification: { channel_id: 'invites', tag } },
    apns: { headers: { 'apns-priority': '10', 'apns-expiration': String(m.e), 'apns-collapse-id': tag }, payload: { aps: { sound: 'default' } } } } };
}
// true = this phone's id is dead for good: the app was removed, or the id never belonged to this project
export async function dead(r) {
  if (r.ok) return false; let e = null; try { e = (await r.json()).error; } catch (x) { return false; }
  const D = e && Array.isArray(e.details) ? e.details : [];
  if (D.some(x => x && (x.errorCode === 'UNREGISTERED' || x.errorCode === 'SENDER_ID_MISMATCH'))) return true;
  return r.status === 400 && D.some(x => x && Array.isArray(x.fieldViolations) && x.fieldViolations.some(v => v && (v.field === 'message.fid' || v.field === 'message.token')));
}
// list: [{tok, i, text, room, mode, e}]. tok = Firebase installation id. Gives back the dead ones
export async function push(env, d, list) {
  const a = account(env); if (!a || !list.length) return [];
  const at = await access(a, d), out = [];
  await Promise.all(list.map(async m => {
    try {
      const r = await d.fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, { method: 'POST', redirect: 'manual', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify(message(m.tok, m, d.now())) });
      if (r.status === 401) forget(); if (await dead(r)) out.push(m.tok);
    } catch (e) {}
  }));
  return out;
}
