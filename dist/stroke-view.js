/* The paths are separate from this viewer. See strokes.js for source and licence. */
(() => {
  'use strict';
  const {C,actions,modal,popup,speaker} = A;
  let frame = 0, pending = null;
  const duration = 930;
  function stop() {
    cancelAnimationFrame(frame);
    pending = null;
  }
  modal.addEventListener('close',stop);

  // Write the two scripts side by side, one stroke at a time.
  function board(text,name,kind) {
    let index=0;
    const paths=Array.from(text,(ch,i)=>AsahiStrokes[ch].map(d=>({d,i,id:index++}))).flat();
    const segments = (trace) => paths.map(({d,i,id})=>
      `<path d="${d}" transform="translate(${i*109} 0)" ${trace?`class="ink" data-number="${id}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"`:'class="template"'} />`
    ).join('');
    const guides=Array.from(text,(_,i)=>`<path class="guide" d="M${i*109+54.5},0v109M${i*109},54.5h109"/>`).join('');
    const width=109*text.length;
    return `<div class="stroke-board ${kind}">
      <div class="row-between"><strong>${name}</strong><span class="stroke-count"></span></div>
      <svg role="img" aria-label="${text}，共 ${index} 笔" viewBox="0 0 ${width} 109" xmlns="http://www.w3.org/2000/svg">
        ${guides}${segments(false)}${segments(true)}
        <circle class="stroke-tip" r="4.1" fill="#ef992b" visibility="hidden" />
      </svg>
    </div>`;
  }
  function paint() {
    const {boards,time,max,playing}=pending;
    for (const b of boards) {
      const n = b.paths.length;
      const shown = Math.min(n, Math.ceil(time));
      b.count.textContent=shown+' / '+n+' 笔';
      b.tip.setAttribute('visibility','hidden');
      b.paths.forEach((p,i)=>{
        const fraction=Math.min(1,Math.max(0,(time-i)/.81));
        const f=fraction*fraction*(3-2*fraction);
        p.setAttribute('stroke-dashoffset',String(1-f));
        p.style.opacity=f===0?'0':'1';
        if(f>0 && f<1){
          const pos=p.getPointAtLength(b.lengths[i]*f);
          b.tip.setAttribute('cx',String(pos.x+p.transform.baseVal.getItem(0).matrix.e));
          b.tip.setAttribute('cy',String(pos.y));
          b.tip.setAttribute('visibility','visible');
        }
      });
    }
    const playButton=modal.querySelector('[data-act="playStrokes"]');
    const title=playing?'暂停':time>=max?'重播':'播放';
    if(playButton.textContent!==title) playButton.textContent=title;
    modal.querySelector('[data-act="lastStroke"]').disabled=time<=0;
    modal.querySelector('[data-act="nextStroke"]').disabled=time>=max;
  }
  function tick(now) {
    if(!pending || !modal.open) return;
    const s=pending;
    if(s.previous) s.time+=Math.min(64,now-s.previous)/duration;
    s.previous=now;
    if(s.time>=s.max) { s.time=s.max; s.playing=false; }
    paint();
    if(s.playing) frame=requestAnimationFrame(tick);
  }
  function start() {
    pending.previous=null;
    pending.playing=true;
    frame=requestAnimationFrame(tick);
  }
  function freeze(time){
    cancelAnimationFrame(frame);
    pending.time=time;
    pending.playing=false;
    paint();
  }
  actions.playStrokes=()=>{
    if(pending.playing) freeze(pending.time);
    else { if(pending.time>=pending.max) pending.time=0; start(); }
  };
  actions.lastStroke=()=>freeze(Math.max(0,Math.ceil(pending.time)-1));
  actions.nextStroke=()=>freeze(Math.min(pending.max,Math.floor(pending.time)+1));
  actions.strokes=el=>{
    stop();
    const item = C.kana[+el.dataset.id];
    popup('笔顺演示',`<div class="stroke-title"><span>${item.ro}</span>${item.hint?`<small>${item.hint}</small>`:''}${speaker(item.h==='を'?'お':item.k,'朗读 '+item.ro)}</div>
      <div class="stroke-boards ${item.h.length===2?'double':''}">${board(item.h,'平假名','hira')}${board(item.k,'片假名','kata')}</div>
      ${item.h.length===2?'<p class="minor kana-remark">小写的ゃ、ゅ、ょ靠右下方，与前一个假名合读一拍。</p>':''}
      <div class="stroke-controls"><button class="btn neutral sm" data-act="lastStroke">上一笔</button>
      <button class="btn sm" data-act="playStrokes">播放</button><button class="btn neutral sm" data-act="nextStroke">下一笔</button></div>
      <div class="attribution">笔顺改编自 <a target="_blank" rel="noopener noreferrer" href="https://kanjivg.tagaini.net/">KanjiVG</a> © Ulrich Apel · <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></div>`,'stroke-dialog');
    const boards=Array.from(modal.querySelectorAll('.stroke-board'),element=>{
      const paths=[...element.querySelectorAll('.ink')];
      return {paths,lengths:paths.map(p=>p.getTotalLength()),tip:element.querySelector('.stroke-tip'),count:element.querySelector('.stroke-count')};
    });
    const max=Math.max(...boards.map(b=>b.paths.length));
    pending={boards,max,time:0,playing:false};
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) freeze(max);
    else {paint();start();}
  };
})();
