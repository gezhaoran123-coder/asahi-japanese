(() => {
  'use strict';
  const {C,words,quotes,main,modal,state,views,actions,esc,notify,get,save,href,go,dateText,speaker,keep,sprite,progress,rich,popup,pageHeading,stopVoice} = A;
  const day=()=>state.day;
  let wordsFilter='all', collectionTab='words';
  const isKnown=id=>day().learned.includes(id);
  const reviewing=id=>day().again.includes(id);
  const deckIndex=id=>state.deck.indexOf(id);
  const title = w => AsahiSpellings[w.term] || w.term;
  const soundRoman = w => ({'は':'wa','へ':'e','を':'o'})[w.term] || AsahiSpellCore.romaji(w);
  function wordArt(w) {
    const label=title(w);
    const reading=w.kana.replace(/[ァ-ヶ]/g,c=>String.fromCodePoint(c.codePointAt(0)-96));
    const roman=soundRoman(w);
    return `<div class="word-main ${label.length>6?'long-term':''}" lang="ja">${label}</div>
      <div class="reading">${reading!==label?`<span lang="ja">${reading}</span>`:''}<span lang="en" class="roman">${roman}</span></div>`;
  }
  function spellingAction() {
    const run=day().spelling;
    if(!run) return '开始自测';
    return run.queue.length?'继续自测':'查看成绩';
  }
  function meaning(w) {
    return `<div class="gloss"><span class="pos">${w.pos}</span><span>${w.zh}</span></div>`;
  }
  function example(w) {
    if(!w.example) return '';
    return `<div class="example"><div class="row-between"><span lang="ja">${w.example}</span>${speaker(w.example,'朗读例句')}</div><p>${w.translation}</p></div>`;
  }
  function wordTools(w) {
    return `<div class="tools">${speaker(w.kana,'朗读 '+w.term)}${keep('words',w.id)}</div>`;
  }
  function wordTile(w,local=true) {
    const known=local&&isKnown(w.id), again=local&&reviewing(w.id);
    return `<article class="word-tile panel ${known?'learned':''}">
      <div class="row-between"><span class="word-state ${known?'knew':again?'repeat':''}">${known?icon('checkCircle',16)+' 已记住':again?icon('repeat',15)+' 待复习':w.topic}</span>${wordTools(w)}</div>
      <button class="word-entry" data-act="wordDetail" data-id="${w.id}" data-local="${local}" aria-label="查看 ${w.term} 的释义${w.example?'和例句':''}">
        ${wordArt(w)}${meaning(w)}
      </button>
    </article>`;
  }
  function deckTools() {
    return `<div class="list-toolbar row-between">
      <div class="tabs" aria-label="单词学习状态">
        ${[['all','全部',20],['again','待复习',day().again.length],['learned','已记住',day().learned.length]].map(([id,title,n])=>`<button data-act="wordFilter" data-filter="${id}" aria-pressed="${id===wordsFilter}">${title} <span>${n}</span></button>`).join('')}
      </div>
      <span class="minor deck-date">${dateText(state.today)} · 今日词表</span>
    </div>`;
  }
  function list() {
    let ids=state.deck;
    if(wordsFilter==='again') ids=ids.filter(reviewing);
    if(wordsFilter==='learned') ids=ids.filter(isKnown);
    const empty=wordsFilter==='learned'?'还没有记住的单词，先试试第一张词卡吧。':'目前没有待复习的单词。';
    const done=day().learned.length===20, spell=day().spelling;
    const score=spell?20-spell.queue.length:0;
    const spellHint=!done?'记住全部 20 个词后解锁':!spell?'键盘拼写，错词会再次出现':score===20?'本轮 20 个单词全部拼对！':`已拼对 ${score} / 20 个词`;
    main.innerHTML=`${pageHeading('apple','每日高频单词','每天 20 个词，点按词卡查看详情和发音。',`<a href="${href('collection')}" class="btn soft">${icon('saved',18)}我的收藏</a>`)}
      ${A.tracker.panel()}
      <div class="word-tasks">
        <section class="panel deck-banner">
          <div class="grow">
            <h2>${done?'今日单词已记完':'今日学习进度'}</h2>
            <div class="deck-progress">${progress(day().learned.length,20,'已记住的单词')}<span><strong>${day().learned.length}</strong> / 20 词</span></div>
          </div>
          ${done?`<span class="memory-done">${icon('checkCircle',24)}已完成</span>`:`<a href="${href('study')}" class="btn">${day().learned.length||day().again.length?'继续学习':'开始学习'}</a>`}
        </section>
        <section class="panel spell-banner ${done?'unlocked':''}">
          <div class="grow"><h2>${icon('type',22)}单词自测</h2><p>${spellHint}</p></div>
          ${done?`<a class="btn orange" href="${href('spell')}">${spellingAction()}</a>`:`<span class="locked">${icon('lock',16)}待解锁</span>`}
        </section>
      </div>
      ${deckTools()}
      ${ids.length?`<section class="word-grid">${ids.map(id=>wordTile(words[id])).join('')}</section>`:`<div class="panel empty-state">${sprite('bluebook')}${empty}<br><button class="btn soft sm" data-act="wordFilter" data-filter="all">查看全部</button></div>`}`;
  }
  function setLearned(id,kind) {
    if(!state.deck.includes(id)) return;
    const d=day();
    d.learned=d.learned.filter(x=>x!==id);
    d.again=d.again.filter(x=>x!==id);
    if(kind==='learned') d.learned.push(id);
    if(kind==='again') d.again.push(id);
    const remaining = state.deck.filter(item=>!isKnown(item)&&!reviewing(item)).concat(d.again);
    const nextId = remaining.find(item=>item!==id) ?? remaining[0];
    d.cursor = nextId===undefined?0:deckIndex(nextId);
    return save('words');
  }
  actions.wordDetail=el=>{
    const w=words[+el.dataset.id];
    const local=el.dataset.local==='true' && state.deck.includes(w.id);
    popup('单词详情',`<div class="detail-body">
        <div class="detail-term">${wordArt(w)}${wordTools(w)}</div>${meaning(w)}${example(w)}
        ${local?`<div class="modal-buttons">
          <button class="btn warm" data-act="setWord" data-id="${w.id}" data-kind="again">${icon('repeat',17)}待复习</button>
          <button class="btn" data-act="setWord" data-id="${w.id}" data-kind="learned">${icon('check',18)}记住了</button>
        </div>`:''}
      </div>`);
  };
  actions.setWord=el=>{
    const {id,kind}=el.dataset;
    if(!setLearned(+id,kind)) return;
    modal.close();
    if(state.current==='words') list();
    else if(state.current==='collection') views.collection();
    else if(state.current==='wordbook') views.wordbook();
    notify(kind==='again'?'已加入待复习':'已标记为记住');
  };
  actions.wordFilter=el=>{wordsFilter=el.dataset.filter;list();};
  views.words=()=>{wordsFilter='all';list();};
  function studyCard() {
    const d=day();
    if(d.learned.length===20) {
      main.innerHTML=`<div class="panel finished"><div class="celebrate">${sprite('shiba')}</div><h1>今天的 20 个词都记住啦！</h1>
        <p>单词自测已解锁。用键盘拼写，错词会在后面再次出现。</p>
        ${A.tracker.small()}
        <div class="modal-buttons"><a class="btn soft" href="${href('words')}">查看今日单词</a><a class="btn" href="${href('spell')}">${spellingAction()}</a></div></div>`;
      return;
    }
    if(isKnown(state.deck[d.cursor])) d.cursor=state.deck.findIndex(id=>!isKnown(id));
    const w=words[state.deck[d.cursor]];
    main.innerHTML=`<div class="study-wrap">
      <div class="study-head row-between"><h1>单词学习</h1><a class="text-link" href="${href('words')}">${icon('list',19)}今日词表</a></div>
      <div class="study-progress">${progress(d.learned.length,20,'已记住')}<span>已记住 <b>${d.learned.length}</b> / 20</span></div>
      <article class="flashcard panel">
        <div class="row-between"><span class="category-label">${reviewing(w.id)?'待复习':w.topic}</span>${wordTools(w)}</div>
        <div class="flash-face" aria-live="polite">
          ${wordArt(w)}${meaning(w)}
        </div>
        ${example(w)}
      </article>
      <div class="study-actions">
        <button class="btn warm" data-act="rate" data-kind="again">${icon('repeat',19)}再看一次</button>
        <button class="btn" data-act="rate" data-kind="learned">${icon('check',20)}记住了</button>
      </div>
      <p class="minor key-help">空格键听发音　·　数字 1 再看一次　·　数字 2 记住了</p>
      ${A.tracker.small()}
    </div>`;
  }
  actions.rate=el=>{
    const {kind}=el.dataset;
    const id=state.deck[day().cursor];
    stopVoice();
    if(!setLearned(id,kind)) return;
    studyCard();
    if(kind==='again') notify(day().learned.length===19?'只剩这个词了，再看一次吧':'已排到本轮末尾');
  };
  views.study=studyCard;
  document.addEventListener('keydown',e=>{
    if(state.current!=='study'||modal.open||day().learned.length===20||e.metaKey||e.ctrlKey||e.altKey||e.repeat) return;
    if(e.target.closest('input,textarea,select,a')) return;
    if(e.key===' '&&!e.target.closest('button')) {e.preventDefault();main.querySelector('.flashcard .speak')?.click();}
    if(e.key==='1'||e.key==='2') {
      e.preventDefault();main.querySelector(e.key==='1'?'[data-kind="again"]':'[data-kind="learned"]')?.click();
    }
  });
  views.review=()=>{
    const key=state.args[0], entry=state.history[key];
    if(!entry || !/^\d{4}-\d\d-\d\d$/.test(key)) {go('words');return;}
    const ids=C.wordIds(C.elapsed(state.start,key),AsahiProgress.sizeFor(entry));

    main.innerHTML=`${pageHeading('apple','往日词表',dateText(key,true)+' · 当天记住 '+entry.learned+' 个词',`<a class="btn soft" href="${href('words')}">今日词表</a>`)}
      <div class="word-grid">${ids.map(id=>wordTile(words[id],false)).join('')}</div>`;
  };
  views.collection=()=>{

    const items=state.saved[collectionTab], isWords=collectionTab==='words';
    main.innerHTML=`${pageHeading('bluebook','我的收藏','这里保存了你标记的单词和每日一句。',`<a class="btn soft" href="${href('words')}">今日词表</a>`)}
      <div class="tabs saved-tabs"><button data-act="savedTab" data-tab="words" aria-pressed="${isWords}">单词 ${state.saved.words.length}</button><button data-act="savedTab" data-tab="quotes" aria-pressed="${!isWords}">句子 ${state.saved.quotes.length}</button></div>
      ${items.length?`<div class="${isWords?'word-grid':'saved-quotes'}">${items.map(id=>{
        if(isWords) return wordTile(words[id],state.deck.includes(id));
        const q=quotes[id];
        return `<article class="panel saved-quote"><div><h3 lang="ja">${rich(q)}</h3><p>${q.zh}</p></div><div class="tools">${speaker(q.plain,'朗读句子')}${keep('quotes',q.id)}</div></article>`;
      }).join('')}</div>`:`<div class="empty-state panel">${sprite('bluebook')}还没有收藏的${isWords?'单词':'句子'}。点击 ${icon('saved',18)} 就可以收进这里。<br><a class="btn soft" href="${href(isWords?'words':'home')}">${isWords?'去学单词':'去看每日一句'}</a></div>`}`;
  };
  A.vocab={wordArt,meaning,title,wordTile,list};
  actions.savedTab=el=>{collectionTab=el.dataset.tab;views.collection();};
})();
