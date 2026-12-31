/* A single recording per reading. Full playback always retains the original phrasing. */
(() => {
  'use strict';
  const {state,views,actions,main,cleanups,modal,popup,notify,get,put,esc,stopVoice}=A;
  const {stories}=AsahiReadings, core=AsahiListenCore;
  const ids=stories.map(s=>s.id), byId=new Map(stories.map(s=>[s.id,s]));
  const logKey='listening', settingsKey='listening-prefs';
  const speeds=[0.7,0.85,1,1.15,1.3];
  const labels={whole:'整篇听',shadow:'逐句跟读'};
  const stamp=t=>core.time(t);
  const ruby=s=>esc(s).replace(/([一-龯々]+)\[([ぁ-んー]+)\]/g,'<ruby>$1<rt>$2</rt></ruby>');
  function preferences(){
    const p=get(settingsKey,{})||{};
    return {speed:speeds.includes(p.speed)?p.speed:1,mode:p.mode==='shadow'?'shadow':'whole',
      kana:p.kana!==false,zh:p.zh!==false,blind:!!p.blind};
  }
  function pick(request=''){
    const log=core.select(get(logKey,{}),ids,state.today,request);
    put(logKey,log);
    return log;
  }
  function remember(id,bucket,toggle=false){
    const log=core.clean(get(logKey,{}),ids);
    const has=log[bucket].includes(id);
    if(has&&toggle)log[bucket]=log[bucket].filter(x=>x!==id);
    else if(!has)log[bucket].push(id);
    put(logKey,log);
    return log;
  }
  function wave(bars) {
    return '<svg viewBox="0 0 352 40" preserveAspectRatio="none" aria-hidden="true">'+
      bars.map((v,i)=>'<rect x="'+(i*4+.5)+'" y="'+(20-v/2)+'" width="2.65" height="'+v+'" rx="1.3"/>').join('')+'</svg>';
  }
  const iconButton=(name,label,action,size=21,attrs='')=>
   `<button type="button" class="listen-key" data-ctrl="${action}" title="${label}" aria-label="${label}" ${attrs}>${icon(name,size)}</button>`;
  function renderPage(story,log,p) {
    const waveform=wave(story.wave);
    const speedOptions=speeds.map(s=>`<option value="${s}" ${s===p.speed?'selected':''}>${s}×</option>`).join('');
    const chips=(n,label,symbol)=>`<button class="read-chip" aria-pressed="${p[n]}" data-opt="${n}">${icon(symbol,16)}${label}</button>`;
    main.innerHTML=`
      <div class="reading-head">
        <div class="reading-heading"><span class="headset-badge">${icon('headphones',28)}</span>
          <h1>每日听读</h1><span class="read-date">${A.dateText(state.today)} · ${A.weekday(state.today)}</span>
        </div>
        <div class="read-actions">
          <button data-ctrl="catalog" class="btn neutral">${icon('list',19)}篇目</button>
          <button data-ctrl="swap" class="btn">${icon('shuffle',18)}换一篇</button>
        </div>
      </div>
      <div class="reading-grid">
        <section class="panel listen-player" aria-label="日语朗读播放器">
          <div class="story-album">
            <div class="listen-cover"><img width="920" height="613" fetchpriority="low" alt="海边窗台上，戴着耳机的柴犬正在听故事" src="assets/listen.webp"></div>
            <div class="listen-caption">
              <div class="read-topic">${esc(story.theme)}<span>·</span> ${story.lines.length} 句</div>
              <h2 lang="ja">${esc(story.title)}</h2>
              <p>${esc(story.zh)}</p>
            </div>
          </div>
          <div class="listen-lower">
            <div class="read-mode seg" aria-label="听读方式">${Object.entries(labels).map(([k,v])=>`
              <button data-mode="${k}" aria-pressed="${k===p.mode}">${icon(k==='whole'?'headphones':'wave',18)}${v}</button>`).join('')}
            </div>
            <div class="listen-track">
              <div class="bars">${waveform}</div><div class="bars seeked">${waveform}</div>
              <input id="listenSeek" type="range" min="0" max="${story.duration}" value="0" step="0.01" aria-label="朗读进度">
            </div>
            <div class="listen-times"><span id="listenElapsed">0:00</span><span id="listenDuration">${stamp(Math.round(story.duration))}</span></div>
            <div class="listen-keys">
              <label class="speed-label"><span aria-hidden="true">${p.speed}×</span><select aria-label="播放速度" id="listenSpeed">${speedOptions}</select></label>
              ${iconButton('prev','上一句','prev',23)}
              ${iconButton('play','播放朗读','toggle',27)}
              ${iconButton('next','下一句','next',23)}
              ${iconButton('loopOne','单句循环','loop',21,'aria-pressed="false"')}
            </div>
            <div class="listen-state"><span id="listenStatus" role="status" aria-live="polite"></span>
              <button class="text-link" data-ctrl="skip" hidden>跳过等待</button>
              <button class="text-link" data-ctrl="retry" hidden>重新加载</button>
              <span id="gapCount" aria-hidden="true"></span>
            </div>
            <div class="gap-meter" hidden><i></i></div>
          </div>
        </section>
        <section class="panel paper-read" aria-label="短文与译文">
          <div class="read-toolbar"><h2>短文原文</h2>
            <div class="read-prefs">${chips('kana','注音','ruby')}${chips('zh','中文','translate')}
              ${iconButton(p.blind?'show':'hide',p.blind?'显示原文':'隐藏原文','blind',19,'aria-pressed="'+p.blind+'"')}
            </div>
          </div>
          <div class="listen-lines">
           ${story.lines.map(([,jp,zh],i)=>`<button class="listen-sentence" data-line="${i}" type="button" aria-label="第 ${i+1} 句，${esc(jp.replace(/\[.*?\]/g,''))}">
            <span class="cue-num">${('0'+(i+1)).slice(-2)}</span>
            <span class="cue-text"><span lang="ja">${ruby(jp)}</span><span class="cue-zh">${esc(zh)}</span></span>
            <span class="cue-icon">${icon('play',17)}</span></button>`).join('')}
          </div>
          <div class="blind-panel" hidden>${icon('headphones',44)}<h3>专心听一遍</h3>
            <p>第 <b id="blindLine">1</b> 句 / 共 ${story.lines.length} 句</p>
            <button class="btn soft sm" data-ctrl="reveal">${icon('show',17)}显示原文</button>
          </div>
          <div class="read-foot">
            <div class="read-help"></div>
            <button class="btn sm neutral read-known" data-ctrl="known" aria-pressed="${log.known.includes(story.id)}"></button>
          </div>
        </section>
      </div>
      <div class="read-after"><span>AI 日语女声朗读</span><span>跟读时会留出开口练习的时间，无需麦克风。</span></div>`;
  }
  let current=null;
  function openCatalog() {
    const log=pick();
    const ordered=[...new Set([...log.history,...ids])];
    const content=`<p class="minor catalog-intro">共 ${ids.length} 篇 · 已熟读 ${log.known.length} 篇</p>
      <div class="story-list">${ordered.map(id=>{
        const s=byId.get(id),active=id===log.id;
        const done=log.known.includes(id)?'已熟读':log.practice.includes(id)?'已跟读':log.heard.includes(id)?'已听完':'';
        return `<button data-act="chooseStory" data-slug="${id}" ${active?'aria-current="true"':''}>
         <span class="mini-cover">${icon(active?'wave':'headphones',19)}</span>
         <span class="grow"><b lang="ja">${esc(s.title)}</b><small>${esc(s.zh)} · ${Math.round(s.duration)} 秒</small></span>
         <span class="story-flag">${active?'当前':done}</span></button>`;
      }).join('')}</div>`;
    popup('短文列表',content,'read-catalog');
  }
  actions.chooseStory=el=>{
    const id=el.dataset.slug;
    modal.close();
    if(current&&id!==current.id&&ids.includes(id))current.change(id);
  };
  views.listen=()=>{
    current?.dispose();
    stopVoice();
    const log=pick(),story=byId.get(log.id),prefs=preferences();
    renderPage(story,log,prefs);
    current=attach(story,prefs,log);
    const handle=current;
    cleanups.push(()=>{handle.dispose();if(current===handle)current=null;});
  };


  function attach(story,prefs,initial){
    const el=s=>main.querySelector(s), all=s=>Array.from(main.querySelectorAll(s));
    const key=k=>el('[data-ctrl="'+k+'"]');
    const audio=new Audio(),range=el('#listenSeek'),rows=all('.listen-sentence');
    const listeners=new AbortController(),signal=listeners.signal;
    const on=(node,event,fn)=>node.addEventListener(event,fn,{signal});
    const duration=story.duration,count=story.lines.length;
    const clock=()=>performance.now();
    let disposed=false,phase='idle',index=0,position=0,token=0;
    let single=false,repeat=false,frame=0,beat=0,stall=0,expire=0;
    let resting=false,left=0,span=0,deadline=0,known=initial.known.includes(story.id);
    let errorText='',slow=false,segmentStart=0,complete=true;
    const running=()=>['playing','loading','gap'].includes(phase);
    const shadow=()=>prefs.mode==='shadow';
    const currentStart=()=>story.lines[index][0];
    const startURL='assets/readings/'+story.id+'.mp3';
    function setupAudio(){
      audio.preload='auto';
      audio.src=startURL;
      audio.defaultPlaybackRate=prefs.speed;
      audio.playbackRate=prefs.speed;
      audio.preservesPitch=true;
      if('webkitPreservesPitch' in audio)audio.webkitPreservesPitch=true;
    }
    const storePrefs=()=>put(settingsKey,prefs);
    function displayButton(btn,name,label,size){
      if(btn.dataset.symbol!==name){btn.innerHTML=icon(name,size);btn.dataset.symbol=name;}
      btn.title=label;
      btn.setAttribute('aria-label',label);
    }
    function paintPrefs(){
      main.querySelector('.paper-read').classList.toggle('no-kana',!prefs.kana);
      main.querySelector('.paper-read').classList.toggle('no-zh',!prefs.zh);
      el('.listen-lines').hidden=prefs.blind;
      el('.blind-panel').hidden=!prefs.blind;
      for(const b of all('[data-opt]')){
        b.setAttribute('aria-pressed',prefs[b.dataset.opt]);
        b.disabled=prefs.blind;
      }
      displayButton(key('blind'),prefs.blind?'show':'hide',prefs.blind?'显示原文':'隐藏原文',19);
      key('blind').setAttribute('aria-pressed',prefs.blind);
      all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===prefs.mode));
      key('loop').setAttribute('aria-pressed',repeat);
      key('known').setAttribute('aria-pressed',known);
      key('known').innerHTML=icon(known?'checkCircle':'check',18)+(known?'已熟读':'标为熟读');
      key('known').title=known?'取消熟读标记':'标为熟读，今后优先抽取其他文章';
      el('.read-help').textContent=prefs.blind?'点上方眼睛可显示原文':(shadow()?'点一句，从这里开始跟读':repeat?'点一句，循环练习这句话':'点一句，单独听这一句');
      el('.speed-label span').textContent=prefs.speed+'×';
    }
    function highlight(i,scroll=false){
      if(i<0||i>=count||disposed)return;
      index=i;
      rows.forEach((node,j)=>{
        const here=j===index;
        if(here)node.setAttribute('aria-current','true');
        else node.removeAttribute('aria-current');
        node.classList.toggle('is-speaking',here&&phase==='playing');
        node.classList.toggle('your-turn',here&&resting);
        const kind=!here?'play':resting?'headphones':phase==='playing'?'wave':'play';
        if(node.dataset.kind!==kind){
          node.dataset.kind=kind;
          node.querySelector('.cue-icon').innerHTML=icon(kind,18);
        }
      });
      el('#blindLine').textContent=index+1;
      if(scroll&&!prefs.blind&&!modal.open){
        const rect=rows[index].getBoundingClientRect();
        const compact=matchMedia('(max-width:780px)').matches;
        const upper=(el('.listen-player').getBoundingClientRect().bottom);
        const top=compact&&getComputedStyle(el('.listen-player')).position==='sticky'?upper+12:96;
        const bottom=innerHeight-(compact?94:24);
        if(rect.bottom>bottom||rect.top<top){
          const dy=rect.bottom>bottom?rect.bottom-bottom:rect.top-top;
          window.scrollBy({top:dy,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
        }
      }
    }
    function drawTime(sec){
      position=Math.min(Math.max(sec||0,0),duration);
      range.value=position;
      range.setAttribute('aria-valuetext',stamp(position)+' / '+stamp(Math.round(duration)));
      el('.listen-track').style.setProperty('--heard',(position/duration*100)+'%');
      el('#listenElapsed').textContent=stamp(position===duration?Math.round(duration):position);
    }
    function status(){
      if(disposed)return;
      const now=running(),play=key('toggle');
      displayButton(play,now?'pause':phase==='done'?'repeat':'play',now?'暂停':phase==='done'?'从头再听':phase==='paused'?'继续播放':phase==='error'?'重新播放':'播放朗读',27);
      key('prev').disabled=index===0;
      key('next').disabled=index===count-1;
      let text;
      const part='第 '+(index+1)+' / '+count+' 句';
      if(phase==='error')text=errorText;
      else if(phase==='loading')text=slow?'连接有点慢，正在加载…':'正在加载朗读…';
      else if(phase==='gap')text='轮到你读了';
      else if(phase==='paused')text=resting?'跟读已暂停':'已暂停 · '+part;
      else if(phase==='done')text=shadow()?'跟读完成，再听一遍吧':'已听完，试试逐句跟读吧';
      else if(phase==='solo')text='已听完本句';
      else if(repeat)text='单句循环 · '+part;
      else if(phase==='playing')text=(single?'单句播放':labels[prefs.mode])+' · '+part;
      else text=shadow()?'每听一句，留一段时间跟读':'点击播放，听完整篇';
      if(el('#listenStatus').textContent!==text)el('#listenStatus').textContent=text;
      el('.listen-state').classList.toggle('has-error',phase==='error');
      el('.listen-player').dataset.phase=phase;
      key('skip').hidden=!resting;
      key('retry').hidden=phase!=='error'&&!(phase==='loading'&&slow);
      el('.gap-meter').hidden=!resting;
      if(!resting)el('#gapCount').textContent='';
      highlight(index);
    }
    function stopClock(){
      cancelAnimationFrame(frame);clearTimeout(beat);clearTimeout(stall);clearTimeout(expire);
      slow=false;
    }
    function stopRun(){
      token++;
      stopClock();
      phase='idle';audio.pause();
      resting=false;
    }
    function failed(message){
      if(disposed)return;
      stopRun();
      errorText=message;phase='error';status();
    }
    function refreshLimit(){
      clearTimeout(expire);
      if(phase!=='loading')return;
      expire=setTimeout(()=>{if(!disposed&&phase==='loading')failed('音频加载超时');},120000);
    }
    function loading(){
      if(disposed||resting||!running())return;
      phase='loading';status();
      clearTimeout(stall);
      stall=setTimeout(()=>{slow=true;status();},6500);
      refreshLimit();
    }
    function pause(){
      if(!running())return;
      if(resting)left=Math.max(0,deadline-clock());
      else if(phase==='playing'||audio.currentTime>0)drawTime(audio.currentTime);
      token++;stopClock();phase='paused';audio.pause();status();
    }
    function finish(){
      stopRun();single=false;phase='done';drawTime(duration);status();
      if(complete&&segmentStart===0&&A.C.dateKey()===state.today){
        remember(story.id,'heard');
        if(shadow())remember(story.id,'practice');
      }
    }
    function advance(){
      if(disposed)return;
      resting=false;
      if(repeat){playAt(currentStart(),false);return;}
      if(single){stopRun();single=false;phase='solo';status();return;}
      if(index+1>=count){finish();return;}
      playAt(story.lines[index+1][0],false,true);
    }
    function gapTick(){
      if(disposed||phase!=='gap')return;
      left=Math.max(0,deadline-clock());
      el('#gapCount').textContent=Math.ceil(left/1000)+' 秒';
      el('.gap-meter i').style.transform='scaleX('+(left/span)+')';
      if(left<=0)advance();
      else beat=setTimeout(gapTick,Math.min(60,left));
    }
    function gapResume(){
      stopClock();
      resting=true;phase='gap';deadline=clock()+left;
      status();gapTick();
    }
    function sentenceEnd(){
      if(disposed||phase!=='playing')return;
      const end=core.end(story,index);
      stopRun();drawTime(end);
      if(shadow()){
        left=span=core.gap(story,index,prefs.speed);
        gapResume();
      }else advance();
    }
    function sync(){
      if(disposed||phase!=='playing')return;
      const sec=audio.currentTime;
      if((shadow()||single||repeat)&&sec>=core.end(story,index)-0.012){
        sentenceEnd();return;
      }
      if(!(shadow()||single||repeat)){
        const next=core.indexFor(story,sec);
        if(next!==index){highlight(next,true);status();}
      }
      drawTime(sec);
    }
    function frameTick(){
      if(disposed||phase!=='playing')return;
      sync();
      if(phase==='playing')frame=requestAnimationFrame(frameTick);
    }
    function armBoundary(){
      clearTimeout(beat);
      if(phase!=='playing'||!(shadow()||single||repeat))return;
      const wait=Math.max(18,(core.end(story,index)-audio.currentTime)*1000/prefs.speed-6);
      beat=setTimeout(()=>{sync();if(phase==='playing')armBoundary();},wait);
    }
    function playAt(sec,one=false,scroll=false){
      if(disposed)return;
      stopRun();stopVoice();
      if(audio.error||!audio.getAttribute('src'))setupAudio();
      single=one;
      const t=sec>=duration-0.02?0:Math.max(0,sec);
      if(t===0&&!one&&!repeat){segmentStart=0;complete=true;}
      if(t>0&&phase==='idle'&&one)complete=false;
      drawTime(t);
      highlight(core.indexFor(story,t),scroll);
      const pending=token;
      phase='loading';loading();
      try{
        audio.currentTime=t;audio.playbackRate=prefs.speed;
        const call=audio.play();
        call?.catch(e=>{
          if(token!==pending||disposed)return;
          if(e.name==='NotAllowedError'){phase='paused';stopClock();status();notify('点播放键继续朗读');}
          else failed('音频未能播放');
        });
      } catch {failed('音频未能播放');}
    }
    function toggle(){
      if(running()){pause();return;}
      if(resting){gapResume();return;}
      if(phase==='done'||phase==='solo'){playAt(repeat?currentStart():0);return;}
      playAt(position,single);
    }
    function jump(i,one=false){
      if(i<0||i>=count)return;
      segmentStart=i;complete=i===0&&!one;
      playAt(story.lines[i][0],one);
    }
    function change(id){
      if(disposed)return;
      pick(id);A.render();
    }
    function mode(next){
      if(next===prefs.mode)return;
      const wasRunning=running();
      stopRun();single=false;prefs.mode=next;
      storePrefs();paintPrefs();
      // A new mode starts from the beginning, even after the last sentence.
      index=0;drawTime(0);complete=true;segmentStart=0;
      if(wasRunning)playAt(0);else status();
    }
    function loop(){
      repeat=!repeat;single=false;paintPrefs();
      if(repeat){
        complete=false;
        if(!resting&&!running())jump(index);
      }
      status();armBoundary();
      notify(repeat?'已开启单句循环':'已关闭单句循环');
    }
    function changeProgress(){
      const sec=+range.value;
      const wasRunning=running();
      stopRun();single=false;
      complete=sec<0.01;segmentStart=core.indexFor(story,sec);
      highlight(segmentStart);
      drawTime(sec);
      phase=sec>=duration?'done':'paused';
      if(wasRunning&&sec<duration)playAt(sec);
      else status();
    }


    on(audio,'progress',refreshLimit);
    on(audio,'waiting',()=>{if(!audio.paused&&phase==='playing')loading();});
    on(audio,'playing',()=>{
      if(disposed||audio.paused||resting||!running())return;
      stopClock();phase='playing';status();frameTick();armBoundary();
    });
    on(audio,'timeupdate',sync);
    on(audio,'ended',()=>{
      if(disposed||resting||!audio.ended||!running())return;
      phase='playing';
      if(shadow()||single||repeat)sentenceEnd();
      else finish();
    });
    on(audio,'error',()=>{if(!disposed)failed('暂时无法加载朗读');});
    on(audio,'pause',()=>{
      if(!disposed&&audio.paused&&!audio.ended&&phase==='playing')pause();
    });
    on(el('#listenSpeed'),'change',e=>{
      prefs.speed=Number(e.target.value);audio.playbackRate=prefs.speed;
      storePrefs();paintPrefs();armBoundary();
    });
    on(range,'input',changeProgress);
    on(main,'click',e=>{
      if(disposed||A.C.dateKey()!==state.today)return;
      const b=e.target.closest('button');
      if(!b||b.disabled)return;
      if(b.hasAttribute('data-line')){
        const i=Number(b.dataset.line);
        if(i===index&&single&&running())pause();else jump(i,!shadow()&&!repeat);
      }else if(b.dataset.mode)mode(b.dataset.mode);
      else if(b.dataset.opt){
        prefs[b.dataset.opt]=!prefs[b.dataset.opt];storePrefs();paintPrefs();
      }else switch(b.dataset.ctrl) {
        case 'swap':change('random');break;
        case 'catalog':pause();openCatalog();break;
        case 'toggle':toggle();break;
        case 'prev':jump(index-1);break;
        case 'next':jump(index+1);break;
        case 'loop':loop();break;
        case 'skip':if(resting)advance();break;
        case 'retry':
          stopRun();setupAudio();audio.load();playAt(position);break;
        case 'known':
          known=remember(story.id,'known',true).known.includes(story.id);
          paintPrefs();notify(known?'已标为熟读，可以换一篇了':'已取消熟读标记');break;
        case 'blind':case 'reveal':
          prefs.blind=!prefs.blind;paintPrefs();storePrefs();break;
      }
    });
    on(document,'keydown',e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||modal.open||e.repeat)return;
      if(e.target.closest('input,button,textarea,select,a,[contenteditable]'))return;
      if(e.code==='Space'){e.preventDefault();toggle();}
      if(e.key==='ArrowLeft'){e.preventDefault();jump(index-1);}
      if(e.key==='ArrowRight'){e.preventDefault();jump(index+1);}
    });
    on(document.querySelector('#header .profile'),'click',pause);
    on(window,'pagehide',pause);
    const updateListening=()=>{
      if(disposed)return;
      const updated=core.clean(get(logKey,{}),ids);
      if(updated.id&&updated.id!==story.id&&!modal.open&&!running())A.render(false);
      else{known=updated.known.includes(story.id);paintPrefs();}
    };
    on(window,'storage',e=>{if(e.key===AsahiAccount.root+logKey)updateListening();});
    on(window,'asahi-listening',updateListening);
    const dispose=()=>{
      if(disposed)return;disposed=true;listeners.abort();
      stopRun();audio.removeAttribute('src');audio.load();
    };
    paintPrefs();drawTime(0);status();setupAudio();
    return {dispose,change,id:story.id};
  }
})();
