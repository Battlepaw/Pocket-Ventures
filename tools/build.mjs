import {spawnSync} from 'node:child_process';import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';
const result=spawnSync(process.execPath,['tools/diagnostics.mjs'],{stdio:'inherit'});if(result.status!==0)throw Error('Tests failed; build stopped');
const files=[];function walk(dir){for(const name of readdirSync(dir,{withFileTypes:true})){if(['data','dist','node_modules','.git'].includes(name.name))continue;const path=join(dir,name.name);if(name.isDirectory())walk(path);else files.push(path);}}walk('.');
const hashes=Object.fromEntries(files.sort().map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')]));mkdirSync('dist',{recursive:true});writeFileSync('dist/manifest.json',JSON.stringify({build:'0.3.0',runtime:process.version,files:hashes},null,2));
// Standard-library deterministic ZIP; no runtime dependency installation needed.
const zip=spawnSync('python',['-c',`import json,zipfile,pathlib
m=json.load(open('dist/manifest.json'))
with zipfile.ZipFile('dist/Pocket_Ventures_Engine_0.3.0.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in sorted(m['files']):
  i=zipfile.ZipInfo('pocket-ventures-engine/'+p,(2026,11,4,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,pathlib.Path(p).read_bytes())
 i=zipfile.ZipInfo('pocket-ventures-engine/BUILD_MANIFEST.json',(2026,11,4,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;z.writestr(i,pathlib.Path('dist/manifest.json').read_bytes())
`],{stdio:'inherit'});if(zip.status!==0)throw Error('ZIP failed');console.log('Build prepared: dist/Pocket_Ventures_Engine_0.3.0.zip');
