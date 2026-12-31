const updateJS=(path,content)=>{
 if(path!=='app.js')return content;
 const original="window.addEventListener('hashchange',()=>{ if(!refreshDay()) render(); });";
 if(!content.includes(original))throw Error('Missing app handlers');
 return content.replace("const isChart =", "let isChart =")
 .replace("else location.href = href(link);","else if(!isChart||!switchPage(href(link)))location.href=href(link);")
 .replace(original,()=>"let lastHref=location.href;\n  function routeUpdate(){\n    if(lastHref===location.href)return;\n    lastHref=location.href;\n    isChart=location.pathname.endsWith('/kana.html');\n    if(isChart) document.body.dataset.page='kana';\n    else delete document.body.dataset.page;\n    if(!refreshDay())render();\n  }\n  function switchPage(path){\n    const dest=new URL(path,location.href);\n    if(dest.origin!==location.origin)return false;\n    if(dest.pathname.endsWith('/index.html'))dest.pathname=dest.pathname.slice(0,-10);\n    try { history.pushState(null,'',dest.href); }\n    catch (_) {return false}\n    routeUpdate();\n    return true;\n  }\n  document.addEventListener('click',e=>{\n    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;\n    const el=e.target.closest('a[href]');\n    if(!el||el.target||el.hasAttribute('download'))return;\n    const target=el.getAttribute('href');\n    if((target==='kana.html'||target.startsWith('index.html#'))&&switchPage(target))e.preventDefault();\n  });\n  window.addEventListener('popstate',routeUpdate);\n  window.addEventListener('hashchange',routeUpdate);");
};
const finishPage=html=>{
 const styles=[];
 const stripped=html.replace(/<style>[\s\S]*?<\/style>/g,t=>{styles.push(t);return ''});
 if(styles.length!==7)throw Error('Missing CSS');
 const setup='<template id="asahi-theme">'+styles.join('')+'</template><script>(()=>{const t=document.getElementById("asahi-theme");document.head.append(t.content);t.remove()})();</script>';
 const boot='<style id="first-frame">html{background:#f7faf9}.skip{position:absolute;left:-999px}.skip:focus{left:1rem}#retry{background:#007e6c;color:white;border:none;border-radius:12px;padding:10px 18px;font:inherit;cursor:pointer}</style>';
 const tryAgain='<button type="button" id="retry" hidden>&#x91cd;&#x65b0;&#x52a0;&#x8f7d;</button><script>(()=>{const btn=document.getElementById("retry");btn.onclick=()=>location.reload();setTimeout(()=>{if(btn.isConnected)btn.hidden=false},8500);document.addEventListener("DOMContentLoaded",()=>document.getElementById("first-frame")?.remove());})();</script>';
 return stripped.replace('</head>',()=>boot+'</head>').replace('</p></div></main>',()=>'</p>'+tryAgain+'</div></main>').replace('</noscript>',()=>'</noscript>'+setup);
};
const fs=require('node:fs');
const {zipSync}=require(require.resolve('fflate',{paths:[__dirname,require('node:path').resolve(__dirname,'../workbench')]}));
const path=require('node:path');
const files=Object.create(null);
const root=path.resolve(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,'dist',file),'utf8');
const asset=(name,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(root,'dist',name)).toString('base64');
const logo=asset('assets/asahi.svg','image/svg+xml');
const zen=asset('assets/fonts/zen.ttf','font/ttf');
for(const file of ['index.html','kana.html']){
 const code=[];
 const html=read(file)
   .replace(/^\s*<link rel="preload".+$/gm,'')
   .replace(/href="assets\/asahi.svg"/g,()=>'href="'+logo+'"')
   .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>{
     const css=read(path).replace('url(assets/fonts/zen.ttf)','url("'+zen+'")');
     if(/<\/style/i.test(css))throw Error(path);
     return '<style>\n'+css+'\n</style>';
   })
   .replace(/<script defer src="([^"]+)"><\/script>/g,(_,path)=>{
     const content=updateJS(path,read(path)).replace(/assets\/asahi\.svg/g,()=>logo);
     if(/<\/script/i.test(content))throw Error(path);
     code.push('<script>\n'+content+'\n</script>');
     return '';
   })
   .replace('tabindex="-1"></main>', 'tabindex="-1"><div role="status" style="text-align:center;margin:15vh auto;color:#076958;font:600 18px system-ui"><img alt="" width="54" height="50" src="'+logo+'"><p>&#x671d;&#x65e5;&#x5c0f;&#x5c4b;</p><p style="font:16px system-ui">&#x6b63;&#x5728;&#x52a0;&#x8f7d;&#x5b66;&#x4e60;&#x5185;&#x5bb9;&#x2026;</p></div></main>')
   .replace('</body>',()=>"<script>(()=>{if(!('serviceWorker' in navigator)||!window.isSecureContext)return;const docPath=location.pathname;navigator.serviceWorker.register('./asahi-cache.js').then(()=>navigator.serviceWorker.ready).then(reg=>reg.active?.postMessage({type:'warm',path:docPath})).catch(()=>{});})();</script>"+code.join('\n')+'\n</body>');
 if(code.length!==25||/<script[^>]+src=|rel="stylesheet"|rel="preload"/.test(html)||html.includes('file:///'))throw Error('packing');
 files[file]=Buffer.from(finishPage(html).replace(/[ \t]+$/gm,''));
}
for(const name of ['assets/mobile.webp','assets/morning.webp','assets/sprites.webp','assets/tea.webp','assets/fonts/klee.ttf','assets/fonts/OFL-klee.txt','assets/fonts/OFL-zen.txt'])files[name]=fs.readFileSync(path.join(root,'dist',name));

for (const name of ['asahi-cache.js','assets/listen.webp','assets/wordbank-v1.js','assets/word-sources.txt','assets/cloud-lib-v1.js','assets/cloud-licenses.txt']) files[name]=fs.readFileSync(path.join(root,'dist',name));
const {stories}=require('../dist/readings.js');
for(const story of stories) {
 const file='assets/readings/'+story.id+'.mp3';
 if(!/^[a-z0-9-]+$/.test(story.id))throw Error('Invalid story ID');
 files[file]=fs.readFileSync(path.join(root,'dist',file));
}
const body=Buffer.from(zipSync(files,{level:6}));
if(body.length>24000000) throw Error('Archive size exceeds publishing allowance');
module.exports={body,files};
if(require.main===module)console.log(Object.keys(files).length,'public files,',body.length,'bytes');
