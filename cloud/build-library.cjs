/* Rebuild the self-hosted pairing and realtime client with npm ci && npm run build in cloud/. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const work=fs.existsSync(path.join(__dirname,'node_modules/esbuild'))?__dirname:path.join(root,'workbench');
const bundle=require(require.resolve('esbuild',{paths:[work]}));
const modules=path.join(work,'node_modules');
const dest=path.join(root,'dist/assets');
const license=file=>fs.readFileSync(path.join(modules,file),'utf8').replace(/\r\n/g,'\n').trim();
const mit=license('@supabase/realtime-js/LICENSE');
const parts=[
  'qrcode-generator 2.0.4\n'+mit.replace('2020 Supabase','2009 Kazuhiko Arase'),
  '@supabase/realtime-js 2.121.0\n'+mit,
  '@supabase/phoenix 0.4.5\n'+license('@supabase/phoenix/LICENSE.md'),
  'tslib 2.8.1\n'+license(fs.existsSync(path.join(modules,'@supabase/realtime-js/node_modules/tslib/LICENSE.txt'))?'@supabase/realtime-js/node_modules/tslib/LICENSE.txt':'tslib/LICENSE.txt')
];
fs.writeFileSync(path.join(dest,'cloud-licenses.txt'),parts.join('\n\n').replace(/[ \t]+$/gm,'')+'\n');
bundle.buildSync({stdin:{contents:"import qrcode from 'qrcode-generator';import {RealtimeClient} from '@supabase/realtime-js';globalThis.AsahiCloudLib={qrcode,RealtimeClient};",resolveDir:work},
  bundle:true,minify:true,legalComments:'none',format:'iife',platform:'browser',target:'es2020',
  banner:{js:'/*! Third-party notices in cloud-licenses.txt */'},outfile:path.join(dest,'cloud-lib-v1.js')});
