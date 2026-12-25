// Cloudflare's side: everything else is in app.js, which knows nothing about Cloudflare except the shape of D1.
import { handle, tidyUp } from './app.js';
const deps = { now: () => Math.floor(Date.now() / 1000), fetch: (u, o) => fetch(u, o), later: null };
export default {
  fetch: (req, env, ctx) => handle(req, env, { ...deps, later: p => ctx.waitUntil(p) }),
  scheduled: (c, env, ctx) => tidyUp(env, deps),
};
