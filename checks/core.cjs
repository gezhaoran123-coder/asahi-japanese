/* Run with Node.js. No network access or additional packages required. */
const assert=require('node:assert/strict');
require('../dist/core.js');
require('../dist/words.js');
require('../dist/strokes.js');
const C=globalThis.AsahiCore;
const {words,quotes,topics}=globalThis.AsahiWords;
assert.deepEqual(C.groups.map(g=>g.items.length),[46,20,5,33]);
assert.equal(C.kana.length,104);
for (const key of ['h','k']) assert.equal(new Set(C.kana.map(item=>item[key])).size,104);
assert.equal(new Set(C.kana.map(i=>i.ro+i.hint)).size,104);
for (const [index,test] of C.kana.entries()) {
 assert.equal(test.id,index);
 assert.match(test.h,/^[ぁ-ゖ]{1,2}$/);
 assert.match(test.k,/^[ァ-ヶ]{1,2}$/);
 for(const ch of test.h+test.k) {
   const shapes=AsahiStrokes[ch];
   assert.ok(shapes.length>0 && shapes.length<=9,ch);
   for (const path of shapes) assert.match(path,/^[Mm][0-9 .,+\-LlCcSsQqVvHhAaZzTt]+$/);
 }
}
for(const [sound,h,k] of [['a','あ','ア'],['ka','か','カ'],['sa','さ','サ'],['za','ざ','ザ'],['da','だ','ダ'],['pyu','ぴゅ','ピュ'],['ja','じゃ','ジャ'],['wo','を','ヲ'],['n','ん','ン']]){
 const item=C.kana.find(k=>k.ro===sound);
 assert.equal(item.h,h);
 assert.equal(item.k,k);
}
for(const [sound,z,d] of [['ji','じ','ぢ'],['zu','ず','づ']]){
 const duo=C.kana.filter(i=>i.ro===sound);
 assert.deepEqual(duo.map(i=>i.h),[z,d]);
 assert.deepEqual(duo.map(i=>i.row),['z','d']);
}
assert.equal(words.length,1000);
assert.equal(quotes.length,50);
assert.equal(new Set(words.map(w=>w.term)).size,words.length);
assert.equal(topics.length,50);
for(const [i,w] of words.entries()){
 assert.equal(i,w.id);
 assert.equal(w.topic,topics[Math.floor(i/20)]);
 assert.match(w.kana,/^[ぁ-ゖァ-ヶー]+$/);
 for(const val of Object.values(w)) assert.ok(typeof val==='number'||(typeof val==='string' && val.length>0 && !/[<>&]/.test(val)));
 assert.match(w.example,/[。！？]$/);
 assert.match(w.translation,/[。！？]$/);
}
for(const q of quotes){
 assert.ok(q.plain && q.zh && q.rich);
 assert.doesNotMatch(q.plain,/[\[\]]/);
}
const count=words.length,days=count/20;
let previous=[];
for(let round=0;round<104;round++) {
 const visited=new Set();
 for(let day=0;day<days;day++) {
   const current=C.wordIds(round*days+day,count);
   assert.equal(new Set(current).size,20);
   assert.ok(current.every(id=>id>=0 && id<count && !visited.has(id) && !previous.includes(id)));
   current.forEach(id=>visited.add(id));
   previous=current;
 }
 assert.equal(visited.size,count);
}
assert.equal(C.elapsed('2024-02-28','2024-03-01'),2);
assert.equal(C.elapsed('2026-12-31','2027-01-01'),1);
assert.equal(C.shiftDate('2026-12-31',1),'2027-01-01');
assert.equal(C.streak('2027-01-01',new Set(['2026-12-29','2026-12-30','2026-12-31'])),3);
assert.equal(C.streak('2027-01-02',new Set(['2026-12-31'])),0);
assert.equal(C.streak('2027-01-02',new Set(['2027-01-01','2027-01-02'])),2);
const test=C.blankDay().quiz;
for(const i of C.kana) test.answers[i.id]={h:i.h,k:i.k};
assert.equal(C.resultCounts(test).right,104);
test.answers[0].k='あ';
test.answers[1].k=' ｲ ';
test.answers[2].h=['abcd'];
test.answers[3]={};
assert.deepEqual(C.resultCounts(test),{right:101,blank:1,check:1,wrong:1});
assert.equal(C.countAnswered(test),103);
test.marks[2]='wrong';
assert.equal(C.resultCounts(test).wrong,2);
assert.ok(C.matches('か\u3099','が')&&!C.matches('し','シ'));
const points=[[0,0],[.5,.75],[1,1],[-1,10]];
assert.deepEqual(C.decodeStroke(points.map(([x,y])=>C.encodePoint(x,y)).join('')),[[0,0],[128,191],[255,255],[0,255]]);
console.log('OK: 104 prompts, 148 stroke sets, 1000 vocabulary items, 5200 daily decks, scoring, streaks, handwriting and date boundaries.');
