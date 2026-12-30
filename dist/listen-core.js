/* Per-browser reading choices, independent of the kana exam and the word deck. */
(() => {
  'use strict';
  const idsOf = (values,ids) => [...new Set((Array.isArray(values)?values:[]).filter(id=>ids.includes(id)))];
  function clean(raw,ids) {
    raw=raw||{};
    return {
      day:String(raw.day||''), id:ids.includes(raw.id)?raw.id:null,
      seen:idsOf(raw.seen,ids),known:idsOf(raw.known,ids), heard:idsOf(raw.heard,ids),
      practice:idsOf(raw.practice,ids), history:idsOf(raw.history,ids),today:idsOf(raw.today,ids)
    };
  }
  function select(raw,ids,today,request='',random=Math.random) {
    if(!ids.length)throw Error('No recorded stories');
    const data=clean(raw,ids);
    const newDay=data.day!==today;
    if(!newDay&&!request&&data.id)return data;
    if(newDay){data.day=today;data.today=[];}
    const chosen=ids.includes(request);
    let next=request;
    if(!chosen){
      let pool=ids.filter(id=>id!==data.id);
      if(pool.length===0)pool=ids.slice();
      const practicing=pool.filter(id=>!data.known.includes(id));
      if(practicing.length)pool=practicing;
      let left=pool.filter(id=>!data.seen.includes(id));
      if(!left.length){data.seen=data.id?[data.id]:[];left=pool;}
      next=left[Math.floor(random()*left.length)];
    }
    data.id=next;
    if(!data.seen.includes(next)) data.seen.push(next);
    data.history=[next,...data.history.filter(k=>k!==next)];
    if(!data.today.includes(next))data.today.push(next);
    return data;
  }
  function indexFor(story,second) {
    let idx=0;
    while(idx+1<story.lines.length && second>=story.lines[idx+1][0])idx++;
    return idx;
  }
  function end(story,i){return story.lines[i+1]?.[0]??story.duration;}
  function gap(story,i,speed) {
    return Math.max(2200,Math.round(1000*((end(story,i)-story.lines[i][0])/speed+0.55)));
  }
  function time(s){s=Math.floor(Math.max(s,0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
  const api={select,clean,indexFor,end,gap,time};
  if(typeof module!=='undefined')module.exports=api;
  globalThis.AsahiListenCore=api;
})();
