import {readFileSync,writeFileSync} from 'node:fs';import {resolve,dirname} from 'node:path';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';
export function validateManifest(manifest,base,{candidateOnly=false}={}){
 if(manifest.schema!==1||!Array.isArray(manifest.assets))throw Error('Unsupported asset manifest');const ids=new Set();
 for(const a of manifest.assets){
  if(typeof a.id!=='string'||ids.has(a.id))throw Error('Missing or duplicate asset identity');ids.add(a.id);
  if(!(candidateOnly?['candidate']:['validated','exported']).includes(a.status))throw Error(`${a.id}: concept or planned asset cannot ship`);
  if(!a.sourceRef||!a.sourceVersion||!a.runtime||!Array.isArray(a.variants)||!a.variants.length)throw Error(`${a.id}: missing provenance or runtime variants`);
  for(const v of a.variants){
   if(typeof v.texture!=='string'||!v.texture.endsWith('.png'))throw Error('Local PNG texture required');
   const path=resolve(base,v.texture);if(!path.startsWith(resolve(base)+'/'))throw Error('Texture outside asset root');const png=readFileSync(path);
   if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG header');
   const width=png.readUInt32BE(16),height=png.readUInt32BE(20),f=v.frame;
   if(!f||![f.x,f.y,f.width,f.height].every(Number.isSafeInteger)||f.x<0||f.y<0||f.width<=0||f.height<=0||f.x+f.width>width||f.y+f.height>height)throw Error('Frame outside texture');
   if(!Array.isArray(v.anchorPx)||v.anchorPx.length!==2||!v.anchorPx.every(Number.isFinite))throw Error('Missing anchor');
   if(!Array.isArray(v.worldSizeM)||v.worldSizeM.length!==3||!v.worldSizeM.every(n=>Number.isFinite(n)&&n>0))throw Error('Missing physical size');
   if(!Number.isInteger(v.orientation)||v.orientation<0||v.orientation>3)throw Error('Missing orientation');
   v.checksum=createHash('sha256').update(png).digest('hex');
  }
 }return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [, ,input,output]=process.argv;if(!input||!output)throw Error('Usage: node tools/assets.mjs manifest.json output.json');
 const result=validateManifest(JSON.parse(readFileSync(input)),dirname(resolve(input)));writeFileSync(output,JSON.stringify(result,null,2));console.log(`Validated ${result.assets.length} assets. Visual approval must be verified separately.`);
}
