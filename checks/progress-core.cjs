const assert=require('node:assert/strict');
for(const file of ['core','words','spellings','spelling-core','progress-core','assets/wordbank-v1'])require('../dist/'+file+'.js');
const {words}=AsahiWords,P=AsahiProgress,C=AsahiCore,S=AsahiSpellCore;
const all=words.concat(AsahiExtended.map(([term,kana,zh,pos],i)=>({term,kana,zh,pos,id:1000+i})));
const unique=new Set();
for(const w of all){
 assert.ok(w.zh&&w.pos&&w.term&&w.kana);
 assert.ok(!/[&<>]/.test([w.term,w.kana,w.pos,w.zh].join('')));
 const label=AsahiSpellings[w.term]||w.term;
 assert(!unique.has(label),label); unique.add(label);
 const r=S.romaji(w);
 assert(r&&/^[a-zāīūēō'-]+$/.test(r),w.term+' '+r);
 for(const t of [w.term,label,['は','へ','を'].includes(w.term)?w.term:w.kana,r]) assert(S.matches(w,t),w.term+' '+t);
}
assert.equal(unique.size,P.capacity);
const history={};const start='2026-12-01';
for(let i=0;i<500;i++){
 const deck=C.wordIds(i,10000),day=C.blankDay();
 day.learned=deck;day.spelling={queue:deck.slice(1),round:1};
 history[C.shiftDate(start,i)]=P.record(day,deck,10000);
 if(i===299){const t=P.total(history);assert.equal(t.count,6000);assert.equal(t.reached[0],'N2');assert.equal(t.next[0],'N1');}
}
let totals=P.total(history);assert.equal(totals.confirmed.size,500);assert.equal(totals.count,10000);
assert.equal(totals.percent,100);assert.equal(totals.next,undefined);
const deck=C.wordIds(500,10000),d=C.blankDay();
d.learned=deck.slice(1);d.again=deck.slice(0,1);
history[C.shiftDate(start,500)]=P.record(d,deck,10000);
assert.equal(P.total(history).count,9999);
history[C.shiftDate(start,501)]={known:deck,passed:deck};
assert.equal(P.total(history).count,10000);
console.log('OK: 10,000 distinct displayed entries, written forms, kana, keyboard romaji, 500 days, N2 at 6,000, deduplication and undo.');
