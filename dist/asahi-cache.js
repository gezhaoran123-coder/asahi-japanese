'use strict';
// Only the two public, static page documents are eligible for short-term reuse.
const scopePath=new URL(self.registration.scope).pathname;
const CACHE='asahi-documents-5:'+scopePath;
const validPath = path => [scopePath,scopePath+'index.html',scopePath+'kana.html'].includes(path);
const canonical = path => path === scopePath+'kana.html' ? path : scopePath;
const fresh = entry => entry && Date.now()-Date.parse(entry.headers.get('date'))<24*3600000;
const canStore = res => res.status===200 && new URL(res.url).origin===location.origin && (res.headers.get('content-type')||'').startsWith('text/html');
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
 if(event.data?.type!=='warm'||!validPath(event.data.path))return;
 const key=canonical(event.data.path);
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  if(fresh(await cache.match(key)))return;
  const res=await fetch(event.data.path,{cache:'force-cache',credentials:'omit'});
  if(canStore(res))await cache.put(key,res);
 })().catch(()=>{}));
});
self.addEventListener('fetch',event=>{
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==location.origin||url.search||!validPath(url.pathname))return;
 const key=canonical(url.pathname);
 const saved=caches.open(CACHE).then(c=>c.match(key)).catch(()=>null);
 const network=fetch(req);
 const update=network.then(async res=>{
  if(canStore(res)){
   const copy=res.clone();
   const cache=await caches.open(CACHE);
   await cache.put(key,copy);
  }else if([401,403,404,410].includes(res.status)){
   const cache=await caches.open(CACHE);
   await cache.delete(key);
  }
 }).catch(()=>{});
 event.waitUntil(update);
 event.respondWith(saved.then(old=>{
   if(!fresh(old))return network;
   const complete=network.then(async res=>{
    if(!res.ok)return res;
    try{await res.clone().arrayBuffer();return res;}catch{return old;}
   },()=>old);
   return Promise.race([complete,new Promise(resolve=>setTimeout(()=>resolve(old),1600))]);
 }));
});
