import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {validateManifest} from '../assets.mjs';
const [input,dest]=process.argv.slice(2);if(!input||!dest)throw Error('Usage: node tools/asset-bench/import-draft.mjs asset-draft.json NEW-folder');
const a=JSON.parse(readFileSync(input,'utf8'));if(a.format!=='pv.asset-bench/1'||a.status!=='candidate'||!/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(a.png)||a.png.length>1500000)throw Error('Invalid draft');
const png=Buffer.from(a.png.split(',')[1],'base64'),width=png.readUInt32BE(16),height=png.readUInt32BE(20);
if(!width||!height||width>256||height>256||!Array.isArray(a.anchorPx)||a.anchorPx.length!==2||!a.anchorPx.every((n,i)=>Number.isInteger(n)&&n>=0&&n<[width,height][i]))throw Error('Invalid dimensions or anchor');
const rec={id:a.id,status:'candidate',sourceRef:a.sourceRef,sourceVersion:a.sourceVersion,runtime:{purpose:'isolated visual testing only'},variants:[{texture:'sprite.png',frame:{x:0,y:0,width,height},orientation:a.orientation,anchorPx:a.anchorPx,worldSizeM:a.worldSizeM}]};
mkdirSync(dest);writeFileSync(join(dest,'sprite.png'),png);const m=validateManifest({schema:1,assets:[rec]},resolve(dest),{candidateOnly:true});writeFileSync(join(dest,'manifest.json'),JSON.stringify(m,null,2));console.log('Candidate checked; production export remains blocked.');
