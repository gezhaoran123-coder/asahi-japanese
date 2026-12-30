/* A round ends only after a correct spelling of each of today's 20 words. */
(() => {
  'use strict';
  const {main, views, state, actions, save, cleanups, words, href, speaker, progress, sprite, stopVoice, modal, get, put}=A;
  const {title,wordArt,meaning}=A.vocab;
  const {matches,romaji}=AsahiSpellCore;
  const $ = s=>main.querySelector(s);
  let run=null, prompt, mode=get('spell-mode','copy'), stage='typing';
  let changeTimer, matchTimer, composing=false;
  const cancelTimers=()=>{clearTimeout(changeTimer);clearTimeout(matchTimer);};
  function begin() {
    const round=1+(state.day.spelling?.round || 0);
    // Rotate the starting word for a fresh run, keeping wrong items at the end.
    const offset=(round-1)*7%state.deck.length;
    const queue=state.deck.slice(offset).concat(state.deck.slice(0,offset));
    state.day.spelling={queue, misses:{},round};
    return save('words');
  }
  function finished() {
    cancelTimers();
    stopVoice();
    const mistakes=Object.entries(run.misses).sort((a,b)=>b[1]-a[1]);
    const times=mistakes.reduce((sum,[,n])=>sum+n,0);
    main.innerHTML=`<div class="study-wrap spell-wrap">
      <section class="panel finished spell-finished">
        <div class="celebrate">${sprite('shiba')}</div>
        <h1>20 个单词，全部拼对了！</h1>
        <p>${times?`有 ${mistakes.length} 个词练了不止一次，现在都拼对了。`:'每个词都一次拼对，今天的自测完成了。'}</p>
        <div class="stats"><div><strong>20 / 20</strong>已拼对</div><div><strong>${20-mistakes.length}</strong>一次拼对</div><div><strong>${times}</strong>错词重练次数</div></div>
        ${A.tracker.small()}
        <div class="modal-buttons"><a class="btn soft" href="${href('words')}">回到词表</a><button class="btn" data-act="newRound">再测一次</button></div>
      </section>
      ${mistakes.length?`<section class="panel miss-review"><h2>本轮错词回顾</h2>
      ${mistakes.map(([id,n])=>{
        const w=words[+id];
        return `<div class="mistake-row"><div class="miss-word">${wordArt(w)}</div>${meaning(w)}<span class="minor">错 ${n} 次</span>${speaker(w.kana,'朗读 '+w.term)}</div>`;
      }).join('')}</section>`:''}
    </div>`;
    window.scrollTo({top:0,behavior:'instant'});
  }

  function updateBar() {
    const count=20-run.queue.length;
    if($('.goal-mini')) $('.goal-mini').outerHTML=A.tracker.small();
    $('.study-progress').innerHTML=`${progress(count,20,'已拼对')}<span>已拼对 <b>${count}</b> / 20</span>`;
  }
  function renderPrompt() {
    const w=prompt;
    const copy=mode==='copy', repeat=run.misses[w.id] || 0;
    const isParticle=['は','へ','を'].includes(w.term);
    $('.spell-prompt').innerHTML=`<div class="spell-kicker">
       <span class="category-label ${repeat?'retry':''}">${repeat?icon('repeat',16)+' 错词重练':w.topic}</span>
       ${speaker(w.kana,'听单词发音','word-voice')}
      </div>
      <div class="spell-ask">
        ${copy?`<div class="word-main ${title(w).length>6?'long-term':''}" lang="ja">${title(w)}</div>${meaning(w)}`:`<span class="pos">${w.pos}</span><h2>${w.zh}</h2>`}
      </div>
      ${isParticle?'<small class="particle-tip">助词按写法拼写，读音和写法可能不同。</small>':''}`;
    main.querySelectorAll('[data-act="promptMode"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
  }
  function focusInput() {
    const input=$('#spelling-input');
    input?.focus({preventScroll:true});
  }
  function showQuestion(focus=true) {
    cancelTimers();stopVoice();
    if(state.current!=='spell'||state.day.spelling!==run) return;
    if(!run.queue.length) {finished();return;}
    prompt=words[run.queue[0]];
    stage='typing';composing=false;
    updateBar();
    renderPrompt();
    $('.spell-box').classList.remove('hit','miss');
    $('#spelling-input').value='';
    $('#spelling-input').removeAttribute('aria-invalid');
    $('#spell-response').innerHTML='';
    $('#spell-submit').textContent='确认';
    $('#spell-submit').disabled=false;
    $('#spell-skip').hidden=false;
    $('.spell-help').hidden=false;
    for(const b of main.querySelectorAll('[data-act="promptMode"]'))b.disabled=false;
    if(focus) focusInput();
  }
  function assess(explicit=false,skip=false) {
    clearTimeout(matchTimer);
    if(stage!=='typing' || composing || state.current!=='spell' || modal.open) return;
    const input=$('#spelling-input'), w=prompt;
    if(!input || !w || run!==state.day.spelling || run.queue[0]!==w.id) return;
    const value=input.value.trim();
    if(!value && !skip) {
      if(explicit) {$('#spell-response').textContent='先输入单词，或选择「还不会」。'; focusInput();}
      return;
    }
    const correct=!skip && matches(w,value);
    if(!correct && !explicit) return;
    const stored=get('d'+state.today,null)?.spelling;
    // Ignore stale input if another tab already answered this prompt.
    if(stored && (stored.round!==run.round || stored.queue[0]!==w.id)) {
      state.day.spelling=stored;
      A.render(false);
      return;
    }
    stage=correct?'hit':'miss';
    run.queue.shift();
    if(!correct) {
      run.misses[w.id]=(run.misses[w.id]||0)+1;
      run.queue.push(w.id);
    }
    if(!save('words')) return;
    updateBar();
    stopVoice();
    $('.spell-box').classList.add(stage);
    $('.spell-help').hidden=true;
    $('#spell-skip').hidden=true;
    for(const b of main.querySelectorAll('[data-act="promptMode"]'))b.disabled=true;
    const response=$('#spell-response');
    const keyPrompt=romaji(w);
    const typedReading=w.kana===title(w)?'':w.kana+'　';
    if(correct) {
      response.innerHTML=`<div class="answer-ok">${icon('checkCircle',20)}拼对了<span lang="ja">${typedReading}${keyPrompt}</span></div>`;
      $('#spell-submit').textContent='正确';
      $('#spell-submit').disabled=true;
      changeTimer=setTimeout(()=>showQuestion(),490);
    } else {
      input.setAttribute('aria-invalid','true');
      const next=run.queue.length===1?'再试一次':'下一题';
      $('#spell-submit').textContent=next;
      response.innerHTML=`<div class="answer-retry">
        <strong>${icon('repeat',18)}${run.queue.length===1?'只剩这个词了，再练一次就能完成。':'已放到队尾，稍后再考一次。'}</strong>
        <div><span lang="ja">${title(w)}${w.kana!==title(w)?'　'+w.kana:''}</span><b lang="en">${keyPrompt}</b>${speaker(w.kana,'听正确读音')}</div>
        <span>${w.zh} · 按回车${run.queue.length===1?'重试':'继续'}</span>
      </div>`;
      focusInput();
    }
  }
  function bindForm() {
    const input=$('#spelling-input');
    const onEdit=()=>{
      if(composing || stage!=='typing') return;
      clearTimeout(matchTimer);
      $('#spell-response').textContent='';
      if(matches(prompt,input.value)) matchTimer=setTimeout(()=>assess(),140);
    };
    input.addEventListener('compositionstart',()=>{composing=true;clearTimeout(matchTimer);});
    input.addEventListener('compositionend',()=>{composing=false;onEdit();});
    input.addEventListener('beforeinput',e=>{if(stage!=='typing') e.preventDefault();});
    input.addEventListener('input',e=>{if(!e.isComposing) onEdit();});
    input.addEventListener('keydown',e=>{
      if (e.isComposing || e.keyCode===229 || composing) return;
      if(e.key==='Enter'){
        e.preventDefault();
        if(e.repeat) return;
        if(stage==='miss') showQuestion();
        else if(stage==='typing') assess(true);
      }
    });
    $('#spell-form').addEventListener('submit',e=>{
      e.preventDefault();
      if(composing) return;
      if(stage==='miss') showQuestion();
      else if(stage==='typing') assess(true);
    });
  }

  views.spell=()=>{
    cancelTimers();
    if(!state.deck.every(id=>state.day.learned.includes(id))) {
      main.innerHTML=`<div class="panel finished"><div class="celebrate">${sprite('apple')}</div><h1>先记完今天的单词吧</h1>
        <p>还剩 ${20-state.day.learned.length} 个词。全部记住后，就能开始拼写自测。</p>
        <div class="modal-buttons"><a href="${href('words')}" class="btn soft">查看词表</a><a class="btn" href="${href('study')}">继续学习</a></div></div>`;
      return;
    }
    if(!state.day.spelling && !begin()) return;
    run=state.day.spelling;
    if(!run.queue.length){finished();return;}
    cleanups.push(()=>{cancelTimers();prompt=null;stage='away';});
    main.innerHTML=`<div class="study-wrap spell-wrap">
      <div class="study-head row-between"><h1>单词自测</h1><a class="text-link" href="${href('words')}">${icon('list',19)}今日词表</a></div>
      <div class="study-progress"></div>
      <div class="panel spell-box">
        <div class="seg spell-modes" aria-label="出题方式">
          <button data-act="promptMode" data-mode="copy">看词拼写</button>
          <button data-act="promptMode" data-mode="recall">中文默写</button>
        </div>
        <div class="spell-prompt"></div>
        <form id="spell-form" autocomplete="off">
          <div class="input-bar">
            <input id="spelling-input" type="text" enterkeyhint="done" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="拼写日语单词" placeholder="输入日文、假名或罗马音" aria-describedby="spell-help">
            <button type="submit" id="spell-submit" class="btn">确认</button>
          </div>
          <div id="spell-response" role="status" aria-live="polite"></div>
          <p class="minor spell-help" id="spell-help">拼对自动过题。按回车确认，错词会在后面重考。</p>
          <button type="button" id="spell-skip" class="text-link" data-act="skipSpell">还不会</button>
        </form>
      </div>
      ${A.tracker.small()}
    </div>`;
    bindForm();
    showQuestion();
  };
  actions.newRound=()=>{if(begin())A.render();};
  actions.skipSpell=()=>assess(true,true);
  actions.promptMode=el=>{
    if(stage!=='typing') return;
    mode=el.dataset.mode;
    put('spell-mode',mode);
    renderPrompt();focusInput();
  };
})();
