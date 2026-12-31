/* Device key and encrypted, revision-checked storage. No key is part of the build.
   The server receives an independent access secret, opaque names and sealed data. */
(() => {
  'use strict';
  const M=AsahiSyncModel;
  const alph='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const utf=new TextEncoder(), plain=new TextDecoder('utf-8',{fatal:true});
  const enc=s=>utf.encode(s);
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const digest=async d=>new Uint8Array(await crypto.subtle.digest('SHA-256',d));
  const b64=bytes=>{
    let s='';
    for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  };
  const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  function failure(kind){return Object.assign(new Error(kind),{kind});}
  const cleanCode=v=>String(v||'').normalize('NFKC').toUpperCase().replace(/[\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
  const display=v=>(cleanCode(v).match(/.{1,4}/g)||[]).join('-');
  const check=async v=>Array.from((await digest(enc('asahi-check-1/'+v))).slice(0,2),n=>alph[n&31]).join('');
  async function createCode(){
    const base=Array.from(random(26),n=>alph[n&31]).join('');
    return base+await check(base);
  }
  const hkdfSalt=enc('asahi.japanese.sync/v1');
  async function keyring(input){
    const code=cleanCode(input);
    if(code.length!==28||[...code].some(c=>!alph.includes(c))||await check(code.slice(0,26))!==code.slice(26))throw failure('code');
    const master=await crypto.subtle.importKey('raw',enc(code),'HKDF',false,['deriveKey','deriveBits']);
    const params=name=>({name:'HKDF',hash:'SHA-256',salt:hkdfSalt,info:enc(name)});
    const bits=async name=>b64(new Uint8Array(await crypto.subtle.deriveBits(params(name),master,256)));
    const key=await crypto.subtle.deriveKey(params('records'),master,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const auth=await bits('service'), channel=await bits('updates'), id=(await bits('local')).slice(0,20);
    async function transform(bytes,zip) {
      const Stream=zip?CompressionStream:DecompressionStream;
      const stream=new Blob([bytes]).stream().pipeThrough(new Stream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    async function seal(doc){
      if(!M.validDoc(doc))throw failure('data');
      const slot=await bits('item/'+doc.id), iv=random(12);
      const raw=enc(JSON.stringify(doc));
      let content=raw, compressed=0;
      if(raw.length>1024&&typeof CompressionStream==='function'&&typeof DecompressionStream==='function'){
        const gzip=await transform(raw,true);
        if(gzip.length<raw.length){content=gzip;compressed=1;}
      }
      const algorithm={name:'AES-GCM',iv,additionalData:enc('asahi/v1/'+compressed+'/'+slot)};
      const cipher=new Uint8Array(await crypto.subtle.encrypt(algorithm,key,content));
      const body=new Uint8Array(13+cipher.length);
      body[0]=compressed;body.set(iv,1);body.set(cipher,13);
      if(body.length>1250000)throw failure('large');
      return {slot,body:b64(body)};
    }
    async function open(row) {
      try{
        const {slot,body}=row;
        if(!/^[\w-]{43}$/.test(slot)||typeof body!=='string'||body.length>1700000)throw Error();
        const bytes=decode(body),compressed=bytes[0];
        if(compressed>1||bytes.length<30)throw Error();
        const algorithm={name:'AES-GCM',iv:bytes.subarray(1,13),additionalData:enc('asahi/v1/'+compressed+'/'+slot)};
        let data=new Uint8Array(await crypto.subtle.decrypt(algorithm,key,bytes.subarray(13)));
        if(compressed){
          if(typeof DecompressionStream==='undefined')throw failure('browser');
          data=await transform(data,false);
        }
        const doc=JSON.parse(plain.decode(data));
        if(!M.validDoc(doc)||slot!==await bits('item/'+doc.id))throw Error();
        return doc;
      }catch(e){if(e.kind==='browser')throw e;throw failure('data');}
    }
    return {auth,channel,id,seal,open};
  }
  // Only the API key marked publishable by the provider is included in the site.
  function service(conf,keys){
    const {origin,publicKey}=conf||{};
    if(!origin||!publicKey)throw failure('setup');
    const url=origin+'/rest/v1/rpc/asahi_exchange';
    let socket=null,sub=null,joined=false;
    // A notification is never a data source. Only signal a successful commit,
    // then other devices read their own verified changes over HTTPS.
    async function announce(){
      const target=sub;
      if(!target)return;
      try{
        if(joined&&await target.send({type:'broadcast',event:'change',payload:{changed:true}},{timeout:2800})==='ok')return;
        if(target===sub)await target.httpSend('change',{changed:true},{timeout:4000});
      }catch{/* The periodic revision check remains available. */}
    }
    async function send(since,changes=[],init=false) {
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),24000);
      try{
        const res=await fetch(url,{method:'POST',cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',
          signal:controller.signal,headers:{'Content-Type':'application/json',apikey:publicKey},
          body:JSON.stringify({p_access:keys.auth,p_since:since,p_changes:changes,p_create:init,p_topic:keys.channel})});
        if(!res.ok)throw failure(res.status===429?'busy':res.status===413?'large':'network');
        const data=await res.json();
        if(data?.error)throw failure(String(data.error));
        if(!Number.isSafeInteger(data?.rev)||data.rev<0||!Array.isArray(data.items))throw failure('data');
        if(data.ok&&changes.length)void announce();
        return data;
      }catch(e){throw e?.kind?e:failure('network');}
      finally{clearTimeout(timeout);}
    }
    function close(){
      if(!socket)return;
      const client=socket;
      socket=null;sub=null;joined=false;
      try{client.disconnect();}catch{}
    }
    async function watch(onChange,onStatus){
      close();
      const {RealtimeClient}=await library();
      const client=socket=new RealtimeClient(origin.replace(/^http/,'ws')+'/realtime/v1',{params:{apikey:publicKey},vsn:'1.0.0',heartbeatIntervalMs:25000});
      sub=client.channel('asahi:'+keys.channel,{config:{broadcast:{self:false,ack:true}}});
      // Notifications are hints only. All data is read separately and authenticated.
      sub.on('broadcast',{event:'change'},()=>{if(client===socket)onChange();});
      sub.subscribe(status=>{if(client===socket){joined=status==='SUBSCRIBED';onStatus(joined);}});
    }
    return {send,watch,close};
  }
  let loading=null;
  function library(){
    if(globalThis.AsahiCloudLib)return Promise.resolve(globalThis.AsahiCloudLib);
    if(!loading)loading=new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.src='assets/cloud-lib-v1.js';
      el.onload=()=>{if(globalThis.AsahiCloudLib)resolve(AsahiCloudLib);else reject(failure('network'))};
      el.onerror=()=>reject(failure('network'));document.head.append(el);
    }).catch(e=>{loading=null;throw e;});
    return loading;
  }
  globalThis.AsahiCloud={failure,createCode,cleanCode,display,keyring,service,library,nonce:()=>b64(random(9))};
})();
