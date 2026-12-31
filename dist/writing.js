(() => {
  'use strict';
  const {actions,views,main,modal,get,put,esc,progress,popup,speaker,pageHeading,rich,sprite,notify,stopVoice}=A;
  const W=AsahiWriting,lessons=AsahiLessons,byId=new Map(lessons.map(x=>[x.id,x]));
  const names={N5:'入门',N4:'基础',N3:'进阶',N2:'冲刺'};
  const sets=Object.fromEntries(Object.keys(names).map(key=>[key,lessons.filter(q=>q.level===key)]));
  const key='write-v1';
  const load=()=>({current:'N5-1',records:{},bookmarks:{},drafts:{},...get(key,{})});
  let book=load(), q=byId.get(book.current)||lessons[0], result=null, hints=false, showRuby=get('write-ruby',true);
  let inComposition=false,lastComposition=0,filter='fix',viewLevel=q.level,reviewMode=false;
  const $=selector=>main.querySelector(selector);
  const currentLevel=()=>sets[q.level];
  const solved=x=>!!book.records[x.id]?.solved;
  const allSolved=()=>lessons.filter(solved).length;
  const tabList=status=>lessons.filter(x=>book.records[x.id]?.status===status);
  const draft=()=>book.drafts[q.id]||'';
  function remember(text,evaln){
    const state=load();
    if(text!==undefined){
      if(text)state.drafts[q.id]=text;else delete state.drafts[q.id];
    }
    state.current=q.id;state.bookmarks[q.level]=q.id;
    if(evaln){
      const old=state.records[q.id]||{};
      state.records[q.id]={status:evaln.status,solved:!!old.solved||evaln.status==='right',
        attempts:(old.attempts||0)+1,last:text,date:A.state.today};
    }
    put(key,state);book=state;
  }
  const badge=x=>`<span class="write-badge">${x.level}</span>`;
  const statusName=status=>({right:'已通过',compare:'待核对',fix:'待重练'})[status]||'未练习';
  const stage=()=>`<div class="write-stats">
    <div class="row-between"><span>本级已通过</span><span><strong>${currentLevel().filter(solved).length}</strong> / ${currentLevel().length} 句</span></div>
    ${progress(currentLevel().filter(solved).length,currentLevel().length,q.level+' 中译日练习')}
    <div class="row-between"><small>累计通过 ${allSolved()} / ${lessons.length} 句</small><button class="text-link" data-act="openErrors">${icon('repeat',17)}错句本 <b>${tabList('fix').length}</b></button></div>
  </div>`;
  const levelBar=()=>`<div class="write-toolbar">
    <div class="tabs write-levels" aria-label="练习难度">${Object.entries(names).map(([level,name])=>`<button data-act="writeLevel" data-level="${level}" aria-pressed="${level===q.level}">${level} <span>${name}</span></button>`).join('')}</div>
    <span class="minor">${q.level} · 第 ${q.number} / ${currentLevel().length} 句</span>
  </div>`;
  function renderHint(){
    return `<div class="word-hint" id="write-hint" ${hints?'':'hidden'}>${icon('bulb',19)}<div><strong>${esc(q.title)}</strong><p lang="ja">${esc(q.hint)}</p></div></div>`;
  }
  function intro(){
    const rec=book.records[q.id],previous=rec&&rec.status!=='right';
    return `<section class="panel write-guide">
      <div class="write-scene" aria-hidden="true">${sprite('shiba')}<span>やってみよう！</span></div>
      <h2>${previous?'再来试试这一句':'写好后，在这里看批改'}</h2>
      <p>${previous?'上次的答案保留在错句本里。可以先自己重写，再对照上次的表达。':'可以用日语汉字或假名，普通体和礼貌体都可以试试。卡住时，点一下「提示」。'}</p>
      ${previous?`<button class="text-link" data-act="showPrevious">${icon('history',17)}查看上次批改</button>`:''}
      <div class="write-note">${icon('info',17)}<span>按本题的句型和常见译法检查。其他自然的说法会提示你对照参考译文。</span></div>
    </section>`;
  }
  function reference(){
    const c=W.compile(q);
    return `<div class="write-reference">
      <div class="row-between"><strong>参考译文</strong><div class="tools">
        <button class="ruby-btn" data-act="writeRuby" aria-pressed="${showRuby}">${icon('ruby',15)} 注音</button>${speaker(c.reading,'听参考译文')}
      </div></div>
      <p lang="ja">${showRuby?rich({rich:c.reference}):esc(c.plain)}</p>
    </div>`;
  }
  function issueCard(item){
    const from=item.before?`<del lang="ja">${esc(item.before)}</del>`:'<span class="blank-gap">漏写</span>';
    return `<li class="edit-item">
      <div><strong>${esc(item.type)}</strong>${from}${icon('arrow',15)}<ins lang="ja">${esc(item.after)}</ins></div>
      <p>${esc(item.why)}</p>
    </li>`;
  }
  function feedback(){
    if(!result)return intro();
    const right=result.status==='right',unknown=result.status==='compare';
    const label=right?'答对了！':unknown?'请核对这句译法':'这里可以改一改';
    const msg=right?(result.standard?'用词和语法都符合这道题。':'你的写法也可以。下面还有一种参考表达。'):
      unknown?'这句和题库里的常见译法有差异，暂时无法准确判定。下方建议供对照。':
      '请看标出的词，再试着把这句话写一遍。';
    return `<section class="panel write-result answer-${result.status}">
      <h2>${icon(right?'checkCircle':unknown?'info':'pencil',23)}${label}</h2>
      <p class="result-note">${msg}</p>
      ${result.issues.length?`<ol class="edit-list">${result.issues.map(issueCard).join('')}</ol>`:''}
      ${result.status==='fix'&&W.normalize(result.corrected)!==W.normalize(W.compile(q).plain)?`<div class="write-corrected"><strong>按你的写法修改</strong><p lang="ja">${esc(result.corrected)}</p></div>`:''}
      ${reference()}
      <div class="write-lesson"><h3>${icon('bulb',19)}${esc(q.title)}</h3><p>${esc(q.detail)}</p></div>
      <div class="write-more">
        ${right?'':`<button class="btn soft sm" data-act="writeRetry">${icon('pencil',16)}修改答案</button>`}
        <button class="btn sm ${right?'':'neutral'}" data-act="writeNext">${reviewMode?'下一道错句':'下一句'}${icon('arrow',17)}</button>
      </div>
    </section>`;
  }
  function update(){
    $('#write-feedback').innerHTML=feedback();
    $('.write-stats').outerHTML=stage();
    const submit=$('#write-submit');
    submit.disabled=!!result;
    submit.innerHTML=result?(result.status==='right'?icon('checkCircle',19)+'已通过':'已检查'):icon('check',19)+'检查句子';
    const field=$('#jp-sentence');
    if(result?.status==='fix')field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');
    main.querySelector('.write-editor').classList.toggle('has-result',!!result);
  }
  function showResult(){
    const target=$('#write-feedback');
    if(window.matchMedia('(max-width:850px)').matches)target.scrollIntoView({behavior:'instant',block:'start'});
    else if(target.getBoundingClientRect().top<60||target.getBoundingClientRect().top>innerHeight-170)target.scrollIntoView({behavior:'instant',block:'start'});
  }
  function submit(){
    if(inComposition||result||modal.open||A.state.current!=='write')return;
    const input=$('#jp-sentence'),value=input.value.trim(),grade=W.check(q,value);
    if(grade.status==='empty'){$('#write-error').textContent=grade.message;input.focus();return;}
    if(matchMedia('(max-width:850px)').matches)input.blur();
    result=grade;remember(value,result);update();showResult();
  }
  function bind(){
    const input=$('#jp-sentence');
    inComposition=false;lastComposition=0;
    input.addEventListener('compositionstart',()=>{inComposition=true;});
    input.addEventListener('compositionend',()=>{inComposition=false;lastComposition=Date.now();remember(input.value);});
    input.addEventListener('input',e=>{
      $('#write-error').textContent='';
      if(result){result=null;update();}
      $('#write-size').textContent=input.value.length;
      if(!inComposition&&!e.isComposing)remember(input.value);
    });
    input.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!inComposition&&e.keyCode!==229){
        e.preventDefault();
        if(!e.repeat&&Date.now()-lastComposition>90)submit();
      }
    });
  }
  function draw(){
    const val=draft();
    main.innerHTML=`${pageHeading('notebook','中译日练习','读中文，写出你会说的日语。',`<button class="btn soft" data-act="writeCatalog">${icon('list',19)}选题</button>`)}
      ${levelBar()}
      <div class="write-layout">
        <div class="write-left">
          <section class="panel write-editor">
            <div class="row-between write-kicker">
              <span>${badge(q)}${reviewMode?'错句重练':'请翻译成日语'}</span>
              <button class="text-link" data-act="writeShuffle">${icon('shuffle',18)}换一句</button>
            </div>
            <h2 id="sentence-cn">${esc(q.zh)}</h2>
            <div class="jp-box">
              <label for="jp-sentence">你的日语</label>
              <textarea id="jp-sentence" lang="ja" rows="3" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" maxlength="140" enterkeyhint="done" aria-describedby="sentence-cn write-error" placeholder="ここに日本語で書いてみよう。">${esc(val)}</textarea>
              <div class="write-input-tools"><button class="text-link" data-act="writeHint" aria-controls="write-hint" aria-expanded="${hints}">${icon('bulb',17)}${hints?'收起提示':'提示'}</button>
                <span><span id="write-size">${val.length}</span> / 140</span>
              </div>
            </div>
            <div id="write-error" role="alert"></div>
            ${renderHint()}
            <div class="write-actions">
              <button class="text-link" data-act="writeClear">${icon('erase',17)}清空</button>
              <div><small>按 Enter 提交</small><button class="btn" id="write-submit" data-act="submitWriting">${icon('check',19)}检查句子</button></div>
            </div>
          </section>
          ${stage()}
        </div>
        <div id="write-feedback" aria-live="polite" aria-atomic="true">${feedback()}</div>
      </div>`;
    bind();if(result)update();
  }
  views.write=()=>{
    book=load();q=byId.get(book.current)||lessons[0];
    const rec=book.records[q.id];
    result=rec?.last&&rec.last===draft()?W.check(q,draft()):null;
    if(result?.status==='empty')result=null;
    hints=false;reviewMode=false;draw();
  };
  function jump(next,review=false,fresh=false){
    if(!next)return;
    if(modal.open)modal.close();
    stopVoice();q=next;reviewMode=review;
    remember(fresh?'':undefined);
    const rec=book.records[q.id];
    result=!fresh&&rec?.last===draft()&&draft()?W.check(q,draft()):null;
    hints=false;draw();
    if(main.getBoundingClientRect().top<30)window.scrollTo({top:0,behavior:'instant'});
  }
  actions.writeLevel=el=>{
    const key=el.dataset.level;
    if(key===q.level&&!reviewMode)return;
    const next=byId.get(book.bookmarks[key])||sets[key][0];
    jump(next);
  };
  actions.writeNext=()=>{
    if(reviewMode){
      const rest=tabList('fix').filter(x=>x.id!==q.id);
      if(rest.length){jump(rest[0],true,true);return;}
      reviewMode=false;notify(tabList('fix').length?'其余错句已练完，这句保留在错句本中。':'错句已练完，继续学习新句子吧。');
    }
    const rows=currentLevel(),seq=rows.slice(q.number).concat(rows.slice(0,q.number-1));
    const next=seq.find(x=>!book.records[x.id])||seq.find(x=>!solved(x))||seq[0];
    jump(next,false,solved(next)||!!book.records[next.id]);
  };
  actions.writeShuffle=()=>{
    const rows=currentLevel().filter(x=>x!==q),newRows=rows.filter(x=>!book.records[x.id]);
    const pool=newRows.length?newRows:rows;
    const next=pool[Math.floor(Math.random()*pool.length)];
    jump(next,false,!!book.records[next.id]);
  };
  actions.submitWriting=submit;
  actions.writeHint=el=>{
    hints=!hints;el.setAttribute('aria-expanded',hints);el.innerHTML=icon('bulb',17)+(hints?'收起提示':'提示');
    $('#write-hint').hidden=!hints;
  };
  actions.writeRuby=()=>{stopVoice();showRuby=!showRuby;put('write-ruby',showRuby);$('.write-reference').outerHTML=reference();};
  actions.writeClear=()=>{
    stopVoice();const input=$('#jp-sentence');input.value='';input.dispatchEvent(new Event('input'));input.focus();
  };
  actions.writeRetry=()=>{
    const input=$('#jp-sentence'),first=result?.issues?.[0];
    result=null;update();
    const pos=first?.before?W.normalize(input.value).indexOf(first.before):-1;
    input.focus({preventScroll:true});
    if(pos>=0&&input.value.includes(first.before)){
      const i=input.value.indexOf(first.before);input.setSelectionRange(i,i+first.before.length);
    }else input.setSelectionRange(input.value.length,input.value.length);
    if(input.getBoundingClientRect().top<90||input.getBoundingClientRect().bottom>innerHeight-80)input.scrollIntoView({block:'center'});
  };
  actions.showPrevious=()=>{
    const last=book.records[q.id]?.last;if(!last)return;
    const input=$('#jp-sentence');input.value=last;remember(last);$('#write-size').textContent=last.length;result=W.check(q,last);update();showResult();
  };
  const row=(x,review=false)=>`<button class="write-row" data-act="selectWriting" data-id="${x.id}" data-review="${review}">
    <span>${review?x.level:x.number.toString().padStart(2,'0')}</span><span><b>${esc(x.zh)}</b><small>${esc(x.title)}</small></span>
    <span class="write-record record-${book.records[x.id]?.status||''}">${statusName(book.records[x.id]?.status)}</span></button>`;
  function catalog(){
    popup('选择练习',`<div class="tabs write-levels">${Object.keys(names).map(k=>`<button data-act="catalogLevel" data-level="${k}" aria-pressed="${viewLevel===k}">${k} <span>${names[k]}</span></button>`).join('')}</div>
      <div class="write-list">${sets[viewLevel].map(x=>row(x)).join('')}</div>`,'write-dialog');
  }
  function reviewBook(){
    const list=tabList(filter);
    popup('错句本',`<div class="tabs write-review-tabs">${[['fix','待重练'],['compare','待核对']].map(([k,t])=>`<button data-act="errorFilter" data-name="${k}" aria-pressed="${filter===k}">${t} ${tabList(k).length}</button>`).join('')}</div>
      <p class="minor">${filter==='fix'?'点选句子重新翻译。答对后，这道题会自动移出错句本。':'这些译法未能自动判断，不计为错句。点开可以对照原答案，也可以修改后重试。'}</p>
      <div class="write-list">${list.length?list.map(x=>row(x,true)).join(''):`<p class="empty-state">${sprite('shiba')}${filter==='fix'?'没有待重练的错句。':'没有待核对的句子。'}</p>`}</div>`,'write-dialog');
  }
  actions.writeCatalog=()=>{viewLevel=q.level;catalog();};
  actions.catalogLevel=el=>{viewLevel=el.dataset.level;catalog();};
  actions.openErrors=()=>{filter=tabList('fix').length?'fix':tabList('compare').length?'compare':'fix';reviewBook();};
  actions.errorFilter=el=>{filter=el.dataset.name;reviewBook();};
  actions.selectWriting=el=>{
    const item=byId.get(el.dataset.id),review=el.dataset.review==='true'&&filter==='fix';
    jump(item,review,review);
  };
  function syncBook(){
    book=load();
    if(A.state.current!=='write'||!$('.write-stats'))return;
    const input=$('#jp-sentence');
    if(inComposition||document.activeElement===input||modal.open||(input?.value&&!result)){
      $('.write-stats').outerHTML=stage();
      return;
    }
    views.write();
  }
  addEventListener('asahi-writing',syncBook);
  addEventListener('storage',e=>{if(e.key===AsahiAccount.root+key)syncBook();});
})();
