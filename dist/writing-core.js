/* Local grammar checker. Each lesson expresses the meaning in ordered groups;
   optional subjects, alternative wordings, readings and politeness are explicit. */
(() => {
  'use strict';
  const unpunctuated=s=>String(s||'').normalize('NFKC').replace(/[\s、，,。｡．.！？!?「」『』"'“”・…]+/gu,'');
  const normalize=s=>unpunctuated(s).replace(/[ァ-ヶ]/gu,c=>String.fromCodePoint(c.codePointAt(0)-96));
  const parts=/([一-龯々]+)\[([^\]]+)\]/g;
  const plain=s=>s.replace(parts,'$1');
  const canonical=s=>s.replace(parts,(_,k,r)=>k+'['+r.split('|')[0]+']');
  const particle=/^(?:は|が|を|に|へ|で|と|の|も|や|から|まで|なら|って|には|では|より|か|ね|よ|わ|お|え|とき|ば|な|だ|です|ので|のに|でも|しか|だけ|ながら|ずに|たり)$/;
  const memo=new WeakMap();
  const ongoing={
    '行きます':'行[い]って','勉強します':'勉強[べんきょう]して/学[まな]んで',
    '読みます':'読[よ]んで','聞きます':'聞[き]いて/聴[き]いて','飲みます':'飲[の]んで',
    '見ます':'見[み]て/観[み]て','食べます':'食[た]べて','書きます':'書[か]いて',
    '撮ります':'撮[と]って','弾きます':'弾[ひ]いて','します':'して/やって'
  };
  function displayReference(lesson,path){
    const omitSubject=lesson.level!=='N5'||[16,66,67].includes(lesson.number);
    const keep=t=>!t.optional||!(t.kind==='subject'&&omitSubject||t.kind==='particle'&&t.show==='は'&&path.some(x=>x.kind==='subject')&&!omitSubject||['给你','你','我们','约定','你的'].includes(t.meaning));
    const commaAfter=new Set(['おかげで','ので','のに','につれて','からには','たら','にもかかわらず','次第','以上','からといって','をきっかけに','にあたって','に応じて','なしには','ない限り','を問わず','ように','つもりでしたが','忙しくても','のため','うちに','後で','前に','降ったら']);
    return path.filter(keep).map((t,i,kept)=>t.first+(i<kept.length-1&&commaAfter.has(t.show)&&lesson.level!=='N5'?'、':'')).join('')+(/[？?]$/.test(lesson.zh)?'？':'。');
  }
  function forms(raw){
    const result=new Set();
    for(const source of raw.split('/')){
      let options=[''],i=0;
      for(const match of source.matchAll(parts)){
        const before=source.slice(i,match.index);
        options=options.flatMap(x=>[match[1],...match[2].split('|')].map(sub=>x+before+sub));
        i=match.index+match[0].length;
      }
      for(const x of options)result.add(normalize(x+source.slice(i)));
    }
    return [...result];
  }
  function compile(lesson){
    if(memo.has(lesson))return memo.get(lesson);
    const seen=new Map();
    function token(t){
      if(!seen.has(t)){
        const first=canonical(t.raw.split('/')[0]);
        const more=ongoing[plain(first)];
        let raw=t.raw;
        if(t.habit&&more)raw+='/'+more.split('/').flatMap(te=>['います','いる','ます','る'].map(end=>te+end)).join('/');
        const variants=forms(raw);
        if(t.optional)variants.push('');
        const written=new Map();
        for(const source of raw.split('/'))for(const variant of forms(source)){
          if(!written.has(variant))written.set(variant,plain(source));
        }
        seen.set(t,{...t,choices:variants,first,show:plain(first),written});
      }
      return seen.get(t);
    }
    const paths=lesson.paths.map(p=>p.map(token));
    const reference=displayReference(lesson,paths[0]);
    const c={paths,reference,plain:plain(reference),reading:reference.replace(parts,'$2')};
    memo.set(lesson,c);return c;
  }
  function match(path,s){
    let at=new Set([0]);
    for(const token of path){
      const to=new Set();
      for(const i of at)for(const f of token.choices)if(s.startsWith(f,i))to.add(i+f.length);
      if(!to.size)return false;
      at=to;
    }
    return at.has(s.length);
  }
  /* A minimum edit alignment over alternative paths, not a comparison against
     the display sentence. Trace boundaries back to the learner's own words. */
  function align(path,s){
    const n=s.length, end=n+1, inf=1e5;
    let scores=new Float64Array(end).fill(inf);
    scores[0]=0;
    const trace=[];
    for(const t of path){
      const next=new Float64Array(end).fill(inf), step=new Array(end);
      for(const f of t.choices){
        if(!f){
          for(let j=0;j<end;j++)if(scores[j]<next[j]){next[j]=scores[j];step[j]={start:j,expect:''};}
          continue;
        }
        let row=Float64Array.from(scores), from=Int16Array.from({length:end},(_,i)=>i);
        for(let j=1;j<=n;j++)if(row[j-1]+1.001<row[j]){row[j]=row[j-1]+1.001;from[j]=from[j-1];}
        for(let i=0;i<f.length;i++){
          const r=new Float64Array(end), index=new Int16Array(end);
          r[0]=row[0]+1;index[0]=from[0];
          for(let j=1;j<=n;j++){
            let cost=row[j-1]+(s[j-1]===f[i]?0:1.08),start=from[j-1];
            if(row[j]+1<cost){cost=row[j]+1;start=from[j];}
            if(r[j-1]+1.001<cost){cost=r[j-1]+1.001;start=index[j-1];}
            r[j]=cost;index[j]=start;
          }
          row=r;from=index;
        }
        for(let j=0;j<=n;j++){
          const got=s.slice(from[j],j);
          // A small tie break keeps a well-formed word intact beside a wrong particle.
          const penalty=(got===f ? 0 : .04) + (t.optional&&got!==f ? .35 : 0) + (t.kind==='particle'&&got&&!particle.test(got) ? .12 : 0);
          if(row[j]+penalty<next[j]){next[j]=row[j]+penalty;step[j]={start:from[j],expect:f};}
        }
      }
      scores=next;trace.push(step);
    }
    const slots=[];
    let j=n;
    for(let i=path.length-1;i>=0;i--){
      const {start,expect}=trace[i][j];
      slots.unshift({t:path[i],got:s.slice(start,j),from:start,to:j,expect});
      j=start;
    }
    return {score:scores[n],slots};
  }
  function closest(paths,s){
    let best=null;
    for(const path of paths){
      const a=align(path,s);
      if(!best||a.score<best.score)best=a;
    }
    return best;
  }
  function difference(a,b){
    let start=0,end=0;
    while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
    while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++;
    return [a.slice(start,a.length-end),b.slice(start,b.length-end)];
  }
  const temporal=/^(?:今日|きょう|昨日|きのう|あした|明日|あさって|毎朝|まいあさ|毎日|まいにち|今朝|けさ|今晩|こんばん|来週|らいしゅう|先週|せんしゅう|毎週|毎晩|今週|去年|来年|毎年|昨夜|ゆうべ|夜|朝|今|いま|日曜日|月曜日|土曜日|午前|午後|昼|夕方|[一二三四五六七八九十0-9]+時(?:半|[一二三四五六七八九十0-9]+分)?)$/;
  const negative=s=>/(?:なかった|ない|ません|なかったです|ませんでした|ず|ぬ|なくて|なくても|なく|なければ)(?:です|か|よ|ね)?$/.test(s);
  const past=s=>/(?:ました|でした|かった|た|だっ(?:た)?|んだ|いた)(?:です|か|よ|ね)?$/.test(s);
  function reason(slot,lesson){
    const {t,got,expect}=slot;
    const {kind,show,help,meaning}=t;
    let why=help||lesson.detail;
    const make=(type,explanation,sure=true,before=got,after=slot.preferred||show)=>({type,why:explanation,sure,before,after,from:slot.from,to:slot.to});
    if(slot.boundaryError)return make('多余的助词','「'+slot.boundaryError+'」已经表示时间或频率，后面一般不再加「に」。',true,slot.boundaryError+'に',slot.boundaryError);
    const [left,right]=difference(got,expect);
    if(kind==='particle'){
      if(!got)return make('缺少助词',why);
      if(particle.test(got))return make('助词选择',why);
      if(got.length<=3&&got.endsWith(expect)&&particle.test(left))return make('助词搭配',why);
      return make('句子连接',why,false);
    }
    if(kind==='subject'&&/^(私|ぼく|僕|わたし|わたくし|俺|おれ|あたし)(を|に|で|の|わ|え|お|と)?$/.test(got)){
      return make('提示主题','想说“我……”时，用「私は」引出话题。这里的助词读作 wa，写作「は」。也可以直接省略整个主语。');
    }
    if(!right&&left&&particle.test(left)&&kind!=='predicate'&&kind!=='grammar'){
      if(kind==='time'&&left==='に')return make('多余的助词','「'+show+'」这样的相对时间或频率词通常直接作状语。具体的几点、几月几日才常用「に」标记。');
      return make('检查助词','这里可以直接写「'+show+'」。多出的「'+left+'」要结合后面的词来判断。',false);
    }
    if(kind==='predicate'||kind==='grammar'){
      if(!got)return make('缺少表达',why);
      if((/^ありま|^ある$/.test(got)&&/^います$|^いる$/.test(show))||(/^います$|^いる$/.test(got)&&/^あります$|^ある$/.test(show)))return make('存在动词',why);
      if(/^寝ます|^ねます|^ねる|^寝る/.test(got)&&show==='起きます')return make('核对词义','「寝る」表示睡觉。原句说的是起床，要用「起きる」。');
      const stem=got.slice(0,2)===expect.slice(0,2)||got[0]===expect[0]||/^(?:だ|です|でし|じゃ|では|な|かっ|くな)/.test(got);
      const near=stem||Math.max(left.length,right.length)<=1;
      if(/(?:ますです|ましたです|ませんです|るます|うます|むます|くます|ますた|かったでした|いでした|だです|ですです|るです|くです|むです|いかったです)$/.test(got)){
        return make('活用形式','这里把两种词尾叠在了一起。'+why,near);
      }
      if(t.tense&&near){
        const shouldNeg=t.tense.includes('neg'),shouldPast=t.tense.includes('past');
        if(shouldNeg!==negative(got))return make('肯定与否定',(shouldNeg?'原句是否定的，要用否定形式。':'原句是肯定的，请去掉否定形式。')+why);
        if(past(got)!==shouldPast)return make('时态',(shouldPast?'原句描述已经发生的事，要用过去式。':'这里要用非过去式。')+why);
      }
      if(!stem&&left.length>1)return make('核对表达',why,false);
      return make(kind==='grammar'?'语法搭配':'词尾与活用',why,near&&!!help);
    }
    const info=meaning?'“'+meaning+'”可以用「'+show+'」来表达。':'这里可以写「'+show+'」。';
    if(!got)return make('检查遗漏',info+(help||''),kind!=='subject'&&kind!=='optional');
    if(kind==='time'&&temporal.test(got))return make('时间表达',info+(help||''));
    if(kind==='number'&&/[一二三四五六七八九十0-9]/.test(got))return make('时间或数量',info+(help||''));
    if(kind==='subject')return make('核对主语',help||info,false);
    if(meaning&&/^(?:学校|家|公園|図書館|駅|病院|先生|学生|本|水|猫|犬|友達|弟|妹|兄|姉|母|父|英語|日本語|中国語|大阪|東京|京都)$/.test(got))return make('核对词义',info);
    if(!right&&/^[ぁ-ん]$/.test(left)&&got.length>1)return make('检查写法',info,false);
    return make('核对用词',info+(help||''),false);
  }
  function check(lesson,input){
    const c=compile(lesson),s=normalize(input);
    if(!s||!/[一-龯々ぁ-んゔ]/.test(s)||s.length>140)return {status:'empty',message:!s?'请先写一句日语。':s.length>140?'请用 140 字以内的日语作答。':'请用日语汉字或假名作答，可以打开日语输入法。'};
    const sentence=unpunctuated(input);
    const ending=/[ねよ]$/.test(s)&&!/[？?]$/.test(lesson.zh);
    if(c.paths.some(path=>match(path,s)||(ending&&match(path,s.slice(0,-1)))))return {status:'right',reference:c.reference,standard:s===normalize(c.plain),issues:[]};
    const {score,slots}=closest(c.paths,s);
    for(const [i,x] of slots.entries()){
      if(x.got===x.expect)continue;
      const prev=slots[i-1];
      if(prev?.t.kind==='time'&&x.got==='に'+x.expect)x.boundaryError=prev.t.show;
      // Keep the learner's vocabulary choice when correcting an inflection,
      // for example キャンセルし → キャンセルせ rather than a synonym.
      const written=x.t.written.get(x.expect);
      if(x.got&&written&&['grammar','predicate'].includes(x.t.kind)&&x.got[0]===x.expect[0]&&
         x.got.length>1&&x.expect.length>1&&normalize(x.t.show)[0]!==x.expect[0]&&
         x.got.slice(0,2)===x.expect.slice(0,2))x.preferred=written;
    }
    const issues=slots.filter(x=>x.got!==x.expect).map(x=>reason(x,lesson));
    for(const issue of issues)if(issue.before===s.slice(issue.from,issue.to))issue.before=sentence.slice(issue.from,issue.to);
    const length=slots.reduce((n,x)=>n+x.expect.length,0);
    const distant=score>Math.max(3,Math.max(s.length,length)*.49)||issues.length>4;
    const status=!distant&&issues.length&&issues.every(i=>i.sure)?'fix':'compare';
    const corrected=slots.map(x=>x.got===x.expect?sentence.slice(x.from,x.to):x.preferred||x.t.show).join('')+c.plain.slice(-1);
    return {status,reference:c.reference,issues:distant?[]:issues.slice(0,4),corrected,distant};
  }
  globalThis.AsahiWriting={compile,normalize,plain,forms,match,check};
})();
