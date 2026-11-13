import {terrainPlan} from './earthworks.mjs';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {Store} from './store.mjs';
import {coordinate} from './commands.mjs';
import {advance,calendar} from './simulation.mjs';
import {RuleError} from './authority.mjs';
import {config} from './fixture.mjs';
import {economyLedger} from './economy.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function startServer({dbPath=resolve(root,'data/development.sqlite'),port=8080,host='127.0.0.1',publicOrigin,environment='development',keys,quiet=false,scenario='foundation'}={}) {
 if(publicOrigin)publicOrigin=new URL(publicOrigin).origin;
 const store=new Store(dbPath,environment,scenario),active=new Map();let checksRunning=false;
 if(!keys){const path=resolve(dirname(dbPath),'access-keys.json');
  if(existsSync(path))keys=JSON.parse(readFileSync(path));else{keys=Object.fromEntries(['alice','bob','visitor'].map(a=>[a,randomBytes(18).toString('hex')]));mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(keys,null,2),{mode:0o600});}
  if(!quiet)console.log(`Development access keys: ${path}`);
 }
 const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 async function body(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>8192)throw new RuleError('BODY_TOO_LARGE');}try{return JSON.parse(text);}catch{throw new RuleError('INVALID_JSON');}}
 const server=http.createServer(async(req,res)=>{
  try{
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'");
   if(req.headers.origin&&req.headers.origin!==(publicOrigin??`http://${req.headers.host}`))return json(res,403,{ok:false,code:'ORIGIN_REJECTED'});
   const url=new URL(req.url,'http://localhost');
   if(req.method==='GET'&&url.pathname==='/healthz')return json(res,200,{ok:true,build:'four-triangle-render-1'});
   if(req.method==='POST'&&url.pathname==='/api/v1/session'){
    const b=await body(req),expected=['alice','bob','visitor'].includes(b.actor)?keys[b.actor]:undefined;
    if(typeof b.key!=='string'||!expected||Buffer.byteLength(b.key)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(b.key),Buffer.from(expected)))return json(res,401,{ok:false,code:'INVALID_ACCESS_KEY'});
    return json(res,200,{token:store.login(b.actor),actor:b.actor});
   }
   if(url.pathname.startsWith('/api/')){
    const actor=store.actor(req.headers.authorization?.replace(/^Bearer /,''));
    if(!actor)return json(res,401,{ok:false,code:'UNAUTHENTICATED'});active.set(actor,Date.now());
    if(req.method==='GET'&&url.pathname==='/api/v1/world'){
     const w=store.read();return json(res,200,{protocol:1,build:'0.3.0',actor,world:w,calendar:calendar(w.clock.epoch,Date.now()),config});
    }
    if(req.method==='POST'&&url.pathname==='/api/v1/terrain-preview')return json(res,200,terrainPlan(store.read(),actor,await body(req)));
    if(req.method==='GET'&&url.pathname==='/api/v1/economy'){const w=store.read();return json(res,200,{ledger:economyLedger(w),economy:w.economy??null,version:w.version});}
    if(req.method==='GET'&&url.pathname==='/api/v1/test-report'){
     try{return json(res,200,JSON.parse(readFileSync(resolve(root,'evidence/test-results.json'))));}catch{return json(res,200,{status:'NOT_RUN',stdout:'Run npm run diagnostics or use the operator check button.'});}
    }
    if(req.method==='POST'&&url.pathname==='/api/v1/checks'){
     // Development operator role is separate from in-world ownership/governance.
     if(actor!=='alice')return json(res,403,{ok:false,code:'OPERATOR_REQUIRED'});
     if(checksRunning)return json(res,409,{ok:false,code:'CHECKS_RUNNING'});
     checksRunning=true;const child=spawn(process.execPath,['tools/diagnostics.mjs'],{cwd:root,stdio:'ignore',timeout:65000});
     child.once('error',()=>{checksRunning=false;if(!res.writableEnded)json(res,500,{ok:false,code:'CHECKS_FAILED_TO_START'});});
     child.once('exit',code=>{checksRunning=false;if(!res.writableEnded)json(res,200,{ok:code===0,exitCode:code});});return;
    }
    if(req.method==='GET'&&url.pathname==='/api/v1/diagnostics')return json(res,200,{build:'0.3.0',environment,schema:1,version:store.read().version,uptimeSeconds:process.uptime(),memoryBytes:process.memoryUsage().rss,scope:'development fixture; all inventory visible; no production privacy'});
    if(req.method==='POST'&&url.pathname==='/api/v1/command'){
     const result=coordinate(store,actor,await body(req));return json(res,result.ok?200:409,result);
    }
    return json(res,404,{ok:false,code:'NOT_FOUND'});
   }
   if(req.method!=='GET')return json(res,405,{ok:false,code:'METHOD_NOT_ALLOWED'});
   const path=url.pathname==='/'?(scenario==='founder'?'client/founder.html':'client/index.html'):url.pathname.startsWith('/shared/')?url.pathname.slice(1):`client/${url.pathname.slice(1)}`;
   const full=resolve(root,path);
   if(!full.startsWith(resolve(root,'client')+'/')&&!full.startsWith(resolve(root,'shared')+'/'))return json(res,404,{ok:false});
   const ext=full.split('.').pop();if(!['html','mjs','css'].includes(ext))return json(res,404,{ok:false});
   try{const file=readFileSync(full);res.writeHead(200,{'Content-Type':{html:'text/html',mjs:'text/javascript',css:'text/css'}[ext],'Cache-Control':'no-store'});res.end(file);}catch{json(res,404,{ok:false,code:'NOT_FOUND'});}
  }catch(e){json(res,e instanceof RuleError?400:500,{ok:false,code:e.code??'INTERNAL_ERROR',message:e instanceof RuleError?e.message:'See server diagnostics'});if(!(e instanceof RuleError))console.error(e);}
 });
 const interval=setInterval(()=>{try{const online=new Set([...active].filter(([,time])=>Date.now()-time<2000).map(([id])=>id));advance(store,Date.now(),online);}catch(e){console.error('SCHEDULER_FAILED',e);}},250);
 server.listen(port,host,()=>{if(!quiet)console.log(JSON.stringify({status:'ready',build:'0.3.0',url:publicOrigin??`http://${host}:${server.address().port}`,environment}));});
 return {server,store,close:()=>new Promise(resolve=>{clearInterval(interval);server.close(()=>{store.close();resolve();});server.closeAllConnections();})};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const economy=process.argv.includes('--economy'),founder=process.argv.includes('--founder');
 const hosted=Boolean(process.env.RENDER_EXTERNAL_URL);
 const keys=process.env.PV_ACCESS_KEYS_JSON?JSON.parse(process.env.PV_ACCESS_KEYS_JSON):undefined;
 if(hosted&&(!keys||['alice','bob','visitor'].some(a=>typeof keys[a]!=='string'||keys[a].length<16)))throw new Error('Hosted test requires three access keys of at least 16 characters');
 const app=startServer({host:process.env.PV_HOST??(hosted?'0.0.0.0':'127.0.0.1'),publicOrigin:process.env.PV_PUBLIC_ORIGIN??process.env.RENDER_EXTERNAL_URL,keys,dbPath:process.env.PV_DB??(founder?resolve(root,'data/founder/world.sqlite'):economy?resolve(root,'data/economy/world.sqlite'):undefined),port:Number(process.env.PORT??(founder?8082:economy?8081:8080)),environment:process.env.PV_ENV??'development',scenario:founder?'founder':economy?'economy':'foundation'});
 for(const sig of ['SIGTERM','SIGINT'])process.on(sig,async()=>{await app.close();process.exit();});
}
