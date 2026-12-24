// Blind Corner on GitHub Pages: opens and plays alone without a signal, after the first visit. Goes beside index.html in docs/ (never into the apps, itch.io or Claude: the game only registers it on *.github.io).
// The rule is "network first": while there is any connection the page always comes fresh from the server (asked with no-cache, so a new release is there on the very next open), and the copy kept here is replaced by
// it. The copy is used only when the server cannot be reached, or has not answered for 12 seconds. There is no version number to forget here and nothing that can keep an old game alive.
// To switch it off for everybody: put this file up with only the two lines marked OFF (tested: from the next open on nothing old is served).
//   OFF: self.addEventListener('install',()=>self.skipWaiting());
//   OFF: self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('blind-corner')).map(n=>caches.delete(n)))).then(()=>self.registration.unregister())));
const CN='blind-corner-page',HOME=self.registration.scope,WAIT=12000;
const isHome=u=>{const p=new URL(HOME).pathname;return u.pathname===p||u.pathname===p+'index.html'};
const keep=(key,r)=>caches.open(CN).then(c=>c.put(key,r)).catch(()=>{});
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(fetch(HOME,{cache:'no-cache'}).then(r=>r.ok?keep(HOME,r):0).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('blind-corner')&&n!==CN).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==self.location.origin||!q.url.startsWith(HOME)||q.headers.has('range'))return;
 const home=q.mode==='navigate'&&isHome(u);if(q.mode==='navigate'&&!home)return;// other pages (privacy) are none of our business
 const key=home?HOME:u.origin+u.pathname;
 const ac=new AbortController(),src=home?u.href.split('#')[0]:q.url,opt={cache:'no-cache',credentials:'same-origin',signal:ac.signal},net=fetch(src,opt),put=r=>r.ok&&r.type==='basic'&&!r.redirected?keep(key,r.clone()):0;let late=0;
 // given up on after WAIT: the request is dropped (left hanging it would block the next open too) and asked once more in the background, so a very slow line still brings the new page for next time
 e.waitUntil(net.then(put).catch(()=>late?fetch(src,{cache:'no-store',credentials:'same-origin'}).then(put):0).catch(()=>{}));
 const mine=()=>caches.open(CN).then(c=>c.match(key)).catch(()=>undefined);
 e.respondWith(new Promise((ok,no)=>{let done=0;const end=r=>{if(!done){done=1;clearTimeout(t);ok(r)}};
  const t=setTimeout(()=>mine().then(r=>{if(!r||done)return;end(r);late=1;ac.abort()}),WAIT);
  net.then(async r=>{if(r.redirected&&home){end(Response.redirect(r.url));return}if(r.status>=500){const c=await mine();end(c||r);return}end(r)},async x=>{const c=await mine();if(c)end(c);else if(!done){done=1;clearTimeout(t);no(x)}})}))});
