const {createServer} = require('node:http');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const root=path.resolve(__dirname, '../dist');
const types = {'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg'};
const server = createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,'http://127.0.0.1');
    const name = decodeURIComponent(url.pathname);
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name==='/kana'?'/kana.html':name));
    if (!file.startsWith(root+path.sep) || !Object.hasOwn(types,path.extname(file))) throw Error('Not found');
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});
    res.end(data);
  } catch {res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.argv[2]||4279),'127.0.0.1',()=>console.log('Local http://127.0.0.1:'+server.address().port+'/'));
