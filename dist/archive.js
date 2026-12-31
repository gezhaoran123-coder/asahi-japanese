/* Keep active work synchronous. Large drawings from past days go into IndexedDB,
   leaving localStorage space for the next test. An unavailable archive is optional. */
(() => {
  'use strict';
  let id='';
  try{
    const candidate=localStorage.getItem('asahi-account-v1');
    if(/^[A-Za-z0-9_-]{20}$/.test(candidate||''))id=candidate;
  }catch{}
  const root=id?'asahi-v1@'+id+':':'asahi-v1:';
  let zone='';
  if(id)try{zone=JSON.parse(localStorage.getItem(root+'zone')||'""');}catch{}
  globalThis.AsahiAccount={id,root,zone};
  const prefix=root+'d';
  let dbPromise;
  function database() {
    if (!dbPromise) dbPromise = new Promise((resolve,reject)=>{
      const request = indexedDB.open('asahi-writing-v1'+(id?'-'+id:''),1);
      request.onupgradeneeded = ()=>request.result.createObjectStore('days');
      request.onerror = ()=>reject(request.error);
      request.onblocked = ()=>reject(new Error('Archive unavailable'));
      request.onsuccess = ()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();dbPromise=null;};
        resolve(db);
      };
    });
    return dbPromise;
  }
  async function operation(day,raw) {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const writing=raw!==undefined;
      const tx=db.transaction('days',writing?'readwrite':'readonly');
      const bag=tx.objectStore('days');
      const req=writing?bag.put(raw,day):bag.get(day);
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function read(day) {
    if(id&&globalThis.AsahiLink){
      const cached=await AsahiLink.historical(day);
      if(cached)return cached;
    }
    const text=await operation(day);
    return text?JSON.parse(text):null;
  }
  async function archive(day) {
    const key=prefix+day;
    const raw=localStorage.getItem(key);
    if (!raw) return;
    await operation(day,raw);
    // Keep a local copy on any error or if the record changed while writing.
    if (await operation(day)===raw && localStorage.getItem(key)===raw)
      localStorage.removeItem(key);
  }
  let working=null;
  async function compact(today,force=false) {
    if (working) return working;
    working=(async()=>{
      try{
        if(!globalThis.indexedDB) return false;
        const dates=Object.keys(localStorage).filter(k=>k.startsWith(prefix))
          .map(k=>k.slice(prefix.length)).filter(k=>k<today && /^\d{4}-\d\d-\d\d$/.test(k));
        for (const day of dates) {
          const size=localStorage.getItem(prefix+day)?.length || 0;
          if(force || size>4096) await archive(day);
        }
        return true;
      } catch { return false; }
    })();
    try { return await working; } finally { working=null; }
  }
  globalThis.AsahiArchive={compact,read,archive};
})();
