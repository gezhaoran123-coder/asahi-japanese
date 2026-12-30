'use strict';
// The contents of docs/ are the GitHub Pages publishing source.
const fs = require('node:fs');
const path = require('node:path');
const {files} = require('./package-public.cjs');
const root = path.resolve(__dirname, '../docs');
const output = {...files, '.nojekyll': Buffer.alloc(0)};
for (const [name, data] of Object.entries(output)) {
  const dest = path.resolve(root, name);
  if (!dest.startsWith(root+path.sep)) throw Error('Invalid asset path: '+name);
  fs.mkdirSync(path.dirname(dest), {recursive:true});
  fs.writeFileSync(dest,data);
}
console.log('Built',Object.keys(output).length,'GitHub Pages files including',
  Object.keys(output).filter(x=>x.endsWith('.mp3')).length,'recordings.');
