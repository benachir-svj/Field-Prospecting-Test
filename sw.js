// Cache cohérent de l'application. Aucun appel de prospection, donnée client ou tuile mis en cache.
const APP_VERSION='3.0.0-RC3';
const CACHE_NAME='isuzu-terrain-v3.0.0-rc3';
const READER=['tesseract.min.js','worker.min.js','tesseract-core-lstm.js','tesseract-core-lstm.wasm','eng.traineddata'];
const SHELL=['./','./index.html','./b2b-discovery.js','./b2b-discovery.css','./leaflet-loader.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const responses=await Promise.all(SHELL.map(async path=>{const r=await fetch(path,{cache:'reload'});if(!r.ok)throw Error('Préchargement '+path);return r;}));
 const c=await caches.open(CACHE_NAME);await Promise.all(SHELL.map((path,i)=>c.put(path,responses[i])));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('isuzu-terrain-')&&k!==CACHE_NAME)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url),scope=new URL(self.registration.scope);
 if(r.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 const relative=u.pathname.slice(scope.pathname.length);
 if(READER.includes(relative)){
   e.respondWith((async()=>{
    const c=await caches.open(CACHE_NAME),cached=await c.match(r);
    if(cached)return cached;
    const res=await fetch(r);
    if(res.ok&&!res.headers.get('Content-Type')?.includes('text/html'))await c.put(r,res.clone()).catch(()=>{});
    return res;
   })());return;
 }
 if(!['','index.html','b2b-discovery.js','b2b-discovery.css','leaflet-loader.js','manifest.webmanifest','icon-192.png','icon-512.png'].includes(relative))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE_NAME);const path=relative?'./'+relative:'./index.html';return await c.match(path)||fetch(r);})());
});
self.addEventListener('message',e=>{
 if(e.data?.type==='GET_VERSION')e.ports[0]?.postMessage({type:'VERSION',cache:CACHE_NAME,app:APP_VERSION});
 if(e.data?.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting());
 if(e.data?.type==='CLEAR_CACHE')e.waitUntil(caches.delete(CACHE_NAME));
});
