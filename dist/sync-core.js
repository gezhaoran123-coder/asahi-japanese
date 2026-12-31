/* Progress leaves this browser only after the learner links a device.
   A document is a set of independent, stamped fields. Counts are always derived. */
(() => {
  'use strict';
  const C=AsahiCore, P=AsahiProgress;
  const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));
  const word=n=>Number.isInteger(n)&&n>=0&&n<P.capacity;
  const bank=n=>n===P.original?P.original:P.capacity;
  const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  const unique=xs=>[...new Set(xs)];
  const oneOf=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const equal=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
  const empty=id=>({id,fields:{}});
  const field=(doc,key,fallback)=>doc?.fields?.[key]?.[1]??fallback;
  const dayId=key=>'d'+key;
  const deckFor=(base,key,n)=>C.wordIds(C.elapsed(base,key),bank(n));
  const deckKey=ids=>'s'+ids.join('.');
  const isId=id=>['plan','saved','listening','write-v1'].includes(id)||(/^d/.test(id)&&date(id.slice(1)));
  function clock(node) {
    let last=0;
    return {
      see(doc){for(const [s] of Object.values(doc.fields))last=Math.max(last,Number(s.slice(0,13))||0);},
      next(){last=Math.max(last+1,Date.now());return String(last).padStart(13,'0')+'-'+node;}
    };
  }
  function round(raw,deck) {
    if(!raw||!integer(raw.round,1e7)||raw.round<1||!Array.isArray(raw.queue))return null;
    const queue=unique(raw.queue.filter(n=>deck.includes(n)));
    const misses={};
    for(const id of deck)if(integer(raw.misses?.[id],1e7)&&raw.misses[id])misses[id]=raw.misses[id];
    return {round:raw.round,queue,misses};
  }
  function mergeRound(a,b) {
    if(a.round!==b.round)return a.round>b.round?a:b;
    // Within one attempt, a successfully spelled word never re-enters the queue.
    const misses={...a.misses};
    for(const [id,n] of Object.entries(b.misses))misses[id]=Math.max(misses[id]||0,n);
    return {round:a.round,queue:a.queue.filter(id=>b.queue.includes(id)),misses};
  }
  function merge(lhs,rhs) {
    if(!lhs)return rhs;
    if(!rhs)return lhs;
    if(lhs.id!==rhs.id)throw Error('Cannot combine different records');
    const doc={id:lhs.id,fields:{...lhs.fields}};
    for(const [k,e] of Object.entries(rhs.fields)) {
      const prev=doc.fields[k];
      if(!prev){doc.fields[k]=e;continue;}
      const [a,b]=prev[0]>e[0]?[prev,e]:[e,prev];
      let v=a[1];
      if(doc.id[0]==='d'&&/^s\d/.test(k))v=mergeRound(a[1],b[1]);
      if(doc.id==='write-v1'&&k.startsWith('r:'))v={...v,solved:!!(v.solved||b[1].solved),attempts:Math.max(v.attempts,b[1].attempts)};
      // Do not reopen a submitted exam or undo a passed spelling through a stale tab.
      if(doc.id[0]==='d'&&(k==='submitted'||/^p\d/.test(k)))v=!!(v||b[1]);
      doc.fields[k]=[a[0],v];
    }
    return doc;
  }
  function change(id,stamp,prev,now) {
    const out=empty(id);
    const set=(k,v)=>{if(!equal(prev[k],v))out.fields[k]=[stamp,v]};
    for(const [k,v] of Object.entries(now))set(k,v);
    for(const k of Object.keys(prev))if(!Object.hasOwn(now,k)&&!/^p\d/.test(k)&&k!=='submitted')set(k,null);
    return Object.keys(out.fields).length?out:null;
  }
  function quizFields(quiz) {
    const q=quiz||C.blankDay().quiz,out={};
    for(let i=0;i<C.kana.length;i++){
      for(const t of ['h','k']){
        const a=q.answers?.[i]?.[t];
        if(C.present(a))out['a'+i+t]=a;
      }
      if(['right','wrong','check','blank'].includes(q.marks?.[i]))out['m'+i]=q.marks[i];
    }
    if(q.submitted)out.submitted=true;
    if(q.paper)out.paper=true;
    if(q.cursor)out.quizCursor=q.cursor;
    return out;
  }
  function wordsFields(day,deck,record) {
    const d=day||{}, result={};
    for(const id of record?.known||[])if(word(id))result['w'+id]=1;
    for(const id of record?.again||[])if(word(id))result['w'+id]=-1;
    for(const id of d.again||[])if(word(id))result['w'+id]=-1;
    for(const id of d.learned||[])if(word(id))result['w'+id]=1;
    for(const id of record?.passed||[])if(word(id))result['p'+id]=true;
    const spell=round(d.spelling,deck);
    if(spell){
      result[deckKey(deck)]=spell;
      for(const id of deck)if(spell.round>1||!spell.queue.includes(id))result['p'+id]=true;
    }
    if((d.learned?.length||d.again?.length)&&word(deck[d.cursor]))result.cursor=deck[d.cursor];
    return result;
  }
  function snapshotDay(key,base,day,entry,stamp) {
    const n=P.sizeFor(entry,day), deck=deckFor(base,key,n);
    const data={...wordsFields(day,deck,entry),...quizFields(day?.quiz)};
    if(entry?.quiz)data.submitted=true;
    if(!Object.keys(data).length)return null;
    return change(dayId(key),stamp,{}, {...data,bank:n});
  }
  function editDay(key,deck,n,oldDay,newDay,area,stamp) {
    const before=oldDay||C.blankDay(), after=newDay||C.blankDay();
    const extract=area==='words'?d=>wordsFields(d,deck):d=>quizFields(d.quiz);
    const patch=change(dayId(key),stamp,extract(before),extract(after));
    if(patch&&!oldDay)patch.fields.bank=[stamp,n];
    return patch;
  }
  function unpackDay(doc,base) {
    const key=doc.id.slice(1),n=bank(field(doc,'bank')),deck=deckFor(base,key,n);
    const day=C.blankDay(),q=day.quiz,known=[],again=[],passed=[];
    const byStamp=Object.entries(doc.fields).sort(([a,[sa]],[b,[sb]])=>sa===sb?a.localeCompare(b):sa.localeCompare(sb));
    for(const [k,[,v]] of byStamp){
      if(v===null)continue;
      const id=Number(k.slice(1));
      if(/^w\d+$/.test(k)&&word(id)){
        if(v===1)known.push(id);else if(v===-1)again.push(id);
      }else if(/^p\d+$/.test(k)&&word(id)&&v===true)passed.push(id);
      else if(/^m\d+$/.test(k)&&integer(id,103)&&['right','wrong','check','blank'].includes(v))q.marks[id]=v;
      else if(/^a\d{1,3}[hk]$/.test(k)){
        const i=Number(k.slice(1,-1));
        if(!integer(i,103))continue;
        if(typeof v==='string'||(Array.isArray(v)&&v.every(s=>typeof s==='string')))(q.answers[i]||={})[k.at(-1)]=v;
      }
    }
    q.submitted=field(doc,'submitted')===true;
    q.paper=field(doc,'paper')===true;
    const cursor=field(doc,'quizCursor',0);q.cursor=integer(cursor,103)?cursor:0;
    day.learned=known.filter(id=>deck.includes(id));day.again=again.filter(id=>deck.includes(id));
    const todo=deck.filter(id=>!day.learned.includes(id)&&!day.again.includes(id)).concat(day.again);
    const preferred=field(doc,'cursor');
    const next=todo.includes(preferred)?preferred:todo[0];
    day.cursor=Math.max(0,deck.indexOf(next));
    day.spelling=round(field(doc,deckKey(deck)),deck);
    const record={quiz:q.submitted,answered:C.countAnswered(q),bank:n,learned:day.learned.length,known,again,passed};
    return {key,day,record,deck};
  }
  const bucketFields=(v,keys)=>{
    const obj={};
    for(const k of keys)for(const id of v?.[k]||[])obj[k+':'+id]=true;
    return obj;
  };
  const list=(doc,k,valid)=>Object.entries(doc.fields).filter(([key,[,on]])=>key.startsWith(k+':')&&on===true)
    .sort((a,b)=>b[1][0].localeCompare(a[1][0])).map(([key])=>key.slice(k.length+1)).filter(valid);
  function sharedFields(id,data) {
    const v=data||{};
    if(id==='saved')return bucketFields(v,['words','quotes']);
    if(id==='listening'){
      const out=bucketFields(v,['heard','known','practice']);
      if(v.id&&date(v.day))out.track={day:v.day,id:v.id,seen:v.seen,history:v.history,today:v.today};
      return out;
    }
    if(id==='write-v1'){
      const out={};
      for(const [key,r] of Object.entries(v.records||{})){
        if(!/^N[2-5]-\d{1,3}$/.test(key))continue;
        out['r:'+key]={status:r.status,solved:!!r.solved,attempts:r.attempts||1,last:String(r.last||'').slice(0,140),date:r.date};
      }
      if(v.current&&Object.keys(out).length)out.current=v.current;
      for(const [key,value] of Object.entries(v.bookmarks||{}))out['mark:'+key]=value;
      return out;
    }
    return {};
  }
  function sharedEdit(id,prev,now,stamp){return change(id,stamp,sharedFields(id,prev),sharedFields(id,now));}
  function unpackShared(doc,local={}) {
    if(doc.id==='saved')return {
      words:unique(list(doc,'words',x=>word(+x)).map(Number)),
      quotes:unique(list(doc,'quotes',x=>integer(+x,AsahiWords.quotes.length-1)).map(Number))
    };
    if(doc.id==='listening'){
      const ids=AsahiReadings.stories.map(x=>x.id),out={...field(doc,'track',{})};
      for(const k of ['heard','known','practice'])out[k]=list(doc,k,id=>ids.includes(id));
      return AsahiListenCore.clean(out,ids);
    }
    if(doc.id==='write-v1'){
      const valid=new Set(AsahiLessons.map(q=>q.id)), current=field(doc,'current');
      const out={records:{},drafts:{...local.drafts},bookmarks:{},current:valid.has(current)?current:'N5-1'};
      for(const [key,[,v]] of Object.entries(doc.fields)){
        if(!v)continue;
        if(key.startsWith('mark:')&&/^N[2-5]$/.test(key.slice(5))&&valid.has(v))out.bookmarks[key.slice(5)]=v;
        if(!key.startsWith('r:')||!valid.has(key.slice(2)))continue;
        if(!['right','fix','compare'].includes(v.status)||typeof v.last!=='string'||!integer(v.attempts,1e7))continue;
        const id=key.slice(2);
        out.records[id]={...v,last:v.last.slice(0,140)};
        // Never erase a local, unsent draft when another device finishes a prompt.
        if(!Object.hasOwn(out.drafts,id)||out.drafts[id]===local.records?.[id]?.last)out.drafts[id]=out.records[id].last;
      }
      return out;
    }
  }
  function validDoc(d){
    if(!d||typeof d.id!=='string'||!isId(d.id)||!d.fields||typeof d.fields!=='object')return false;
    const fields=Object.entries(d.fields);
    return fields.length<=21000&&fields.every(([k,v])=>/^[a-zA-Z][a-zA-Z0-9.:_-]{0,140}$/.test(k)&&
      !['constructor','prototype'].includes(k)&&Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&/^\d{13}-[a-zA-Z0-9_-]{5,24}$/.test(v[0]));
  }
  globalThis.AsahiSyncModel={date,word,empty,clock,change,merge,snapshotDay,editDay,unpackDay,sharedEdit,unpackShared,field,dayId,validDoc,equal};
})();
