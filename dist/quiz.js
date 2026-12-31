(() => {
  'use strict';
  const {C,main,state,views,actions,esc,notify,get,put,save,go,dateText,speaker,progress,popup,pageHeading,stopVoice} = A;
  const {kana,groups} = C;
  const total = kana.length;
  const scripts = [['h','平假名'],['k','片假名']];
  const methods = [['draw','pencil','手写'],['type','type','键盘'],['paper','paper','纸上作答']];
  const q = () => state.day.quiz;
  const current = () => kana[q().cursor];
  const $ = s => main.querySelector(s);
  const label = item => item.ro + (item.hint?' · '+item.hint:'');
  const groupName = item => item.id===45 ? '拨音' : groups[item.cat].name;
  let resultFilter='all', reportDay, report, reportRecord;
  const filterNames = {all:'全部',check:'待自评',wrong:'记错',blank:'未作答',right:'正确'};

  function draw(canvas,strokes) {
    if(!canvas) return;
    const ctx=canvas.getContext('2d');
    const scale=canvas.width/255;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!Array.isArray(strokes)) return;
    ctx.save();
    ctx.scale(scale,scale);
    ctx.strokeStyle='#193e3a';
    ctx.lineWidth=7.5;
    ctx.lineCap='round';
    ctx.lineJoin='round';
    for(const stroke of strokes){
      const points = C.decodeStroke(stroke);
      if(!points.length) continue;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      if(points.length===1) ctx.lineTo(points[0][0]+.1,points[0][1]+.1);
      for(let i=1;i<points.length;i++){
        const [x,y]=points[i], [px,py]=points[i-1];
        ctx.quadraticCurveTo(px,py,(x+px)/2,(y+py)/2);
      }
      ctx.lineTo(...points[points.length-1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  function setAnswer(field,value) {
    const test=q(), item=current();
    if (test.submitted) return;
    const pair = test.answers[item.id] ||= {};
    if(C.present(value)) pair[field]=value;
    else delete pair[field];
    if(!C.present(pair.h) && !C.present(pair.k)) delete test.answers[item.id];
    if(save('quiz')) updateAnswered();
  }
  function updateAnswered() {
    const test=q(), item=current();
    const n=C.countAnswered(test);
    if(!$('#n-answered')) return;
    $('#n-answered').textContent=n;
    const bar=$('.quiz-progress .meter');
    bar.setAttribute('aria-valuenow',n);
    bar.firstElementChild.style.width=(n/total*100)+'%';
    const dot=$('.jump.active');
    const pair = test.answers[item.id];
    if(dot) {
      dot.classList.toggle('answered',C.full(pair));
      dot.classList.toggle('partial',!!pair&&!C.full(pair));
      dot.setAttribute('aria-label',label(item)+(C.full(pair)?' 已作答':pair?' 未写完':' 未作答'));
    }
    const group=$('#group-count-'+item.cat);
    if(group) group.textContent=C.countAnswered(test,groups[item.cat].items)+' / '+groups[item.cat].items.length;
    for(const [field] of scripts){
      const box=$('#field-'+field);
      if(!box) continue;
      const has=C.present(pair?.[field]);
      box.classList.toggle('has-ink',has);
      const erase=box.querySelector('[data-act="clearAnswer"]');
      const undo=box.querySelector('[data-act="undoStroke"]');
      if(erase) erase.disabled=!has;
      if(undo) undo.disabled=!Array.isArray(pair?.[field]) || !has;
    }
    const finish=$('#next-question');
    if(finish) {
      const done=n===total || item.id===total-1;
      finish.dataset.act=done?'submitQuiz':'next';
      finish.textContent=done?'交卷看答案':'下一题';
    }
  }

  function initPad(canvas,field,value) {
    let pointer=null, stroke='';
    const strokes=Array.isArray(value)?value.slice():[];
    draw(canvas,strokes);
    const add = e => {
      const rect=canvas.getBoundingClientRect();
      const point=C.encodePoint((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
      if(stroke.slice(-2)!==point && stroke.length<1600) stroke+=point;
    };
    function finish(e) {
      if(pointer===null || e.pointerId!==pointer) return;
      if(e.type==='pointerup') add(e);
      pointer=null;
      if (stroke) strokes.push(stroke);
      stroke='';
      draw(canvas,strokes);
      if(canvas.isConnected) setAnswer(field,strokes.slice());
    }
    canvas.addEventListener('pointerdown',e=>{
      if(pointer!==null || e.button!==0 || !e.isPrimary) return;
      if(strokes.length>=60){ notify('笔画较多，可以先清空这一格再写');return; }
      pointer=e.pointerId;
      canvas.setPointerCapture(pointer);
      e.preventDefault();add(e);
      draw(canvas,[...strokes,stroke]);
    });
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerId!==pointer) return;
      const batch=e.getCoalescedEvents?.();
      if(batch?.length) batch.forEach(add);
      else add(e);
      draw(canvas,[...strokes,stroke]);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,finish);
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
  }
  function fieldBox(item,field,name) {
    const value=q().answers[item.id]?.[field];
    const typing=state.method==='type';
    const hasInk=Array.isArray(value)&&value.length;
    const hasText=typeof value==='string'&&value.length;
    const mismatch=typing?hasInk:hasText;
    const input=typing && !mismatch ? `<input class="kana-input" maxlength="8" lang="ja" inputmode="text" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="${label(item)} 的${name}" data-field="${field}" value="${esc(value)}" enterkeyhint="next">`
      : !typing && !mismatch ? `<canvas width="510" height="510" data-field="${field}" aria-label="${name}手写区，请在这里书写"></canvas>`
      : `<div class="other-entry">${hasInk?`<canvas data-preview="${field}" width="510" height="510"></canvas>`:`<span lang="ja">${esc(value)}</span>`}</div>`;
    return `<div class="entry ${field==='k'?'kata':''}" id="field-${field}">
      <span class="field-label">${name}</span>
      <div class="write-box">${input}</div>
      <div class="field-tools">
      ${mismatch?`<button data-act="clearAnswer" data-field="${field}">${icon('erase',15)}清空重写</button>`:`
        ${!typing?`<button data-field="${field}" data-act="undoStroke">${icon('backspace',16)}撤销</button>`:''}
        <button data-field="${field}" data-act="clearAnswer">${icon('erase',16)}清空</button>`}
      </div>
    </div>`;
  }
  function loadQuestion(focus=false) {
    const item=current();
    const panel=$('#question');
    const typing=state.method==='type';
    panel.innerHTML=`<div class="question-line">
      <span class="category-label">${groupName(item)}</span>
      <span>第 <strong>${item.id+1}</strong> / ${total} 题</span>
    </div>
    <div class="prompt"><span>${item.ro}</span>${speaker(item.h==='を'?'お':item.k,'听发音 '+label(item))}</div>
    ${item.hint ? `<div class="prompt-hint">${item.hint}的浊音</div>`:''}
    <div class="entry-row">${scripts.map(([field,name])=>fieldBox(item,field,name)).join('')}</div>
    <p class="entry-hint minor">${typing?'使用日语输入法填写，按 Enter 切换答题框。':item.cat===3?'两个假名写在同一格，第二个假名要小一些。':'直接在格内书写，交卷后对照答案自评。'}</p>
    <div class="question-buttons">
      <button class="btn neutral" data-act="previous" ${item.id===0?'disabled':''}>上一题</button>
      <button class="text-link" data-act="findBlank">找未答题</button>
      ${item.id===total-1 ? '<button class="btn" id="next-question" data-act="submitQuiz">交卷看答案</button>' : '<button class="btn" id="next-question" data-act="next">下一题</button>'}
    </div>`;
    panel.querySelectorAll('canvas[data-field]').forEach(el=>initPad(el,el.dataset.field,q().answers[item.id]?.[el.dataset.field]));
    panel.querySelectorAll('canvas[data-preview]').forEach(el=>draw(el,q().answers[item.id]?.[el.dataset.preview]));
    const inputs=panel.querySelectorAll('.kana-input');
    inputs.forEach((input,i)=>{
      const commit=()=>setAnswer(input.dataset.field,input.value);
      input.addEventListener('input',e=>{if(!e.isComposing) commit();});
      input.addEventListener('compositionend',commit);
      input.addEventListener('keydown',e=>{
        if(e.key!=='Enter'||e.isComposing||e.keyCode===229) return;
        e.preventDefault();
        if(inputs[i+1]) inputs[i+1].focus();
        else if(item.id<total-1) jump(item.id+1,true);
        else $('#next-question').focus();
      });
    });
    if(typing && focus) inputs[0]?.focus({preventScroll:true});
    const old=$('.jump.active');
    if(old){old.classList.remove('active');old.removeAttribute('aria-current');}
    const active=$('#jump-'+item.id);
    if(active){active.classList.add('active');active.setAttribute('aria-current','step');}
    updateAnswered();
  }
  function answerMap() {
    return `<aside class="panel navigator" id="answer-map">
      <div class="nav-title row-between"><h2>答题卡</h2><span class="minor">点击发音跳题</span></div>
      <div class="jump-scroll">${groups.map(g=>`<section>
        <div class="row-between"><h3>${g.index===0?'清音与拨音':g.name}</h3><small id="group-count-${g.index}">${C.countAnswered(q(),g.items)} / ${g.items.length}</small></div>
        <div class="jump-grid ${g.index===3?'triple':''}">${g.rows.map(row=>row.items.map(item=>{
          if(!item) return '<i></i>';
          const pair=q().answers[item.id], done=C.full(pair);
          return `<button class="jump ${done?'answered':pair?'partial':''}" id="jump-${item.id}" data-act="jump" data-id="${item.id}" aria-label="${label(item)} ${done?'已作答':pair?'未写完':'未作答'}">${item.ro}${item.hint?' <small>'+item.row+'</small>':''}</button>`;
        }).join('')).join('')}</div>
      </section>`).join('')}</div>
      <div class="map-key"><span><i></i>未作答</span><span><i></i>未写完</span><span><i></i>已作答</span></div>
    </aside>`;
  }
  function showCurrent() {
    const el=$('.jump.active');
    if(!el) return;
    const box=$('.jump-scroll');
    const a=el.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(a.bottom>b.bottom-3) box.scrollTop+=a.bottom-b.bottom+12;
    else if(a.top<b.top+3) box.scrollTop+=a.top-b.top-48;
  }
  function jump(index,focus=false,fromMap=false) {
    if(index<0 || index>=total || q().submitted) return;
    stopVoice();
    q().cursor=index;
    if(!save('quiz')) return;
    loadQuestion(focus);
    showCurrent();
    if(fromMap && window.matchMedia('(max-width: 805px)').matches)
      $('#question').scrollIntoView({block:'start',behavior:'instant'});
  }
  function paperSheet() {
    return `<section class="panel paper-sheet">
      <div class="paper-intro row-between"><div><h2>五十音默写练习</h2><p>${dateText(state.today,true)} · 每组左格写平假名，右格写片假名。</p></div><button class="btn soft sm" data-act="print">${icon('print',17)}打印试卷</button></div>
      ${groups.map(g=>`<section class="paper-group"><h3>${g.index===0?'清音与拨音':g.name}</h3><div class="paper-grid">${g.items.map(item=>`<div class="paper-item"><b>${label(item)}</b><div><i></i><i></i></div></div>`).join('')}</div></section>`).join('')}
      <button class="btn" data-act="submitQuiz">已在纸上写好，交卷看答案</button>
    </section>`;
  }
  views.quiz = () => {
    if (q().submitted) { initReport(state.today); return; }
    const paper = state.method==='paper';
    main.innerHTML=`
      ${pageHeading('notebook','五十音测试','每日一次，按罗马音默写两种假名。',`<button data-act="submitQuiz" class="btn">交卷看答案</button>`)}
      <div class="panel quiz-controls">
        <div class="seg" aria-label="书写方式">${methods.map(([key,ic,title])=>`<button aria-pressed="${key===state.method}" data-act="method" data-name="${key}">${icon(ic,17)}${title}</button>`).join('')}</div>
        ${paper?'<span class="minor">共 104 题 · 交卷后自行核对</span>':`<div class="quiz-progress"><span>已写 <b id="n-answered">0</b> / ${total} 题</span>${progress(0,total,'已作答题目')}</div>
        <button class="soft-link mobile-jump" data-act="toMap">答题卡</button>`}
      </div>
      ${paper?paperSheet():`<div class="quiz-layout"><section class="panel question" id="question"></section>${answerMap()}</div>`}`;
    if(!paper){loadQuestion(); showCurrent();}
  };
  actions.toMap = () => $('#answer-map').scrollIntoView({block:'start'});
  actions.previous = () => jump(q().cursor-1);
  actions.next = () => jump(q().cursor+1);
  actions.findBlank = () => {
    for(let i=1;i<=total;i++) {
      const index=(q().cursor+i)%total;
      if(!C.full(q().answers[index])) {jump(index);return;}
    }
    notify('已写完全部题目，可以交卷了');
  };
  actions.method = el => {
    const method=el.dataset.name;
    if(method===state.method) return;
    state.method=method;
    put('method',method);
    views.quiz();
  };
  actions.jump = el => jump(+el.dataset.id,false,true);
  actions.clearAnswer = el => {
    const field=el.dataset.field;
    setAnswer(field,null);
    if(q().submitted) return;
    loadQuestion();
    $('#field-'+field+' input')?.focus({preventScroll:true});
  };
  actions.undoStroke = el => {
    const field=el.dataset.field;
    const strokes=q().answers[q().cursor]?.[field];
    if(Array.isArray(strokes)) {
      setAnswer(field,strokes.slice(0,-1));
      if(!q().submitted) loadQuestion();
    }
  };
  actions.submitQuiz = () => {
    if(q().submitted) return;
    const left=total-C.countAnswered(q());
    const prompt=state.method==='paper'?'请确认已经在纸上写好。交卷后可逐题对照标准答案，标记对错。':
      left?`还有 <b>${left}</b> 题未写完。交卷后能查看全部平假名和片假名答案。`:'全部 104 题都写好啦。交卷后就可以对照答案了。';
    popup('提交今天的测试？',`<p>${prompt}</p><p class="warn">每天只能交卷一次，提交后无法再修改今天的作答。</p>
      <div class="modal-buttons"><button class="btn neutral" data-act="close">继续作答</button><button class="btn" data-act="confirmQuiz">确认交卷</button></div>`);
  };
  actions.confirmQuiz = () => {
    if(q().submitted) return;
    q().paper = state.method==='paper';
    q().submitted=true;
    if(save('quiz')) A.render();
  };

  function resultRow(item) {
    const status=C.grade(item,report);
    const pair=report.answers[item.id] || {};
    const manual=report.paper || Array.isArray(pair.h) || Array.isArray(pair.k);
    return `<article class="answer-row ${status}" id="result-${item.id}">
      <div class="result-sound"><strong>${item.ro}</strong>${item.hint?`<small>${item.hint}</small>`:''}${speaker(item.h==='を'?'お':item.k,'听 '+label(item)+' 的发音')}</div>
      ${scripts.map(([field,title])=>{
        const value=pair[field],model=item[field],ink=Array.isArray(value);
        const answer=ink?`<canvas data-index="${item.id}" data-field="${field}" width="255" height="255" aria-label="你的${title}手写答案"></canvas>`:C.present(value)?esc(value):'–';
        const tone=ink||!C.present(value)?'':C.matches(value,model)?'correct':'incorrect';
        return `<div class="compare ${field}"><span aria-label="你的${title}" class="own ${tone}" lang="ja">${answer}</span><button class="model" lang="ja" data-act="strokes" data-id="${item.id}" title="查看笔顺" aria-label="正确${title} ${model}，查看笔顺">${model}</button></div>`;
      }).join('')}
      <div class="evaluation">${manual?`<div class="mark-tools"><button data-act="mark" data-id="${item.id}" data-status="right" aria-pressed="${status==='right'}" aria-label="${label(item)} 记对了">${icon('check',18)}<span>记对了</span></button><button data-act="mark" data-id="${item.id}" data-status="wrong" aria-pressed="${status==='wrong'}" aria-label="${label(item)} 记错了">${icon('close',18)}<span>记错了</span></button></div>`:`<span class="status ${status}">${filterNames[status]}</span>`}</div>
    </article>`;
  }
  function renderReport() {
    const counts=C.resultCounts(report);
    const manual=report.paper || Object.values(report.answers).some(pair=>Array.isArray(pair.h)||Array.isArray(pair.k));
    const selected=kana.filter(item=>resultFilter==='all'||C.grade(item,report)===resultFilter);
    const hint=manual?'对照原笔迹自评，点按标准答案可查看笔顺。':'两种假名都写对才算正确。点按标准答案可查看笔顺。';
    main.innerHTML=`${pageHeading('notebook','五十音测试答案',dateText(reportDay,true)+' · 已交卷'+(reportDay===state.today?'，明天可再次测试。':''),`<button class="btn soft" data-act="print">${icon('print',18)}打印答案</button>`)}
      <section class="panel report-panel">
      <div class="report-summary">
        <div class="grow"><h2>${report.paper?'纸上作答':'已写 '+C.countAnswered(report)+' / '+total+' 题'}</h2><p>${hint}</p></div>
        <div class="result-numbers">${['right','wrong','check','blank'].map(s=>`<div class="${s}"><b>${counts[s]}</b>${filterNames[s]}</div>`).join('')}</div>
      </div>
      <div class="tabs report-tabs">${['all','wrong','check','blank','right'].filter(s=>s!=='check'||manual).map(s=>`<button data-act="resultFilter" data-filter="${s}" aria-pressed="${resultFilter===s}">${filterNames[s]}</button>`).join('')}</div>
      <div class="answer-row answer-head"><span>发音</span><span>平假名<small>作答 / 答案</small></span><span>片假名<small>作答 / 答案</small></span><span>${manual?'核对':'结果'}</span></div>
      <section>${selected.length?selected.map(resultRow).join(''):`<div class="empty-state">没有「${filterNames[resultFilter]}」的题目。</div>`}</section>
      <div class="report-end"><a href="${A.href('home')}" class="btn soft">回到首页</a><button class="btn" data-act="backTop">回到顶部</button></div>
      </section>`;
    main.querySelectorAll('[data-index]').forEach(el=>draw(el,report.answers[el.dataset.index][el.dataset.field]));
  }
  async function initReport(day) {
    reportDay=day;
    reportRecord=day===state.today?state.day:get('d'+day,null);
    if(!reportRecord && day<state.today && state.history[day]?.quiz){
      main.innerHTML='<div class="panel empty-state" role="status">正在读取手写记录…</div>';
      try {
        const archived=await AsahiArchive.read(day);
        if(reportDay!==day || state.current!=='report') return;
        reportRecord=get('d'+day,archived);
      } catch {
        if(reportDay===day && state.current==='report')
          main.innerHTML='<div class="panel empty-state">暂时无法读取此浏览器中的手写记录。<br><button class="btn soft" data-act="retryReport">重新读取</button></div>';
        return;
      }
    }
    report=reportRecord?.quiz;
    if(!report?.submitted) {
      main.innerHTML=`<div class="panel empty-state">这一天还没有提交测试。<br><a class="btn" href="${A.href('quiz')}">今日测试</a></div>`;
      return;
    }
    resultFilter='all';
    renderReport();
  }
  views.report=()=>initReport(/^\d{4}-\d\d-\d\d$/.test(state.args[0])?state.args[0]:state.today);
  actions.retryReport=()=>initReport(reportDay);
  actions.resultFilter=el=>{resultFilter=el.dataset.filter;renderReport();};
  actions.backTop=()=>window.scrollTo({top:0,behavior:'smooth'});
  actions.mark=el=>{
    const {id,status}=el.dataset;
    const prior=reportDay!==state.today?structuredClone(reportRecord):null;
    const old=window.scrollY;
    if(report.marks[id]===status) delete report.marks[id];
    else report.marks[id]=status;
    if(reportDay===state.today) {
      q().marks=report.marks;
      if(!save('marks')) return;
      report=q();
    } else {
      const historic=get('d'+reportDay,reportRecord);
      if(!historic?.quiz?.submitted) return;
      historic.quiz.marks=report.marks;
      put('d'+reportDay,historic);
      if(AsahiAccount.id)globalThis.AsahiLink?.day(reportDay,[],state.bankSize,prior,historic,'marks');
    }
    renderReport();
    window.scrollTo({top:old,behavior:'instant'});
    if(resultFilter==='all') $('#result-'+id+' [data-status="'+status+'"]')?.focus({preventScroll:true});
  };
})();
