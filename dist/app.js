(() => {
  'use strict';
  const C = AsahiCore, {words, quotes} = AsahiWords;
  const main = document.querySelector('#main');
  const header = document.querySelector('#header');
  const modal = document.querySelector('#modal');
  const toast = document.querySelector('#toast');
  const isChart = document.body.dataset.page === 'kana';
  const actions = {}, views = {}, cleanups = [];
  const prefix = globalThis.AsahiAccount?.root || 'asahi-v1:';
  const memory = new Map();
  let toastTimer;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function notify(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2900);
  }
  function get(key,fallback) {
    if (memory.has(key)) return memory.get(key);
    try {
      const raw = localStorage.getItem(prefix+key);
      if (raw !== null) return JSON.parse(raw);
    } catch { document.querySelector('#storageNote').hidden = false; }
    return fallback;
  }
  let recovering = false;
  async function recoverSpace() {
    if (recovering || !(await AsahiArchive.compact(C.dateKey(),true))) return;
    recovering=true;
    try {
      for (const [key,data] of memory.entries()) {
        localStorage.setItem(prefix+key,JSON.stringify(data));
        memory.delete(key);
      }
      if(!memory.size) document.querySelector('#storageNote').hidden=true;
    } catch { /* Draft remains in this tab and the storage notice stays visible. */ }
    finally{ recovering=false; }
  }
  function put(key,data) {
    const shared=AsahiAccount.id&&globalThis.AsahiLink&&['saved','listening','write-v1'].includes(key);
    const old=shared?get(key,null):null;
    try {
      localStorage.setItem(prefix+key,JSON.stringify(data));
      memory.delete(key);
    } catch {
      memory.set(key,data);
      recoverSpace();
      document.querySelector('#storageNote').hidden = false;
    }
    if(shared)AsahiLink.shared(key,old,data);
  }
  function newState() {
    const today = C.dateKey();
    let start = get('start',today);
    if (!/^\d{4}-\d\d-\d\d$/.test(start) || start > today) start = today;
    put('start',start);
    const offset = C.elapsed(start,today);
    const day = get('d'+today,C.blankDay());
    const saved = get('saved',{words:[],quotes:[]});
    const history = get('history',{});
    const bankSize=AsahiProgress.sizeFor(history[today],day);
    return {today, start, offset, day, saved, history, bankSize, deck:C.wordIds(offset,bankSize),
      quote:quotes[offset%quotes.length], method:get('method','draw'), current:'', args:[]};
  }
  const state = newState();
  AsahiArchive.compact(state.today);
  function refreshDay() {
    if (state.today !== C.dateKey()) {
      Object.assign(state,newState());
      AsahiArchive.compact(state.today);
      if (modal.open) modal.close();
      render();
      notify('新的一天开始了，学习任务已更新');
      return true;
    }
    return false;
  }
  function save(area = 'quiz') {
    if (refreshDay()) return false;
    const {day,today} = state;
    const previous = get('d'+today, null);
    // Merge independent study areas, including a submission made in another tab.
    if (previous) {
      if (area === 'words') day.quiz = previous.quiz;
      else {
        for (const k of ['learned','again','cursor','spelling']) day[k] = previous[k];
        if (previous.quiz.submitted) {
          const marks = day.quiz.marks;
          day.quiz = previous.quiz;
          if (area === 'marks') day.quiz.marks = marks;
          else {
            render(false);
            notify('今天已交卷，已打开答案');
            return false;
          }
        }
      }
    }
    put('d'+today,day);
    const log = state.history = get('history',{});
    const record = AsahiProgress.record(day,state.deck,state.bankSize,log[today]);
    if (record.quiz || record.learned || record.answered || day.again.length || log[today]) {
      log[today] = record;
      put('history',log);
    }
    if(AsahiAccount.id)globalThis.AsahiLink?.day(today,state.deck,state.bankSize,previous,day,area);
    const n = document.querySelector('#streak');
    if (n) n.textContent = streak();
    return true;
  }
  function streak() {
    return C.streak(state.today,new Set(Object.entries(state.history)
      .filter(([,rec]) => rec.quiz || rec.learned === 20).map(([day]) => day)));
  }
  function href(link) {
    if (link === 'kana') return location.protocol === 'file:' ? 'index.html#kana' : 'kana.html';
    return (isChart ? 'index.html' : '') + '#' + link;
  }
  function go(link) {
    if (modal.open) modal.close();
    if (location.hash === '#' + link && !isChart) render();
    else location.href = href(link);
  }
  function dateText(key,year=false) {
    const d = new Date(key+'T12:00:00');
    return (year ? d.getFullYear()+'年' : '') + (d.getMonth()+1)+'月'+d.getDate()+'日';
  }
  function weekday(key) {
    return '星期'+'日一二三四五六'[new Date(key+'T12:00:00').getDay()];
  }
  function speaker(text, title = '播放发音', extra = '') {
    return `<button class="icon-btn speak ${extra}" data-act="say" data-say="${esc(text)}" aria-label="${esc(title)}" title="${esc(title)}">${icon('sound',20)}</button>`;
  }
  function keep(kind, id) {
    const on = state.saved[kind].includes(id);
    const title = (on ? '取消收藏' : '收藏')+(kind === 'words'?'单词':'句子');
    return `<button class="icon-btn collect ${on?'on':''}" data-act="saveItem" data-kind="${kind}" data-id="${id}" aria-pressed="${on}" aria-label="${title}" title="${title}">${icon('saved',20)}</button>`;
  }
  function sprite(type) { return `<span aria-hidden="true" class="sprite ${type}"></span>`; }
  function progress(n,all,desc) {
    return `<div class="meter" role="progressbar" aria-label="${esc(desc)}" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${n}"><i style="width:${Math.min(100,n/all*100)}%"></i></div>`;
  }
  function rich(q) { return q.rich.replace(/([一-龯々]+)\[([^\]]+)\]/g,'<ruby>$1<rt>$2</rt></ruby>'); }
  function popup(title,body,extra='') {
    modal.className = extra;
    modal.innerHTML = `<div class="modal-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" aria-label="关闭" data-act="close">${icon('close',22)}</button></div>${body}`;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function pageHeading(spriteId,title,subtitle,actions='') {
    return `<div class="page-head">${sprite(spriteId)}<div class="grow"><h1>${title}</h1><p>${subtitle}</p></div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</div>`;
  }
  function currentRoute() {
    const [name,...args] = location.hash.slice(1).split('/');
    return {name:isChart?'kana':(name in views && Object.hasOwn(views,name)?name:'home'),args};
  }
  const nav = [
    ['home','home','学习首页'],['kana','grid','五十音图'],['quiz','test','每日测试'],['words','book','每日单词'],['listen','headphones','每日听读'],['write','pencil','中译日']
  ];
  function renderHeader() {
    const active = ({report:'quiz',study:'words',spell:'words',review:'words',collection:'words',wordbook:'words'})[state.current] || state.current;
    const title = nav.find(([id])=>id===active)?.[2] || '学习首页';
    document.title = title+' · 朝日小屋';
    header.innerHTML = `<div class="wrap nav-wrap">
      <a class="logo" href="${href('home')}" aria-label="朝日小屋首页"><img src="assets/asahi.svg" alt="" width="44" height="42"><span>朝日小屋</span></a>
      <nav aria-label="学习导航">${nav.map(([link,ic,label])=>`<a href="${href(link)}" ${active===link?'aria-current="page"':''}>${icon(ic,19)}<span>${label}</span></a>`).join('')}</nav>
      <div class="user-tools">
        <button class="cloud-badge" data-act="cloudPanel" aria-label="云同步" title="云同步">${icon('cloud',19)}<span>云同步</span></button>
        <button class="profile" data-act="profile" aria-label="学习记录和收藏" title="学习记录和收藏"><span class="streak">${icon('flame',21)}<span>连续 <b id="streak">${streak()}</b> 天</span></span><span class="avatar">${sprite('shiba')}</span></button>
      </div>
    </div>`;
    globalThis.AsahiLink?.paint();
  }
  function render(top=true,retainModal=false) {
    while (cleanups.length) cleanups.pop()();
    if (modal.open&&!retainModal) modal.close();
    stopVoice();
    const route = currentRoute();
    state.current = route.name;
    state.args = route.args;
    renderHeader();
    main.className = 'wrap view-'+state.current;
    if(A.tracker.ready()) views[state.current]();
    if (top) window.scrollTo({top:0,behavior:'instant'});
  }
  const synth = window.speechSynthesis;
  let activeVoice = null;
  function stopVoice() {
    if (!activeVoice) return;
    activeVoice.element?.classList.remove('speaking');
    activeVoice = null;
    synth?.cancel();
  }
  function say(text,element) {
    const same = activeVoice && activeVoice.element === element;
    stopVoice();
    if (same) return;
    if (!synth || !window.SpeechSynthesisUtterance) {
      notify('这个浏览器不支持朗读，请使用带日语语音的浏览器');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    const voices = synth.getVoices().filter(v => /^ja\b/i.test(v.lang.replaceAll('_','-')));
    const voice = voices.find(v=>v.localService) || voices[0];
    if (voice) utterance.voice = voice;
    utterance.rate = text.length === 1 ? 0.75 : 0.88;
    activeVoice = {element,utterance};
    element.classList.add('speaking');
    function complete(failed) {
      if (activeVoice?.utterance !== utterance) return;
      element.classList.remove('speaking');
      activeVoice = null;
      if (failed) notify('未能播放日语，请检查设备的日语朗读语音');
    }
    utterance.onend = () => complete(false);
    utterance.onerror = () => complete(true);
    try { synth.speak(utterance); } catch { complete(true); }
    setTimeout(()=>complete(false), 12000);
  }
  synth?.getVoices();
  actions.say = el => say(el.dataset.say,el);
  actions.close = () => modal.close();
  modal.addEventListener('close', stopVoice);
  modal.addEventListener('click',e=>{
    if (e.target !== modal) return;
    const b = modal.getBoundingClientRect();
    if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) modal.close();
  });
  actions.saveItem = el => {
    const {kind,id} = el.dataset;
    state.saved = get('saved',state.saved);
    const list = state.saved[kind];
    const at = list.indexOf(+id);
    if (at>=0) list.splice(at,1); else list.unshift(+id);
    put('saved',state.saved);
    document.querySelectorAll(`[data-act="saveItem"][data-kind="${kind}"][data-id="${id}"]`).forEach(b=>b.outerHTML=keep(kind,+id));
    notify(at>=0 ? '已取消收藏' : '已加入我的收藏');
    if (state.current==='collection') views.collection();
  };
  actions.go = el => go(el.dataset.goto);
  actions.print = () => window.print();
  actions.profile = () => {
    const n = streak();
    const entries = Object.entries(state.history).sort(([a],[b])=>b.localeCompare(a));
    const records = entries.filter(([,r])=>r.quiz || r.learned===20);
    const week = Array.from({length:7},(_,i)=>C.shiftDate(state.today,i-6));
    popup('学习记录',`
      <div class="stats"><div><strong>${n}</strong>连续天数</div><div><strong>${records.length}</strong>累计天数</div><div><strong data-known>${A.tracker.total().count}</strong>累计已背词数</div></div>
      ${A.tracker.small()}
      <div class="days">${week.map(key=>{
        const r=state.history[key], done=r?.quiz || r?.learned===20;
        return `<div class="${key===state.today?'today':''}"><small>${key===state.today?'今天':weekday(key).slice(-1)}</small><span class="${done?'done':''}">${done?icon('check',19):Number(key.slice(-2))}</span></div>`;
      }).join('')}</div>
      <p class="minor">完成当天任一任务即可打卡。${AsahiAccount.zone?'所有已配对设备按同一时区换日。':'学习日按本地日期更新。'}</p>
      <button class="cloud-profile" data-act="cloudPanel">${icon('cloud',21)}<span><b>云同步</b><small>${AsahiAccount.id?'在新设备上继续学习':'在手机和电脑上同步学习记录'}</small></span><strong data-cloud-label>${AsahiAccount.id?'已连接':'开启'}</strong></button>
      <button class="line-link" data-act="go" data-goto="collection">${icon('saved')} 我的收藏 <span>${state.saved.words.length} 词 · ${state.saved.quotes.length} 句</span></button>
      ${entries.length?`<h3 class="history-title">学习足迹</h3><div class="history-list">${entries.map(([day,r])=>`<div><span>${day===state.today?'今天':dateText(day,day.slice(0,4)!==state.today.slice(0,4))}</span>${r.quiz?`<button class="text-link" data-act="go" data-goto="report/${day}">测试答案</button>`:`<span class="minor">${r.answered? r.answered+' 题':'未交卷'}</span>`}<button class="text-link" data-act="go" data-goto="${day===state.today?'words':'review/'+day}">单词 ${r.learned}/20</button></div>`).join('')}</div>`:''}
    `,'profile-dialog');
    globalThis.AsahiLink?.paint();
  };

  views.home = () => {
    const {today,day,quote:q} = state;
    const answered = C.countAnswered(day.quiz);
    const quizDone = !!day.quiz.submitted, wordDone = day.learned.length === 20;
    const total = Number(quizDone)+Number(wordDone);
    const greeting = 'おはよう！';
    const spell=day.spelling;
    const wordMessage=wordDone?(spell?.queue.length===0?'今天的 20 个词都拼对了':spell? '已拼对 '+(20-spell.queue.length)+' / 20 个词':'已记住 20 词，来试试拼写吧'):(day.learned.length?'已记住 '+day.learned.length+' / 20 个高频单词':'每天学习 20 个常用词');
    const wordAction=wordDone?(spell?.queue.length===0?'查看成绩':spell?'继续自测':'单词自测'):(day.learned.length||day.again.length?'继续学习':'开始学习');
    const task = (image,title,desc,label,done,link) => `<article class="task ${image} ${done?'complete':''}">
      ${sprite(image)}<div class="grow"><h3>${title}</h3><p>${desc}</p></div>
      <a href="${href(link)}" class="btn ${image==='apple'?'orange':''}">${done?icon('checkCircle',18):''}${label}</a>
    </article>`;
    main.innerHTML = `<section class="hero">
      <div class="hero-inner">
        <div class="date">${icon('calendar',17)}<time datetime="${today}">${dateText(today,true)}</time><i></i>${weekday(today)}</div>
        <h1 lang="ja">${greeting}<svg class="rays" aria-hidden="true" width="39" height="39" viewBox="0 0 39 39" fill="none"><path d="m6 15 4-11m7 18L29 10m-6 21 12-2" stroke="currentColor" stroke-width="4.8" stroke-linecap="round"/></svg></h1>
        <p>${total===2?'今天的学习任务都完成啦，明天见！':'早上好，今天也一起学日语吧！'}</p>
        <div class="morning-actions">
          <a class="btn hero-btn" href="${href('kana')}">${icon('grid',18)}查看五十音图</a>
          <a class="btn hero-listen" href="${href('listen')}">${icon('headphones',19)}听今日短文</a>
        </div>
      </div>
    </section>
    <div class="home-bottom">
      <section class="tasks">
        <div class="section-head"><h2>${icon('sprout',27)}今日任务</h2><div class="task-count"><span>已完成 <strong>${total}</strong> / 2</span>${progress(total,2,'今日任务')}</div></div>
        ${task('notebook','五十音测试',quizDone?'已交卷，可查看平假名与片假名答案':answered?`已写 ${answered} / 104 题 · 进度已保存`:'默写平假名和片假名',quizDone?'查看答案':answered?'继续测试':'开始测试',quizDone,'quiz')}
        ${task('apple','每日高频单词',wordMessage,wordAction,wordDone,wordDone?'spell':'study')}
      </section>
      <section class="quote-card">
        <div class="section-head"><h2>${icon('quote',23)}每日一句</h2><div class="tools">${speaker(q.plain,'朗读每日一句')}${keep('quotes',q.id)}</div></div>
        <div class="quote-body">
          <p lang="ja">${rich(q)}</p><p>${q.zh}</p>
        </div>
      </section>
    </div>
    <div class="path-home">
      ${A.tracker.home()}
      <a class="panel write-start" href="${href('write')}"><span>${icon('pencil',25)}</span><div class="grow"><h3>中译日练习</h3><p>写一句日语，检查语法和用词</p></div>${icon('arrow',21)}</a>
    </div>`;
  };

  // The chart is a separate, bookmarkable page with built-in search.
  let chartTab = 0, script = 'both', query = '', strokeMode=false;
  function drawChart() {
    const list = document.querySelector('#chart-content');
    const term = query.trim().normalize('NFKC').toLowerCase();
    const aliases = {si:'し',ti:'ち',tu:'つ',hu:'ふ',di:'ぢ',du:'づ',zi:'じ',dji:'ぢ',dzu:'づ',sya:'しゃ',syu:'しゅ',syo:'しょ',tya:'ちゃ',tyu:'ちゅ',tyo:'ちょ',zya:'じゃ',zyu:'じゅ',zyo:'じょ'};
    const hits = C.kana.filter(item => item.ro.startsWith(term) || item.h===term || item.k===term || aliases[term]===item.h);
    function cell(item) {
      if (!item) return '<span class="empty-cell" aria-hidden="true"></span>';
      const {h,k,ro,hint} = item;
      const label = ro+(hint?' · '+hint:'');
      return `<button class="kana-cell" data-id="${item.id}" data-act="${strokeMode?'strokes':'say'}" data-say="${h==='を'?'お':k}" title="${strokeMode?'查看笔顺':'听发音'} ${label}" aria-label="${strokeMode?'查看笔顺':'朗读'} ${label}，${h} ${k}">
        <span lang="ja">${script!=='kata'?`<b>${h}</b>`:''}${script!=='hira'?`<em>${k}</em>`:''}</span><small>${label}</small>${icon(strokeMode?'pencil':'sound',15)}</button>`;
    }
    const selected = chartTab===1 ? [1,2] : chartTab===2 ? [3] : [0];
    list.className = 'chart-content '+script;
    list.innerHTML = term ? `<p class="results-count">找到 ${hits.length} 个发音</p>${hits.length?`<div class="search-grid">${hits.map(cell).join('')}</div>`:'<div class="empty-state">没有匹配的假名，试试输入 ka、か 或 カ。</div>'}`
      : selected.map(idx=>{
        const g=C.groups[idx], combo=idx===3;
        return `<section class="kana-section ${combo?'combo':''}">
          ${chartTab===1?`<h3>${g.name}</h3>`:''}
          <div class="kana-row kana-header"><span></span>${(combo?['ya','yu','yo']:['a','i','u','e','o']).map(v=>`<strong>${v}</strong>`).join('')}</div>
          ${g.rows.map(row=>`<div class="kana-row"><div class="row-name">${row.row==='撥'?'拨音':row.row}</div>${row.items.map(cell).join('')}</div>`).join('')}
        </section>`;
      }).join('');
  }
  views.kana = () => {
    main.innerHTML = `${pageHeading('bluebook','五十音图',strokeMode?'点按假名，逐笔查看两种写法。':'点按听发音，支持罗马音或假名搜索。',`<button class="btn soft" data-act="print">${icon('print',18)}打印本页</button>`)}
      <div class="panel chart-panel">
        <div class="chart-toolbar">
          <div class="tabs" aria-label="假名分类">${['清音与拨音','浊音与半浊音','拗音'].map((name,i)=>`<button class="${chartTab===i&&!query?'chosen':''}" data-act="chartTab" data-id="${i}" aria-pressed="${chartTab===i&&!query}">${name}</button>`).join('')}</div>
          <label class="search">${icon('search',18)}<input type="search" id="kana-search" placeholder="搜索罗马音或假名" aria-label="搜索罗马音或假名" value="${esc(query)}"></label>
        </div>
        <div class="chart-controls">
          <div class="seg" aria-label="显示假名">${[['both','对照'],['hira','平假名'],['kata','片假名']].map(([k,t])=>`<button data-act="script" data-name="${k}" aria-pressed="${k===script}">${t}</button>`).join('')}</div>
          <div class="chart-options"><div class="legend"><span><i></i>平假名</span><span><i></i>片假名</span></div><button class="ink-mode" role="switch" data-act="inkMode" aria-checked="${strokeMode}">笔顺演示<i></i></button></div>
        </div>
        <div id="chart-content"></div>
        <p class="chart-note">${icon('info',18)}<span>「を」通常读作 o，这里用 wo 区分。「じ / ぢ」和「ず / づ」分别同音，表中以 z 行和 d 行区分。拗音的第二个假名要写小一些。</span></p>
      </div>`;
    drawChart();
    const search = document.querySelector('#kana-search');
    search.addEventListener('input',()=>{
      query = search.value;
      document.querySelectorAll('[data-act="chartTab"]').forEach((b,i)=>{
        const on = !query.trim() && chartTab===i;
        b.classList.toggle('chosen',on);
        b.setAttribute('aria-pressed',on);
      });
      drawChart();
    });
  };
  actions.inkMode = () => { strokeMode=!strokeMode; views.kana(); document.querySelector('.ink-mode').focus({preventScroll:true}); };
  actions.chartTab = el => { chartTab=+el.dataset.id; query=''; views.kana(); };
  actions.script = el => { script=el.dataset.name; views.kana(); };

  document.addEventListener('click',e=>{
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || refreshDay()) return;
    actions[el.dataset.act]?.(el,e);
  });
  document.querySelector('.skip').addEventListener('click', e=>{e.preventDefault();main.focus();});
  window.addEventListener('hashchange',()=>{ if(!refreshDay()) render(); });
  window.addEventListener('pagehide',stopVoice);
  function sync() {
    if (refreshDay()) return;
    const next = newState();
    const changed = ['day','saved','history'].some(k=> JSON.stringify(next[k])!==JSON.stringify(state[k]));
    if (!changed && state.start===next.start) return;
    const {current,args}=state;
    const sameQuiz=JSON.stringify(state.day.quiz)===JSON.stringify(next.day.quiz);
    const sameRound=JSON.stringify(state.day.spelling)===JSON.stringify(next.day.spelling);
    const sameDeck=state.start===next.start&&state.bankSize===next.bankSize;
    if(sameQuiz)next.day.quiz=state.day.quiz;
    if(sameRound)next.day.spelling=state.day.spelling;
    Object.assign(state,next,{current,args});
    const n=document.querySelector('#streak');if(n)n.textContent=streak();
    if(modal.open&&modal.classList.contains('profile-dialog'))actions.profile();
    if(modal.open&&modal.classList.contains('cloud-dialog'))globalThis.AsahiLink?.paint();
    if(['listen','write','kana'].includes(current))return;
    if(current==='quiz'&&sameQuiz)return;
    if(current==='spell'&&sameRound&&sameDeck&&state.day.learned.length===20&&state.day.spelling){
      const pill=main.querySelector('.goal-mini');if(pill)pill.outerHTML=A.tracker.small();
      return;
    }
    const focus=main.contains(document.activeElement)?document.activeElement:null;
    const caret=focus?.tagName==='INPUT'?{id:focus.id,start:focus.selectionStart,end:focus.selectionEnd}:null;
    if(current==='words'&&sameDeck&&A.tracker.ready())A.vocab.list();
    else render(false,true);
    if(caret?.id&&!modal.open){
      const target=document.getElementById(caret.id);
      if(target){target.focus({preventScroll:true});if(caret.start!=null)target.setSelectionRange(caret.start,caret.end);}
    }
  }
  window.addEventListener('pageshow', e=>{if (e.persisted) sync();});
  window.addEventListener('storage',e=>{
    if (e.key===prefix+'d'+state.today || e.key===prefix+'saved' || e.key===prefix+'history' || e.key===prefix+'start') sync();
  });
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) sync(); });
  setInterval(()=>{ if(!document.hidden) refreshDay(); },15000);
  globalThis.A = {C,words,quotes,main,modal,state,views,actions,cleanups,esc,notify,get,put,save,href,go,dateText,weekday,speaker,keep,sprite,progress,rich,popup,pageHeading,render,stopVoice,say,sync};
  document.addEventListener('DOMContentLoaded',()=>render());
})();
