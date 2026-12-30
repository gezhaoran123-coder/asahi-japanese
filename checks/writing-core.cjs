const assert=require('node:assert/strict');
require('../dist/sentences.js');require('../dist/writing-core.js');
const W=AsahiWriting,all=AsahiLessons;
assert.equal(all.length,200);
for(const key of ['zh','id'])assert.equal(new Set(all.map(q=>q[key])).size,200);
const byId=Object.fromEntries(all.map(q=>[q.id,q]));
let tries=0,errors=0;
function ok(q,s){
  assert.equal(W.check(q,s).status,'right',q.id+' '+s);tries++;
}
for(const q of all){
  const c=W.compile(q);
  assert(!/[a-z/|\[\]]/i.test(c.plain),q.id);
  assert(q.detail&&q.hint&&q.title&&q.zh);
  assert(c.plain.length<141);
  for(const s of [c.plain,c.reading,c.plain.normalize('NFKC'),c.reading.replace(/[ぁ-ん]/gu,c=>String.fromCodePoint(c.codePointAt(0)+96))])ok(q,s);
  for(const path of c.paths){
    const first=path.map(x=>x.show);
    ok(q,first.join(''));
    ok(q,path.filter(x=>!x.optional).map(t=>t.show).join(''));
    for(let i=0;i<path.length;i++){
      const slot=path[i];assert(slot.choices.length>0&&slot.choices.every(w=>!/[a-z/|\[\]]/i.test(w)),q.id+slot.raw);
      const answer=first.slice();
      for(const variant of slot.choices){answer[i]=variant;ok(q,answer.join(''));}
    }
  }
  const miss=W.check(q,'我完全不知道这是什么意思。');
  assert.notEqual(miss.status,'right');errors++;
  assert.equal(W.check(q,'   。').status,'empty');assert.equal(W.check(q,'abc').status,'empty');
  assert.notEqual(W.check(q,c.plain+'未完成').status,'right');
}
const variants={
 'N5-1':['毎朝七時に起きます。','わたしはまいあさしちじにおきます','僕は毎朝7時に起きる','毎朝、私は７時に起きています。','毎朝七時には起きますよ','毎日、朝の七時に起きます。','毎朝ななじにおきます'],
 'N5-2':['私は毎日学校へ行く。','毎日学校に行っています','学校には毎日行きます','毎日通学する','僕は毎日学校に通います。'],
 'N5-3':['図書館で本を読んでいます','図書館で本を読む','としょかんでほんをよみます。'],
 'N5-4':['昨日コーヒーを飲まなかった','きのうこーひーはのみませんでした。'],
 'N5-5':['私は和食が好きです。','日本食が好きだ'],
 'N5-7':['学生です','わたしはがくせいです','僕は学生だ。'],
 'N5-8':['今日はいい天気ですね。','きょうはてんきがいいです。'],
 'N5-10':['毎日、日本語を勉強しています。','毎日日本語を学ぶ'],
 'N4-1':['ここで写真を撮ってもよろしいですか？','ここでしゃしんをとってもいいですか'],
 'N4-3':['日本へ行ったことがあります。','日本に行ったことがある。'],
 'N4-13':['雨が降りそうです。'],
 'N3-2':['毎日２時間勉強することにした。'],
 'N3-10':['日本語は勉強すればするほど面白くなる。'],
 'N2-1':['高い物が必ずしも良いとは限らない。','高価なものは必ずしもいいとは限りません。','高ければいいわけではない。'],
 'N2-2':['日本語が嫌いなわけじゃない。'],
 'N2-5':['台風のため、旅行をキャンセルせざるを得なかった。']
};
for(const [id,ss]of Object.entries(variants))for(const s of ss)ok(byId[id],s);
for(const [id,input,type] of [
 ['N5-1','毎朝七時で起きる','助词选择'],['N5-1','毎朝七時起きる','缺少助词'],['N5-1','私は毎朝七時に起きました','时态'],['N5-1','毎朝七時に起きません','肯定与否定'],['N5-1','毎朝に七時に起きます','多余的助词'],['N5-1','毎朝八時に起きる','时间或数量'],['N5-1','わたしわ毎朝７時に起きる','提示主题'],
 ['N5-2','私は毎日学校を行きます','助词选择'],['N5-2','毎日学校で行きました','时态'],['N5-2','毎日学校に行くます','活用形式'],
 ['N5-3','図書館に本を読みます','助词选择'],['N5-4','昨日コーヒーを飲みません','时态'],['N5-5','日本料理を好きです','助词选择'],
 ['N5-7','私は学生ではありません','肯定与否定'],['N5-9','机の上に猫が一匹あります','存在动词'],['N5-10','毎日日本語が勉強します','助词选择'],['N5-12','昨日は寒いでした','活用形式'],
 ['N4-1','ここで写真を撮りてもいいですか','语法搭配'],['N4-3','日本へ行くことがあります','语法搭配'],['N4-13','雨が降るそうです。','语法搭配'],
 ['N3-2','私は毎日二時間勉強することになりました。','语法搭配'],['N2-1','高い物は必ずしもいいとは限ります。','语法搭配'],['N2-2','日本語が嫌いのわけではありません','语法搭配'],
 ['N2-5','台風で旅行をキャンセルしざるを得なかった。','语法搭配']
]){
 const q=byId[id],r=W.check(q,input);
 assert.equal(r.status,'fix',id+input+JSON.stringify(r.issues));assert(r.issues.some(i=>i.type===type),id+input);
 assert(r.issues.every(i=>i.after&&i.why));ok(q,r.corrected);errors++;
}
assert.equal(W.check(all[0],'私は毎朝7時で起きました').issues.length,2);
assert.equal(W.check(all[0],'食後に散歩するのが好きです。').status,'compare');
assert.equal(W.check(all[0],'あ'.repeat(141)).status,'empty');
console.log('OK:',all.length,'unique Chinese writing prompts,',tries,'valid variants,',errors,'error cases plus punctuation, kana, alternate orders and unsupported text.');
