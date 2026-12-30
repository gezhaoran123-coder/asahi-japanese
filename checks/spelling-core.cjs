'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../dist/core.js');
require('../dist/words.js');
const extra=path.resolve(__dirname,'../dist/spellings.js');
if(fs.existsSync(extra)) require(extra);
require('../dist/spelling-core.js');

const {matches,romaji}=globalThis.AsahiSpellCore;
const words=globalThis.AsahiWords.words;
const particles=new Set(['は','を','へ']);
assert.equal(words.length,1000);
const hira=s=>s.replace(/[ァ-ヶ]/gu,c=>String.fromCodePoint(c.codePointAt(0)-96));
const kata=s=>s.replace(/[ぁ-ゖ]/gu,c=>String.fromCodePoint(c.codePointAt(0)+96));
const fullWidth=s=>s.replace(/[!-~]/g,c=>String.fromCodePoint(c.codePointAt(0)+0xfee0));
const accepted=(w,text)=>assert.equal(matches(w,text),true,'Expected '+w.term+' to accept '+text);
const rejected=(w,text)=>assert.equal(matches(w,text),false,'Expected '+w.term+' to reject '+text);

for(const w of words) {
  const keys=romaji(w);
  const typed=particles.has(w.term)?w.term:w.kana;
  assert.match(keys,/^[a-z'-]+$/,w.term);
  for(const form of [w.term,hira(typed),kata(typed),keys,'  '+keys.toUpperCase()+'　',fullWidth(keys)]) accepted(w,form);
  for(const form of ['',null,undefined,'　 ',typed.slice(0,-1),keys.slice(0,-1),keys+'x','x'+keys,'ぬ'+typed,typed+'ぬ']) rejected(w,form);
  const alt=globalThis.AsahiSpellings?.[w.term];
  if (alt) accepted(w,alt);
}
function check(term,keys,allowed=[],wrong=[]) {
  const w=words.find(word=>word.term===term);
  assert.ok(w,term);
  assert.equal(romaji(w),keys,term);
  for(const text of allowed) accepted(w,text);
  for(const text of wrong) rejected(w,text);
}
check('今日','kyou',['kyō','ＫＹＯＵ',' きょ う ','きょウ','キョウ','ｷｮｳ','kyô','kixyou'],['kyo','kyu','kiyou','きよう','京','明日','今','きょ','きょぅ']);
check('学校','gakkou',['gakkō','gaxtsukou','galtukou','ｶﾞｯｺｳ','か\u3099っこう'],['gakou','gakko','gatsukou','がこう','学校です']);
check('勉強','benkyou',['bennkyou','benkyō','ﾍﾞﾝｷｮｳ'],['benkyo','bekyou','べんきよう']);
check('友達','tomodachi',['tomodati'],['tomotachi','ともたち']);
check('私','watashi',['watasi','wa ta shi'],['watas','ぼく']);
check('一緒に','isshoni',['issyoni','isshyoni'],['ishoni','isyon i']);
check('明日','ashita',['asita'],['asit','あしたら']);
check('ちょっと','chotto',['tyotto','cyotto'],['choto','chiyotto']);
check('付く','tsuku',['tuku']);
check('二人','futari',['hutari']);
check('続く','tsuzuku',['tuduku','tsuduku'],['つずく','tsuzku']);
check('時間','jikan',['zikan','jikann'],['jika']);
check('新聞','shinbun',['shimbun','simbun','shinnbunn'],['shinbu','shibun']);
check('こんにちは','konnichiwa',['konnichiha','konnnitiha'],['konichiwa','こんにちわ']);
check('今夜',"kon'ya",['konnya','kon’ya'],['konya','こにゃ']);
check('原因',"gen'in",['gennin','gen’in'],['genin','げにん']);
check('カフェ','kafe',['かふぇ','ｶﾌｪ','kafuxe'],['kahu','カフエ']);
check('コーヒー','ko-hi-',['koohii','kōhī','ｺｰﾋｰ','こーひー'],['kohi','ko-hi','koohi','こひ']);
check('メッセージ','messe-ji',['messeeji','messe-zi'],['mese-ji','messeji']);
check('パソコン','pasokon',['ﾊﾟｿｺﾝ','pasokonn'],['pasoko','basokon']);
check('は','ha',['ハ','ﾊ'],['わ','ワ','wa']);
check('を','wo',['ヲ','ｦ'],['お','オ','o']);
check('へ','he',['ヘ','ﾍ'],['え','エ','e']);
console.log('OK: full-term, kana, keyboard romaji and negative checks for all 1,000 words, including particles, long vowels and IME variants.');
