/* The pending flag and the merged record are committed in a single IndexedDB
   transaction. A response to an older upload cannot clear an edit made in flight. */
(() => {
  'use strict';
  const M=AsahiSyncModel,B=AsahiCloud;
  const memberKey='asahi-account-v1';
  const prefix=id=>'asahi-v1@'+id+':';
  const database=id=>'asahi-cloud-v1-'+id;
  const request=r=>new Promise((resolve,reject)=>{
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(B.failure('storage'));
  });
  async function connect(id){
    const req=indexedDB.open(database(id),1);
    req.onupgradeneeded=()=>{
      const db=req.result;
      db.createObjectStore('parts',{keyPath:'id'}).createIndex('dirty','dirty');
      db.createObjectStore('meta');
    };
    const db=await request(req);
    db.onversionchange=()=>db.close();
    function transaction(op,write=false){
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(['parts','meta'],write?'readwrite':'readonly');
        let result,problem;
        tx.oncomplete=()=>resolve(result);
        tx.onabort=()=>reject(problem||B.failure('storage'));
        Promise.resolve(op(tx.objectStore('parts'),tx.objectStore('meta')))
        .then(v=>{result=v},e=>{problem=e;try{tx.abort()}catch{}});
      });
    }
    const meta=()=>transaction((p,m)=>request(m.get('active')));
    const setup=(code,rev,docs,dirty)=>transaction(async(p,m)=>{
      p.clear();
      m.put({code,rev,last:Date.now()},'active');
      for(const doc of docs)p.put({id:doc.id,doc,change:1,dirty:dirty.has(doc.id)?1:0});
    },true);
    const all=()=>transaction(async p=>(await request(p.getAll())).map(x=>x.doc));
    const patch=changes=>transaction(async p=>{
      const rows=[];
      for(const d of changes){
        const prev=await request(p.get(d.id)),doc=M.merge(prev?.doc,d);
        if(!prev||!M.equal(doc,prev.doc))p.put({id:d.id,doc,change:(prev?.change||0)+1,dirty:1});
        rows.push(doc);
      }
      return rows;
    },true);
    const pending=()=>transaction(async(p,m)=>{
      const [meta,rows]=await Promise.all([request(m.get('active')),request(p.index('dirty').getAll(1,24))]);
      if(!meta)throw B.failure('missing');
      return {rev:meta.rev,rows};
    });
    const accept=(rev,next,sent,updates)=>transaction(async(p,m)=>{
      const current=await request(m.get('active'));
      if(!current||current.rev!==rev)return null;
      const paint=[];
      for(const ack of sent){
        const row=await request(p.get(ack.id));
        if(row&&row.change===ack.change)p.put({...row,dirty:0});
      }
      for(const incoming of updates){
        const row=await request(p.get(incoming.id));
        const doc=M.merge(row?.doc,incoming);
        const dirty=row?.dirty&&!M.equal(doc,incoming)?1:0;
        p.put({id:doc.id,doc,dirty,change:(row?.change||0)+1});
        if(!row||!M.equal(row.doc,doc))paint.push(doc);
      }
      m.put({...current,rev:next,last:Date.now()},'active');
      return paint;
    },true);
    const get=id=>transaction(async p=>(await request(p.get(id)))?.doc);
    return {meta,setup,all,get,patch,pending,accept,close:()=>db.close()};
  }
  async function pack(rows,ring){
    const changes=[];let bytes=0;
    for(const {doc} of rows){
      const sealed=await ring.seal(doc);
      if(bytes&&bytes+sealed.body.length>1870000)break;
      changes.push(sealed);bytes+=sealed.body.length;
    }
    return changes;
  }
  async function unpack(result,ring,rev){
    if(!Number.isSafeInteger(result.next)||result.next<rev||result.next>result.rev||
       (result.rev>rev&&result.next===rev)||result.items.length>64)throw B.failure('data');
    return Promise.all(result.items.map(row=>ring.open(row)));
  }
  async function pull(api,ring){
    const docs=new Map();let rev=0;
    for(let i=0;i<2048;i++){
      const res=await api.send(rev);
      for(const doc of await unpack(res,ring,rev))docs.set(doc.id,doc);
      rev=res.next;
      if(rev===res.rev){
        const start=M.field(docs.get('plan'),'start');
        if(!M.date(start))throw B.failure('data');
        return {rev,docs,start};
      }
    }
    throw B.failure('large');
  }
  async function exchange(store,ring,api,apply,alive) {
    // The revision is a compare-and-swap precondition for the entire upload.
    // On contention, the server returns remote changes instead of writing over them.
    let changed=false,draining=false;
    for(let step=0;step<50&&alive();step++){
      const {rev,rows}=await store.pending();
      if(step&&!rows.length&&!draining)return {changed,done:true};
      const changes=draining?[]:await pack(rows,ring);
      if(!alive())break;
      const reply=await api.send(rev,changes);
      if(!alive())break;
      const incoming=await unpack(reply,ring,rev);
      const sent=reply.ok?rows.slice(0,changes.length):[];
      if(reply.ok&&(reply.rev!==rev+sent.length||!sent.length||incoming.length))throw B.failure('data');
      if(!alive())break;
      const updates=await store.accept(rev,reply.next,sent,incoming);
      if(!updates){draining=true;continue;}
      draining=reply.rev!==reply.next;
      if(updates.length&&alive()){
        await apply(updates);changed=true;
      }
      if(!changes.length&&!draining&&!rows.length)return {changed,done:true};
    }
    return {changed,done:false};
  }
  globalThis.AsahiSyncStore={connect,memberKey,prefix,database,pack,pull,exchange};
})();
