(() => {
  'use strict';
  const M=AsahiSyncModel,S=AsahiSyncStore,B=AsahiCloud;
  const {id,root}=AsahiAccount,{state,actions,modal,esc,popup,notify}=A;
  const localClock=M.clock(B.nonce()), journal=root+'pending:';
  const sharedKeys=['saved','listening','write-v1'];
  const modes={
    guest:['云同步','仅保存在本机'],start:['连接中','正在加载学习记录'],saving:['同步中','正在同步最新进度'],
    ready:['已同步','这台设备已连接'],offline:['待同步','已保留本机进度，联网后自动同步'],
    error:['待同步','连接暂时中断，将自动重试'],storage:['未保存','浏览器储存空间不足，请保留此页面']
  };
  const errors={
    code:'同步码格式不对。请核对这 7 组字符再试一次。',
    missing:'没有找到这份记录。请在原设备上重新查看同步码。',
    data:'没有通过数据校验。为保护现有进度，已停止这次同步。',
    browser:'请在新版 Edge、Safari 或 Chrome 的普通窗口中打开网站。',
    storage:'浏览器无法保存同步信息。请允许网站存储，并检查设备剩余空间。',
    network:'暂时连不上云端。请检查网络后重试，原来的学习记录仍在。',
    large:'这份记录超过云端的单次存储限制。原记录已保留。',
    revision:'云端版本异常，已保留现有学习进度。',
    busy:'请求较多，请稍后重试。',setup:'云端服务暂时不可用，你可以先在本机学习。'
  };
  let phase=id?'start':'guest',db,ring,api,alive=true,live=false,launching=false,linked=false;
  let timer=0,failureCount=0,lastTime=0,inflight=null,kick=false,flushPromise=null;
  let code='',preview=null,working=false,lastIssue='',stage='',watching=false;
  const volatile=new Map(),read=(key,fallback=null)=>{
    try{const v=localStorage.getItem(key);return v===null?fallback:JSON.parse(v);}catch{return fallback;}
  };
  const write=(k,v)=>{
    const data=JSON.stringify(v);
    try{if(localStorage.getItem(k)!==data)localStorage.setItem(k,data);}
    catch{throw B.failure('storage');}
  };
  function checkSupport(){
    if(!globalThis.isSecureContext||!crypto?.subtle||!globalThis.indexedDB||!globalThis.structuredClone)throw B.failure('browser');
    try{const k='asahi-check-'+B.nonce();localStorage.setItem(k,'1');localStorage.removeItem(k);}
    catch{throw B.failure('storage');}
  }
  const stamp=()=>{
    const value=localClock.next();
    try{localStorage.setItem(root+'clock',value);}catch{}
    return value;
  };
  const shortTime=ms=>new Date(ms).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  const label=()=>modes[phase][0];
  function paint(){
    const chip=document.querySelector('.cloud-badge');
    if(chip&&chip.dataset.phase!==phase){
      chip.dataset.phase=phase;
      chip.title='云同步 · '+modes[phase][1];
      chip.setAttribute('aria-label','云同步，'+modes[phase][1]);
      chip.innerHTML=icon(phase==='ready'?'synced':phase==='saving'?'repeat':'cloud',19)+'<span>'+label()+'</span>';
    }
    if(!modal.open)return;
    for(const el of modal.querySelectorAll('[data-cloud-label]'))el.textContent=id?label():'开启';
    for(const el of modal.querySelectorAll('[data-cloud-time]'))el.textContent=phase==='ready'&&lastTime?'上次同步 '+shortTime(lastTime):modes[phase][1];
    for(const el of modal.querySelectorAll('[data-cloud-known]'))el.textContent=A.tracker.total().count.toLocaleString('zh-CN');
    for(const el of modal.querySelectorAll('[data-cloud-today]'))el.textContent=state.day.learned.length;
    for(const el of modal.querySelectorAll('[data-cloud-passed]'))el.textContent=A.tracker.total().confirmed.size.toLocaleString('zh-CN');
    for(const el of modal.querySelectorAll('[data-cloud-issue]')){
      el.textContent=lastIssue;el.hidden=!lastIssue;
    }
    const box=modal.querySelector('.cloud-summary');if(box)box.dataset.phase=phase;
  }
  function status(next,message=''){phase=next;lastIssue=message;paint();}
  function later(ms=200){
    if(!alive||!id||!linked)return;
    clearTimeout(timer);
    timer=setTimeout(()=>syncNow(),ms);
  }
  const pendingKeys=()=>Object.keys(localStorage).filter(k=>k.startsWith(journal)).sort();
  function capture(delta){
    if(!alive||!id||!delta)return;
    const key=journal+Object.values(delta.fields)[0][0]+':'+delta.id;
    try{write(key,delta);}catch{volatile.set(key,structuredClone(delta));}
    status(navigator.onLine?'saving':'offline');
    if(db)drain().catch(()=>status('storage',errors.storage));
    later(160);
  }
  async function drain(){
    if(flushPromise)return flushPromise;
    if(!db)return;
    flushPromise=(async()=>{
      for(;;){
        const names=[...new Set([...pendingKeys(),...volatile.keys()])].slice(0,40);
        if(!names.length)return;
        const docs=names.map(key=>volatile.get(key)||read(key)).filter(Boolean);
        if(!docs.every(M.validDoc))throw B.failure('data');
        await db.patch(docs);
        for(const name of names){localStorage.removeItem(name);volatile.delete(name);}
      }
    })();
    try{await flushPromise;}finally{flushPromise=null;}
  }
  const saveDay=(key,deck,n,oldDay,newDay,area)=>{
    if(id)capture(M.editDay(key,deck,n,oldDay,newDay,area,stamp()));
  };
  const shared=(k,a,b)=>{
    if(id)capture(M.sharedEdit(k,a,b,stamp()));
  };
  function apply(docs,who=id,base=state.start,first=false){
    const target=S.prefix(who), history=first?{}:read(target+'history',{});
    let touched=false;
    const events=new Set(),plan=Array.from(docs).find(d=>d?.id==='plan');
    const zone=M.field(plan,'zone',AsahiAccount.zone);
    const today=A.C.dateKey(new Date(),zone);
    if(plan&&zone)write(target+'zone',zone);
    for(const doc of docs){
      localClock.see(doc);
      if(doc.id==='plan'){write(target+'start',base);continue;}
      if(sharedKeys.includes(doc.id)){
        const old=read(target+doc.id,{}),fresh=M.unpackShared(doc,old);
        if(!M.equal(old,fresh)){
          write(target+doc.id,fresh);
          if(doc.id==='listening')events.add('asahi-listening');
          if(doc.id==='write-v1')events.add('asahi-writing');
        }
        continue;
      }
      if(doc.id[0]!=='d')continue;
      const {key,day,record}=M.unpackDay(doc,base);
      if(key===today||key>today||localStorage.getItem(target+doc.id)!==null)write(target+doc.id,day);
      history[key]=record;touched=true;
    }
    if(touched||first)write(target+'history',history);
    if(!first){
      A.sync();
      for(const event of events)window.dispatchEvent(new Event(event));
    }
  }
  async function localSnapshot(importing){
    const docs=new Map(),base=state.start;
    const s=importing?'0000000000000-'+B.nonce():stamp();
    const add=doc=>{if(doc)docs.set(doc.id,doc);};
    if(!importing)add(M.change('plan',s,{},{start:base,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||''}));
    const history=A.get('history',{}),dates=new Set([...Object.keys(history),state.today]);
    for(const k of Object.keys(localStorage))if(k.startsWith(root+'d')&&M.date(k.slice((root+'d').length)))dates.add(k.slice((root+'d').length));
    for(const key of dates){
      if(!M.date(key))continue;
      const rec=history[key];
      let day=A.get('d'+key,null);
      if(!day&&rec)try{day=await AsahiArchive.read(key);}catch{if(rec.quiz)throw B.failure('storage');}
      add(M.snapshotDay(key,base,day,rec,s));
    }
    for(const k of sharedKeys)add(M.sharedEdit(k,null,A.get(k,null),s));
    return docs;
  }
  function currentAccount(){
    return !!(alive&&id&&localStorage.getItem(S.memberKey)===id);
  }
  async function flush(){
    if(!currentAccount()||!linked)return;
    if(!navigator.onLine){status('offline');return;}
    if(phase!=='ready')status('saving');
    await drain();
    const run=async()=>{
      if(!currentAccount())return;
      const result=await S.exchange(db,ring,api,async updates=>{
        // Re-read the newest merged records after any edit made while fetching.
        await drain();
        const newest=await Promise.all(updates.map(d=>db.get(d.id)));
        if(!currentAccount())return;
        for(const k of [...pendingKeys(),...volatile.keys()]){
          const delta=volatile.get(k)||read(k);if(!delta)continue;
          const i=newest.findIndex(d=>d?.id===delta.id);
          if(i>=0)newest[i]=M.merge(newest[i],delta);
        }
        apply(newest.filter(Boolean));
      },currentAccount);
      if(!currentAccount())return;
      const remain=await db.pending();
      if(!result.done||remain.rows.length||pendingKeys().length||volatile.size){kick=true;status('saving');return;}
      write(root+'applied',remain.rev);
      lastTime=Date.now();failureCount=0;
      status('ready');
    };
    if(navigator.locks?.request)await navigator.locks.request('asahi-sync-'+id,run);
    else await run();
  }
  async function syncNow(){
    if(!id||!alive)return;
    if(!linked){if(!launching)await launch();return;}
    if(inflight){kick=true;return inflight;}
    clearTimeout(timer);
    inflight=flush().catch(err=>{
      failureCount++;
      status(err.kind==='storage'?'storage':navigator.onLine?'error':'offline',errors[err.kind]||errors.network);
    }).finally(()=>{
      inflight=null;
      const wait=kick?100:failureCount?Math.min(45000,1200*2**Math.min(6,failureCount)):live?8000:2500;
      kick=false;
      if(!document.hidden&&navigator.onLine)later(wait);
    });
    return inflight;
  }
  function watch(){
    if(watching||!api||document.hidden)return;
    watching=true;
    api.watch(()=>later(45),on=>{
      if(!alive)return;
      live=on;later(on?80:1300);
    }).catch(()=>{live=false;watching=false;});
  }
  async function launch(){
    if(!id||launching||!alive||linked)return;
    launching=true;
    try{
      checkSupport();
      const prior=localStorage.getItem(root+'clock');
      if(prior)localClock.see({fields:{clock:[prior,0]}});
      db=await S.connect(id);
      const session=await db.meta();
      if(!session)throw B.failure('missing');
      code=session.code;ring=await B.keyring(code);
      if(ring.id!==id)throw B.failure('data');
      api=B.service(globalThis.AsahiCloudConfig,ring);
      await drain();
      const base=M.field(await db.get('plan'),'start');
      if(!M.date(base))throw B.failure('data');
      if(read(root+'applied',-1)!==session.rev)apply(await db.all(),id,base);
      else{
        const today=await db.get(M.dayId(state.today));
        if(today)apply([today],id,base);
      }
      lastTime=session.last;linked=true;
      watch();void syncNow();
      if(sessionStorage.getItem('asahi-show-pair')===id){
        sessionStorage.removeItem('asahi-show-pair');pairScreen(true);
      }
    }catch(e){status('error',errors[e.kind]||errors.storage);}
    finally{launching=false;}
  }
  async function historical(key){
    if(!id||!M.date(key))return null;
    const store=db||await S.connect(id);
    try{const doc=await store.get(M.dayId(key));return doc?M.unpackDay(doc,state.start).day:null;}
    finally{if(store!==db)store.close();}
  }
  async function activate(candidate,keys,snapshot,dirty,created){
    const who=keys.id,target=S.prefix(who);
    if(localStorage.getItem(S.memberKey))throw B.failure('busy');
    const next=await S.connect(who);
    try{
      await next.setup(candidate,snapshot.rev,snapshot.docs.values(),dirty);
      apply([...snapshot.docs.values()],who,snapshot.start,true);
      write(target+'applied',snapshot.rev);
      if(created)sessionStorage.setItem('asahi-show-pair',who);
      localStorage.setItem(S.memberKey,who);
    }finally{next.close();}
    location.reload();
  }
  async function create(){
    checkSupport();
    const local=await localSnapshot(false);
    const candidate=await B.createCode(),keys=await B.keyring(candidate);
    const service=B.service(globalThis.AsahiCloudConfig,keys);
    const rows=Array.from(local.values(),doc=>({doc}));
    const changes=await S.pack(rows.slice(0,24),keys);
    const result=await service.send(0,changes,true);
    if(!result.ok||result.rev!==changes.length)throw B.failure('data');
    const rest=new Set(rows.slice(changes.length).map(d=>d.doc.id));
    await activate(candidate,keys,{rev:result.rev,docs:local,start:state.start},rest,true);
  }
  async function lookup(input){
    checkSupport();
    const candidate=B.cleanCode(input);
    const keys=await B.keyring(candidate),service=B.service(globalThis.AsahiCloudConfig,keys);
    const snapshot=await S.pull(service,keys);
    const history={};
    for(const doc of snapshot.docs.values())if(doc.id[0]==='d'){
      const {key,record}=M.unpackDay(doc,snapshot.start);history[key]=record;
    }
    if(!modal.open||stage!=='join')return;
    preview={candidate,keys,snapshot};
    const today=A.C.dateKey(new Date(),M.field(snapshot.docs.get('plan'),'zone'));
    confirmJoin(AsahiProgress.total(history).count,history[today]?.learned||0);
  }
  async function join(){
    if(!preview)throw B.failure('code');
    const {candidate,keys,snapshot}=preview;
    const dirty=new Set();
    if(modal.querySelector('#combine-local')?.checked){
      const local=await localSnapshot(true);
      for(const [k,v] of local){
        const before=snapshot.docs.get(k),doc=M.merge(before,v);
        if(!M.equal(before,doc))dirty.add(k);
        snapshot.docs.set(k,doc);
      }
    }
    await activate(candidate,keys,snapshot,dirty,false);
  }
  function retire(){
    alive=false;linked=false;
    clearTimeout(timer);api?.close();db?.close();
  }
  async function unlink(){
    if(!db||!linked)throw B.failure('network');
    await drain();
    if(inflight)await inflight;
    if((await db.pending()).rows.length||volatile.size||pendingKeys().length)throw B.failure('pending');
    retire();
    localStorage.removeItem(S.memberKey);
    for(const key of Object.keys(localStorage))if(key.startsWith(root))localStorage.removeItem(key);
    indexedDB.deleteDatabase(S.database(id));
    indexedDB.deleteDatabase('asahi-writing-v1-'+id);
    location.reload();
  }

  // Pairing screens never put credentials in query strings or server requests.
  const helper=()=>`<p class="cloud-hint">同步单词、拼写自测、收藏、五十音测试、听读和已提交的中译日练习。未提交的译文草稿仅留在本机。</p>`;
  const localCount=()=>A.tracker.total().count.toLocaleString('zh-CN');
  const summary=(custom='')=>`<div class="cloud-summary" data-phase="${phase}">
    <div class="cloud-sign">${icon(id?'synced':'devices',27)}</div>
    <div><strong>${custom||'已背 <b data-cloud-known>'+localCount()+'</b> 个单词'}</strong>
    <small ${id?'data-cloud-time':''}>${id?modes[phase][1]:'今日已记住 '+state.day.learned.length+' / 20 词'}</small></div></div>`;
  function sheet(next,title,body){
    stage=next;
    popup(title,body+'<p class="cloud-issue" data-cloud-issue role="alert" hidden></p>','cloud-dialog');
    paint();
  }
  function overview(){
    preview=null;
    if(!id){
      lastIssue='';
      sheet('intro','跨设备同步',`
        ${summary()}
        <p class="cloud-lead">第一次使用时，在已有学习记录的设备上开启同步。换设备后，扫码或输入同步码即可接着学。</p>
        <button class="btn cloud-action" data-act="cloudCreate">${icon('cloud')}以本机进度开启同步</button>
        <button class="btn neutral cloud-action" data-act="cloudJoin">${icon('devices')}我已有同步码</button>
        <div class="cloud-privacy">${icon('lock',16)}<span>学习记录在设备上加密后上传。同步码是找回记录的唯一凭据，请单独保管。</span></div>
        ${helper()}`);
    }else{
      sheet('account','云同步',`
        ${summary()}
        <div class="cloud-current"><span>今日已背 <b data-cloud-today>${state.day.learned.length}</b> / 20</span><span>累计拼对 <b data-cloud-passed>${A.tracker.total().confirmed.size}</b> 词</span></div>
        <button class="btn cloud-action" data-act="cloudPair">${icon('qr')}连接其他设备</button>
        <button class="btn neutral cloud-action" data-act="cloudNow">${icon('repeat',18)}立即同步</button>
        ${helper()}
        ${AsahiAccount.zone?'<p class="cloud-hint">每天按首台设备的时区（'+esc(AsahiAccount.zone)+'）更新任务。</p>':''}
        <div class="cloud-bottom"><span>${icon('lock',15)}端到端加密</span><button class="text-link" data-act="cloudExit">断开本机</button></div>`);
    }
  }
  function enter(input=''){
    lastIssue='';
    sheet('join','连接已有进度',`<form id="pair-form" autocomplete="off">
      <p class="cloud-lead">在原设备的「云同步」中打开「连接其他设备」，将显示的同步码填到这里。</p>
      <label for="pair-code">同步码</label>
      <input id="pair-code" type="password" maxlength="64" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="粘贴 7 组同步码" required>
      <label class="cloud-toggle"><input id="show-code" type="checkbox"> 显示同步码</label>
      <button class="btn cloud-action" type="submit">查看云端进度</button>
      <button class="btn neutral cloud-action" type="button" data-act="cloudPanel">返回</button>
      <p class="cloud-hint">请只在自己的设备上连接。核对进度后，再决定是否合并本机记录。</p>
    </form>`);
    const field=modal.querySelector('#pair-code');
    field.value=input;
    modal.querySelector('#show-code').addEventListener('change',e=>{field.type=e.target.checked?'text':'password';});
    modal.querySelector('#pair-form').addEventListener('submit',e=>{
      e.preventDefault();void guard(e.submitter||modal.querySelector('[type=submit]'),()=>lookup(field.value));
    });
    if(!input)field.focus();
  }
  function confirmJoin(count,today){
    const hasLocal=Object.keys(state.history).length||state.saved.words.length||state.saved.quotes.length||A.get('listening',null)||A.get('write-v1',null)||A.get('d'+state.today,null);
    sheet('confirm','核对学习进度',`
      <div class="cloud-summary"><div class="cloud-sign">${icon('synced',25)}</div><div><strong>云端已背 ${count.toLocaleString('zh-CN')} 词</strong><small>今日已背 ${today} / 20 词</small></div></div>
      ${hasLocal?`<label class="cloud-check"><input type="checkbox" id="combine-local" checked><span><b>合并本机记录</b><small>本机已背 ${localCount()} 词。重复的词只计一次，冲突时优先保留云端状态。</small></span></label>`:'<p class="cloud-lead">连接后，这台设备会自动同步你的词表和练习进度。</p>'}
      <button class="btn cloud-action" data-act="cloudConfirm">${icon('check',18)}确认连接</button>
      <button class="btn neutral cloud-action" data-act="cloudPanel">取消</button>
      <p class="cloud-hint">断开本机后会恢复连接前保存在此浏览器的记录。</p>`);
  }
  function pairScreen(first=false){
    if(!code){status('error',errors.storage);return;}
    sheet('pair',first?'云同步已开启':'连接其他设备',`
      <p class="cloud-lead">${first?'请先保存下面的同步码。新设备可以直接扫码，也可以在「云同步」中输入这份码。':'用新设备的相机扫码，或在新设备上打开「云同步」，选择「我已有同步码」。'}</p>
      <div class="cloud-code-box"><div id="pair-qr" aria-label="新设备配对二维码" role="img"></div>
      <code id="pair-text" dir="ltr">${esc(B.display(code))}</code></div>
      <div class="cloud-privacy warn">${icon('lock',17)}<span>持有此码或二维码的人可以查看和修改你的进度。请勿公开或转发。丢失所有已连接设备和同步码后将无法恢复。</span></div>
      <button class="btn cloud-action" data-act="cloudCopy">${icon('copy',18)}复制同步码</button>
      <button class="btn neutral cloud-action" data-act="cloudPanel">${first?'我已保存':'返回'}</button>`);
    const holder=modal.querySelector('#pair-qr');
    B.library().then(({qrcode})=>{
      if(!holder.isConnected||!modal.open)return;
      const qr=qrcode(0,'M');
      qr.addData(new URL('./',location.href).href+'#pair/'+code,'Byte');qr.make();
      holder.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
    }).catch(()=>{holder.hidden=true;});
  }
  function disconnectScreen(){
    sheet('unlink','断开这台设备',`
      <p class="cloud-lead">请先确认已保存同步码。断开后会移除这台设备的同步码和云端副本，并恢复连接前的本机记录。其他设备和云端记录不受影响。</p>
      <button class="btn cloud-action" data-act="cloudPair">先保存同步码</button>
      <button class="btn neutral cloud-action" data-act="cloudUnlink">确认断开本机</button>
      <button class="text-link cloud-cancel" data-act="cloudPanel">取消</button>`);
  }
  async function guard(el,fn){
    if(working)return;
    working=true;lastIssue='';paint();
    const buttons=[...modal.querySelectorAll('button,input')];
    const copy=el.innerHTML;
    for(const b of buttons)b.disabled=true;
    el.textContent='正在连接…';
    try{await fn();}
    catch(e){lastIssue=errors[e.kind]||errors.network;paint();}
    finally{
      for(const b of buttons)b.disabled=false;
      if(el.isConnected)el.innerHTML=copy;
      working=false;
    }
  }
  errors.pending='还有尚未上传的记录。请联网同步后再断开，以免丢失进度。';
  actions.cloudPanel=overview;
  actions.cloudCreate=el=>guard(el,create);
  actions.cloudJoin=()=>enter();
  actions.cloudConfirm=el=>guard(el,join);
  actions.cloudExit=disconnectScreen;
  actions.cloudUnlink=el=>guard(el,unlink);
  actions.cloudPair=()=>pairScreen();
  actions.cloudNow=el=>guard(el,async()=>{
    await syncNow();if(phase==='ready')notify('进度已同步');
  });
  actions.cloudCopy=async el=>{
    try{
      await navigator.clipboard.writeText(B.display(code));
      if(el.isConnected)el.innerHTML=icon('check',18)+'已复制，请妥善保存';
    }catch{
      const text=modal.querySelector('#pair-text');
      const range=document.createRange();range.selectNodeContents(text);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      el.textContent='已选中，请手动复制';
    }
  };
  modal.addEventListener('cancel',e=>{if(working)e.preventDefault();});
  modal.addEventListener('close',()=>{
    if(!modal.classList.contains('cloud-dialog')||modal.open)return;
    modal.replaceChildren();preview=null;stage='';
  });
  function consumePair(){
    if(location.hash==='#sync'||location.hash==='#join'){
      const useCode=location.hash==='#join';
      history.replaceState(null,'',location.pathname+location.search+'#home');
      if(id&&stage==='pair'&&modal.open)return true;
      if(useCode&&!id)enter();else overview();
      return true;
    }
    if(!location.hash.startsWith('#pair/'))return false;
    const candidate=B.cleanCode(location.hash.slice(6,90));
    history.replaceState(null,'',location.pathname+location.search+'#home');
    if(!id)enter(B.display(candidate));
    else if(candidate===code)overview();
    else{
      overview();lastIssue='本机已连接一份学习进度。请保存原同步码、断开本机后再连接其他进度。';paint();
    }
    return true;
  }
  globalThis.AsahiLink={day:saveDay,shared,paint,historical};
  addEventListener('storage',e=>{
    if(e.key===S.memberKey&&e.newValue!==(id||null)){retire();location.reload();return;}
    if(id&&e.key?.startsWith(journal)&&e.newValue)later(250);
  });
  addEventListener('offline',()=>{if(id){live=false;status('offline');}});
  addEventListener('online',()=>{if(id){watch();void syncNow();}});
  addEventListener('pagehide',()=>{if(id){api?.close();watching=false;live=false;clearTimeout(timer);}});
  addEventListener('pageshow',e=>{if(id&&e.persisted){watch();void syncNow();}});
  addEventListener('focus',()=>{if(id&&!document.hidden)later(80);});
  document.addEventListener('visibilitychange',()=>{
    if(!id)return;
    if(!document.hidden){watch();void syncNow();}
    else if(phase==='saving')void syncNow();
  });
  addEventListener('hashchange',()=>queueMicrotask(consumePair));
  document.addEventListener('DOMContentLoaded',async()=>{
    if(id)await launch();
    consumePair();paint();
  });
})();
