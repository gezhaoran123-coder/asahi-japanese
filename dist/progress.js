(() => {
  'use strict';
  const {C,words,state,main,views,actions,esc,get,put,dateText,href,progress,popup,pageHeading}=A;
  const {capacity,original,goal,levels}=AsahiProgress;
  const total=()=>AsahiProgress.total(state.history);
  const fmt=x=>x.toLocaleString('en-US');
  const percent=t=>Number(t.percent.toFixed(2))+'%';
  const note=t=>t.remaining?`距 N2 目标还差 ${fmt(t.remaining)} 词`:'已达到 N2 参考词量';
  const fill=t=>progress(Math.min(goal,t.count),goal,'N2 备考词量');
  const level=t=>t.next?`${t.reached?'已达 '+t.reached[0]+' 参考词量，':''}距 ${t.next[0]} 还差 ${fmt(t.next[1]-t.count)} 词`:'已达到 N1 参考词量';
  function small(){
    const t=total();
    return `<a class="goal-mini" data-progress="small" href="${href('words')}"><div><span>累计已背 <b>${fmt(t.count)}</b> 词 · 拼对 ${fmt(t.confirmed.size)} 词</span><strong>N2 · ${percent(t)}</strong></div>${fill(t)}</a>`;
  }
  function home(){
    const t=total();
    return `<a class="panel goal-home" data-progress="home" href="${href('words')}"><div class="row-between"><h3>${icon('flag',21)}冲刺 N2</h3><span>累计已背 <b>${fmt(t.count)}</b> / 6,000 词</span></div>${fill(t)}<div class="row-between"><small>${level(t)}</small><strong>${percent(t)}</strong></div></a>`;
  }
  function panel(){
    const t=total();
    return `<section class="panel jlpt-panel" data-progress="panel" aria-label="JLPT 备考进度">
      <div class="target-intro">
        <div class="goal-label">${icon('flag',19)}<h2>冲刺 JLPT N2</h2><button class="icon-btn" data-act="explainGoal" aria-label="词量参考与统计说明" title="词量参考与统计说明">${icon('info',17)}</button></div>
        <div class="goal-number"><span>累计已背</span> <strong id="known-count">${fmt(t.count)}</strong> <span>/ 6,000 词</span><b>${percent(t)}</b></div>
        ${fill(t)}
        <div class="goal-follow"><span>${note(t)}</span><span>自测拼对 <b id="tested-count">${fmt(t.confirmed.size)}</b> 词</span></div>
      </div>
      <div class="level-map">
        <div class="row-between"><h3>词量里程碑</h3><a class="text-link" href="${href('wordbook')}">${icon('book',17)}我的词库</a></div>
        <ol class="level-list">${levels.map(([name,n],i)=>{
          const ratio=Math.max(0,Math.min(1,(t.count-(levels[i-1]?.[1]||0))/(n-(levels[i-1]?.[1]||0))));
          return `<li class="${t.count>=n?'reached':''} ${name==='N2'?'aim':''} ${name===t.next?.[0]?'upcoming':''}" style="--segment:${ratio*100}%" aria-label="${name} 约 ${n} 词，${t.count>=n?'已达到参考量':'还差 '+(n-t.count)+' 词'}"><i>${t.count>=n?icon('check',14):name==='N2'?icon('flag',14):''}</i><b>${name}</b><small>${fmt(n)}</small></li>`;
        }).join('')}</ol>
        <p class="level-caption">${level(t)}<span>词量仅供备考参考</span></p>
      </div>
      ${t.unresolved?`<p class="legacy-note">有 ${t.unresolved} 天的旧记录缺少单词明细，暂未计入累计词量。</p>`:''}
    </section>`;
  }
  actions.explainGoal=()=>popup('词量参考与统计说明',`<div class="goal-explain">
    <h3>哪些单词会计入进度？</h3>
    <p>在每日词卡点「记住了」就计入累计词数。每个词只计一次。改成「待复习」后会先扣除，重新记住就能加回来。「自测拼对」统计这些词中，至少在拼写自测中答对过一次的词。</p>
    <h3>为什么 N2 目标是 6,000 词？</h3>
    <p>参考学习资料中 N5 约 800 词、N4 约 1,500 词、N3 约 3,500 词、N2 约 6,000 词、N1 约 10,000 词。数字按各阶段累计，进度条以 N2 为目标。</p>
    <p>JLPT 没有公布固定的分级词表。达到参考词量并不代表已达到考试等级，备考时也要练习语法、阅读和听力。</p>
    <p>${AsahiAccount.id?'已开启云同步。新设备输入同一份同步码即可继续学习。':'当前进度保存在本机。开启云同步后，在其他设备上输入同一份同步码即可继续学习。'}</p>
    <button class="text-link" data-act="cloudPanel">${icon('cloud',17)} 管理云同步</button>
    <a href="https://www.uec-jp.com/common/images/course_suppliers05b.pdf#page=1" target="_blank" rel="noopener noreferrer">参考词量表 ${icon('newtab',14)}</a>
    <a href="https://www.jlpt.jp/e/reference/pdf/guidebook_s_e.pdf#page=10" target="_blank" rel="noopener noreferrer">JLPT 官方说明 ${icon('newtab',14)}</a>
    <a href="assets/word-sources.txt" target="_blank" rel="noopener">拓展词库来源 ${icon('newtab',14)}</a></div>`);
  // Large additions load only when a deck actually needs them, or on explicit browsing.
  let inflight;
  async function extended(){
    if(words.length===capacity)return;
    if(inflight)return inflight;
    inflight=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='assets/wordbank-v1.js';
      script.onload=()=>{
        script.remove();
        const data=globalThis.AsahiExtended;
        if(!data||data.length!==capacity-original){reject(Error('Word list incomplete'));return;}
        const all=data.map(([term,kana,zh,pos,tag],i)=>({term,kana,zh,pos:pos||'词汇',topic:tag?tag+' 参考词':'日语拓展',id:original+i}));
        words.push(...all);
        delete globalThis.AsahiExtended;
        resolve();
      };
      script.onerror=()=>{script.remove();reject(Error('Cannot fetch word list'));};
      document.head.append(script);
    }).finally(()=>{inflight=null;});
    return inflight;
  }
  let bookFilter='learned', bookQuery='', bookPage=0, currentBookRoute='';
  function ready(){
    const route=state.current;
    if(route==='wordbook' && currentBookRoute!=='wordbook'){bookFilter='learned';bookQuery='';bookPage=0;}
    currentBookRoute=route;
    if(words.length===capacity)return true;
    let ids;
    if(['words','study','spell'].includes(route))ids=state.deck;
    if(route==='collection')ids=state.saved.words;
    if(route==='review'){
      const key=state.args[0],record=state.history[key];
      if(record&&/^\d{4}-\d\d-\d\d$/.test(key))ids=C.wordIds(C.elapsed(state.start,key),AsahiProgress.sizeFor(record));
    }
    if(route==='wordbook')ids=bookFilter==='all'?[original]:[...total().known];
    if(!ids?.some(id=>id>=original))return true;
    main.innerHTML=`<section class="panel empty-state" role="status">${A.sprite('bluebook')}正在载入拓展词库…<br><a href="${href('home')}" class="btn soft sm">先回首页</a></section>`;
    const pending=main.firstElementChild;
    // Loading a deck must not dismiss a pairing code or another open dialog.
    extended().then(()=>{if(pending.isConnected)A.render(false,true);},()=>{
      if(pending.isConnected)pending.innerHTML=`拓展词库暂时没有加载成功，学习记录已保留。<br><button class="btn soft sm" data-act="retryWords">重新加载</button> <a class="btn neutral sm" href="${href('home')}">返回首页</a>`;
    });
    return false;
  }
  actions.retryWords=()=>A.render(false);
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCodePoint(c.codePointAt(0)-96));
  function bookList(){
    const out=main.querySelector('#wordbook-list');
    if(!out)return;
    const t=total(), q=norm(bookQuery), size=20;
    const selected=bookFilter==='all'?words.map(w=>w.id):[...t.known].reverse().filter(id=>bookFilter==='learned'||t.confirmed.has(id)===(bookFilter==='passed'));
    const items=selected.filter(id=>{
      if(!words[id])return false;
      if(!q)return true;
      const w=words[id];
      return [w.term,w.kana,A.vocab.title(w),w.zh,w.topic].some(s=>norm(s).includes(q));
    });
    const pages=Math.max(1,Math.ceil(items.length/size));
    bookPage=Math.max(0,Math.min(pages-1,bookPage));
    const buttons=`<div class="book-pages"><span>共 ${fmt(items.length)} 词</span>
      ${pages>1?`<button class="icon-btn" aria-label="上一页" data-act="pageWords" data-delta="-1" ${bookPage?'':'disabled'}>${icon('prev',19)}</button>
      <label><input type="number" min="1" max="${pages}" aria-label="输入页码" value="${bookPage+1}"> / ${pages}</label>
      <button class="icon-btn" aria-label="下一页" data-act="pageWords" data-delta="1" ${bookPage+1<pages?'':'disabled'}>${icon('next',19)}</button>`:''}</div>`;
    const tile=id=>{
      const w=words[id];
      const desc=t.confirmed.has(id)?'已拼对':t.known.has(id)?'已背':w.topic;
      return `<article class="book-row">
        <button class="book-word" data-act="wordDetail" data-id="${id}" data-local="${state.deck.includes(id)}">
          <span><b lang="ja">${esc(A.vocab.title(w))}</b><span lang="ja">${esc(w.kana)}</span></span>
          <span>${esc(w.zh)}</span>
          <small class="${t.known.has(id)?'done':''}">${esc(desc)}</small>
        </button>
        <div class="tools">${A.speaker(w.kana,'朗读 '+w.term)}${A.keep('words',id)}</div></article>`;
    };
    out.innerHTML=buttons+(items.length?`<div class="panel book-rows">${items.slice(bookPage*size,(bookPage+1)*size).map(tile).join('')}</div>`:
      `<div class="panel empty-state">${A.sprite('bluebook')}${q?'没有匹配的词，试试其他假名、汉字或中文释义。':bookFilter==='passed'?'完成今日单词学习后，进入拼写自测。':bookFilter==='pending'?'已背单词中没有待自测的词。':'记住的词会出现在这里。'}<br><a class="btn soft sm" href="${href('words')}">去每日单词</a></div>`);
    const num=out.querySelector('input');
    num?.addEventListener('change',()=>{bookPage=(Math.floor(+num.value)||1)-1;bookList();});
    num?.addEventListener('keydown',e=>{if(e.key==='Enter')num.blur();});
  }
  views.wordbook=()=>{
    const t=total();
    main.innerHTML=`${pageHeading('bluebook','我的词库','查看已背和拼对的词，或在全部词库中查找。',`<a class="btn soft" href="${href('words')}">今日词表</a>`)}
      <div class="book-controls"><div class="tabs" aria-label="词库范围">
        ${[['learned','已背',t.count],['passed','已拼对',t.confirmed.size],['pending','待自测',t.count-t.confirmed.size],['all','全部',capacity]].map(([k,v,n])=>`<button data-act="bookFilter" data-name="${k}" aria-pressed="${bookFilter===k}">${v} <span>${fmt(n)}</span></button>`).join('')}
      </div><label class="search">${icon('search',18)}<input id="book-search" type="search" value="${esc(bookQuery)}" placeholder="汉字、假名或中文" aria-label="搜索词库"></label></div>
      <div id="wordbook-list"></div><div class="book-footer"><button class="text-link" data-act="explainGoal">${icon('info',16)}词量参考与词库来源</button></div>`;
    main.querySelector('#book-search').addEventListener('input',e=>{bookQuery=e.target.value;bookPage=0;bookList();});
    bookList();
  };
  actions.bookFilter=el=>{bookFilter=el.dataset.name;bookPage=0;A.render(false);};
  actions.pageWords=el=>{bookPage+=Number(el.dataset.delta);bookList();};
  // Older installations stored counts separately from the original dated quiz data.
  // Recover precise IDs before adding them. A partial day cannot be inferred from a count.
  async function migrate(){
    const old=Object.entries(state.history).filter(([key,rec])=>/^\d{4}-\d\d-\d\d$/.test(key)&&!Array.isArray(rec.known));
    if(!old.length)return;
    const updates=[];
    for(const [key,rec] of old){
      const deck=C.wordIds(C.elapsed(state.start,key),original);
      let day=get('d'+key,null);
      if(!day&&rec.learned)try{day=await AsahiArchive.read(key);}catch{}
      if(!day&&rec.learned===20) day={...C.blankDay(),learned:deck};
      if(!day&&rec.learned)continue;
      const {bank,known,again,passed}=AsahiProgress.record(day||C.blankDay(),deck,original);
      updates.push([key,{bank,known,again,passed}]);
    }
    const log=get('history',{});let changed=false;
    for(const [key,r] of updates)if(log[key]&&!Array.isArray(log[key].known)){
      Object.assign(log[key],r);changed=true;
    }
    if(!changed)return;
    state.history=log;put('history',log);
    if(state.current==='wordbook')A.render(false);
    else {
      for(const el of document.querySelectorAll('[data-progress]'))el.outerHTML=({small,home,panel})[el.dataset.progress]();
      for(const el of document.querySelectorAll('[data-known]'))el.textContent=fmt(total().count);
    }
  }
  A.tracker={total,small,home,panel,ready};
  migrate();
})();
