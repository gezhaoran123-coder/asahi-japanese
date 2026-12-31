/* Vocabulary records use stable word IDs, including before the extended word bank. */
(() => {
  'use strict';
  const original=1000, capacity=10000, goal=6000;
  const levels=[['N5',800],['N4',1500],['N3',3500],['N2',goal],['N1',capacity]];
  const valid=id=>Number.isInteger(id)&&id>=0&&id<capacity;
  const knownDay=day=>!!day && (day.learned?.length||day.again?.length||day.spelling);
  function sizeFor(entry,day) {
    if(entry?.bank===capacity) return capacity;
    return entry||knownDay(day)?original:capacity;
  }
  function record(day,deck,bank,existing) {
    const ids=xs=>[...new Set((xs||[]).filter(id=>valid(id)&&deck.includes(id)))];
    const known=ids(day.learned), again=ids(day.again);
    const round=day.spelling;
    const passed=Array.isArray(round?.queue) ? deck.filter(id=>round.round>1 || !round.queue.includes(id)):[];
    // A newly paired device can have started on a different date. Keep those
    // word IDs in the cumulative total without adding them to today's 20 cards.
    const retain=(key,list)=>[...new Set([...list,...(existing?.[key]||[]).filter(id=>valid(id)&&!deck.includes(id))])];
    return {quiz:!!day.quiz.submitted,learned:known.length,answered:AsahiCore.countAnswered(day.quiz),bank,
      known:retain('known',known),again:retain('again',again),
      passed:[...new Set([...passed,...(existing?.passed||[]).filter(valid)])]};
  }
  function total(history) {
    const known=new Set(), tested=new Set(), since=new Map();
    const dates=Object.keys(history).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)).sort();
    let unresolved=0;
    for(const key of dates) {
      const r=history[key];
      if(!Array.isArray(r.known)){if(r.learned)unresolved++;continue;}
      for(const id of r.again||[]) known.delete(id);
      for(const id of r.known) if(valid(id)) {known.add(id);since.set(id,key);}
      for(const id of r.passed||[]) if(valid(id)) tested.add(id);
    }
    const confirmed=new Set([...known].filter(id=>tested.has(id)));
    const count=known.size, next=levels.find(([,n])=>count<n);
    const reached=levels.filter(([,n])=>count>=n).at(-1);
    return {known,confirmed,since,unresolved,count,next,reached,
      remaining:Math.max(goal-count,0),percent:Math.min(100,count/goal*100)};
  }
  globalThis.AsahiProgress={capacity,original,goal,levels,sizeFor,record,total};
})();
