import assert from 'node:assert/strict';
import {once} from 'node:events';
import http from 'node:http';
import {spawn, spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes, createHash} from 'node:crypto';
import {startServer} from '../../server/main.mjs';
import {surface} from '../../shared/geometry.mjs';
import {prepareTrial} from './fixture.mjs';
import {makeVectors} from './make-vectors.mjs';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const evidence=resolve(repo,'evidence/godot');
const temporary=mkdtempSync(join(tmpdir(),'pv-godot-validation-'));
mkdirSync(evidence,{recursive:true});
const suites=[];
const report={schema:1,ranAt:new Date().toISOString(),baseline:'59100cc840845abc79388ac038d6f2adad9983ae',
  node:process.version,suites,scope:{streaming:'Bounded client mesh/collision streaming; four-chunk finite fixture; full-world HTTP snapshots remain',android:'NOT TESTED',capacity:'NOT TESTED',
    artApproval:'UNAPPROVED ENGINEERING FIXTURES',deployment:'NOT PERFORMED'}};

async function run(command,args,label) {
  const child=spawn(command,args,{cwd:repo,env:process.env,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';
  child.stdout.on('data',b=>stdout+=b); child.stderr.on('data',b=>stderr+=b);
  const timeout=setTimeout(()=>child.kill('SIGTERM'),45000);
  const [code]=await once(child,'exit');clearTimeout(timeout);
  writeFileSync(resolve(evidence,label+'.log'),stdout+stderr);
  assert.equal(code,0,`${label}: exit ${code}\n${stdout.slice(-1500)}\n${stderr.slice(-1500)}`);
  assert.ok(!/SCRIPT ERROR|Parse Error|Failed to load script/.test(stdout+stderr),`${label}: script error`);
  return {stdout,stderr};
}

async function godot(script,args,label) {
  const result=await run(process.env.PV_GODOT_BIN??'godot',['--headless','--path','godot','--script',script,'--',...args],label);
  const line=result.stdout.split('\n').find(x=>x.startsWith('PV_RESULT '));
  assert.ok(line,`${label}: missing executed result`);
  const suite=JSON.parse(line.slice(10));suites.push(suite);
  assert.equal(suite.status,'PASS',JSON.stringify(suite.failures));
  console.log(`${label}: PASS (${suite.checks} assertions)`);
  return suite;
}

class Probe {
  static all=[];
  constructor(actor,configPath) {
    this.actor=actor;this.inbox=join(temporary,`${actor}-${randomBytes(4).toString('hex')}.op`);
    this.waiters=new Map(); this.sequence=0; this.log='';
    this.ready=new Promise((resolveReady,rejectReady)=>{this.resolveReady=resolveReady;this.rejectReady=rejectReady;});
    this.child=spawn(process.env.PV_GODOT_BIN??'godot',['--headless','--path','godot','--script','res://tests/client_probe.gd','--',
      `--config=${configPath}`,`--actor=${actor}`,`--inbox=${this.inbox}`],{cwd:repo,stdio:['ignore','pipe','pipe']});
    Probe.all.push(this);
    const lines=createInterface({input:this.child.stdout});
    lines.on('line',line=>{
      this.log+=line+'\n';
      if(line.startsWith('PV_PROBE_READY '))this.resolveReady(JSON.parse(line.slice(15)));
      if(line.startsWith('PV_PROBE ')){
        const result=JSON.parse(line.slice(9)),pending=this.waiters.get(result.id);
        if(pending){clearTimeout(pending.timer);this.waiters.delete(result.id);pending.resolve(result.response);}
      }
    });
    this.child.stderr.on('data',b=>this.log+=b);
    this.child.on('exit',code=>{
      this.rejectReady(Error(`Probe ${actor} exited ${code}: ${this.log.slice(-1800)}`));
      for(const pending of this.waiters.values()){clearTimeout(pending.timer);pending.reject(Error(`Probe ${actor} exited`));}
      this.waiters.clear();
    });
  }
  call(operation) {
    const id=`${this.actor}:${++this.sequence}`;
    return new Promise((resolveCall,rejectCall)=>{
      const timer=setTimeout(()=>{this.waiters.delete(id);rejectCall(Error(`Probe timeout ${id}: ${this.log.slice(-2000)}`));},9000);
      this.waiters.set(id,{resolve:resolveCall,reject:rejectCall,timer});
      writeFileSync(this.inbox+'.tmp',JSON.stringify({id,...operation}),{mode:0o600});renameSync(this.inbox+'.tmp',this.inbox);
    });
  }
  async stop() {
    if(this.child.exitCode!==null||this.child.signalCode!==null)return;
    this.child.kill('SIGTERM');await once(this.child,'exit');
  }
}

let app,proxy;
let dropNextCommand=false;
let invalidNextReceipt=false;
try {
  const baseline=await run(process.execPath,['--test',...readdirSync(resolve(repo,'tests')).filter(x=>x.endsWith('.test.mjs')).map(x=>'tests/'+x)],'baseline');
  const pass=Number(baseline.stdout.match(/pass (\d+)/)?.[1]??baseline.stdout.match(/# pass (\d+)/)?.[1]);
  assert.ok(pass>0,'Baseline count missing');
  suites.push({suite:'existing-javascript',status:'PASS',tests:pass});
  console.log(`existing-javascript: PASS (${pass} tests)`);

  const reexport=resolve(temporary,'reexport');
  const result=await run(process.env.PV_BLENDER_BIN??'blender',['--background','assets_source/blender/pv_trial.blend',
    '--python-exit-code','1','--python','tools/blender/build_trial.py','--','--reexport','--output',reexport],'blender-reexport');
  const manifest=JSON.parse(readFileSync(resolve(repo,'godot/assets/trial/manifest.json')));
  const reproduced=JSON.parse(readFileSync(resolve(reexport,'manifest.json')));
  for(const asset of manifest.assets){
    const again=reproduced.assets.find(a=>a.id===asset.id);
    assert.deepEqual(again.blender_bounds_z_up_m,asset.blender_bounds_z_up_m,'Bounds changed after reopening .blend');
    assert.equal(again.ground_anchor_node,asset.ground_anchor_node,'Ground anchor changed');
    assert.equal(again.sha256,asset.sha256,'Re-exported GLB is not byte identical');
  }
  suites.push({suite:'blender-reexport',status:'PASS',assets:2,checks:6,byteIdentical:true,blender:manifest.blender_version,
    warnings:result.stdout.includes('Draco mesh compression is not available')?['Optional Draco library unavailable; compression disabled']:[]});
  console.log('blender-reexport: PASS (reopened .blend; identical GLBs)');

  await run(process.env.PV_GODOT_BIN??'godot',['--headless','--path','godot','--editor','--import','--quit'],'godot-import');
  const vectors=resolve(evidence,'geometry-vectors.json');makeVectors(vectors);
  await godot('res://tests/geometry_test.gd',[`--vectors=${vectors}`],'geometry-and-physics');
  await godot('res://tests/streaming_test.gd',[`--vectors=${vectors}`],'terrain-streaming');
  await godot('res://tests/asset_test.gd',[],'blender-import');

  const keys=Object.fromEntries(['alice','bob','visitor'].map(a=>[a,randomBytes(24).toString('hex')]));
  const dbPath=resolve(temporary,'world.sqlite');
  app=startServer({dbPath,port:0,environment:'test',keys,quiet:true});prepareTrial(app.store);
  await once(app.server,'listening');
  const backendPort=app.server.address().port;
  proxy=http.createServer(async(req,res)=>{
    try {
      const chunks=[];for await(const b of req)chunks.push(b);
      const body=Buffer.concat(chunks);
      const headers={'Content-Type':'application/json'};
      if(req.headers.authorization)headers.Authorization=req.headers.authorization;
      const upstream=await fetch(`http://127.0.0.1:${backendPort}${req.url}`,{method:req.method,headers,
        ...(req.method==='POST'?{body}:{}),signal:AbortSignal.timeout(3000)});
      const bytes=Buffer.from(await upstream.arrayBuffer());
      if(dropNextCommand&&req.url==='/api/v1/command'&&upstream.status===200){dropNextCommand=false;res.destroy();return;}
      if(invalidNextReceipt&&req.url==='/api/v1/command'&&upstream.status===200){invalidNextReceipt=false;
        res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:'unknown'}));return;}
      res.writeHead(upstream.status,{'Content-Type':'application/json'});res.end(bytes);
    }catch {res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,code:'TEST_BACKEND_OFFLINE'}));}
  });
  proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
  const configPath=resolve(temporary,'session.json');
  writeFileSync(configPath,JSON.stringify({server:`http://127.0.0.1:${proxy.address().port}`,keys,state_dir:temporary}),{mode:0o600});
  let a=new Probe('alice',configPath);const b=new Probe('bob',configPath);
  await Promise.all([a.ready,b.ready]);
  const checks=[];
  const check=(description,actual,expected)=>{assert.deepEqual(actual,expected,description);checks.push(description);};
  let [wa,wb]=await Promise.all([a.call({kind:'world'}),b.call({kind:'world'})]);
  check('Independent Godot clients receive identical authoritative terrain',wa.world.terrain,wb.world.terrain);
  check('Building test footprint is level',new Set(['29,31','30,31','30,32','29,32'].map(k=>wa.world.terrain[k])).size,1);
  const startSoil=wa.world.inventories.alice.soil;
  const edit={type:'earthwork',cx:32,cy:32,delta:100,expectedVersion:wa.world.version,requestId:'godot:border:one'};
  check('Godot client can commit a 100 mm shared-corner edit',(await a.call({kind:'command',command:edit})).ok,true);
  wb=await b.call({kind:'world'});
  check('Second Godot client observes edited corner',wb.world.terrain['32,32'],100);
  check('Authoritative soil is charged once across four tiles',wb.world.inventories.alice.soil,startSoil-4800);
  check('All four adjacent cover cells change', ['31,31','32,31','31,32','32,32'].map(k=>wb.world.cover[k]),['dirt','dirt','dirt','dirt']);
  const repeat=await a.call({kind:'command',command:edit});
  check('Identical Godot command returns replay receipt',repeat.replayed,true);
  const same=(await b.call({kind:'world'})).world;
  check('Replay does not charge soil twice',same.inventories.alice.soil,startSoil-4800);
  const race=await Promise.all([a.call({kind:'command',command:{type:'take',object:'crate',item:'wood',quantity:1,requestId:'godot:race:a'}}),
    b.call({kind:'command',command:{type:'take',object:'crate',item:'wood',quantity:1,requestId:'godot:race:b'}})]);
  check('Concurrent Godot clients cannot both spend one unit',race.filter(r=>r.ok).length,1);
  check('Losing concurrent claim is rejected',race.filter(r=>!r.ok).length,1);
  wa=await a.call({kind:'world'});
  const blocked=await a.call({kind:'command',command:{type:'earthwork',cx:29,cy:31,delta:100,expectedVersion:wa.world.version,requestId:'godot:foundation:blocked'}});
  check('Building support rejects terrain changes',blocked.code,'PROTECTED_TILE');
  const stale=await b.call({kind:'command',command:{type:'earthwork',cx:32,cy:32,delta:100,expectedVersion:0,requestId:'godot:stale'}});
  check('Stale world revision is rejected',stale.code,'CONFLICT');
  const versionBeforeTurn=wa.world.version;
  const lost={type:'rotate',object:'crate',expectedVersion:wa.world.objects.crate.version,requestId:'godot:lost:response'};
  dropNextCommand=true;
  const lostResponse=await a.call({kind:'command',command:lost});
  check('Committed but lost response remains uncertain',lostResponse.transport_error,true);
  check('Uncertain command is retained on disk',(await a.call({kind:'pending'})).pending.requestId,lost.requestId);
  await a.stop();a=new Probe('alice',configPath);
  check('New Godot process restores the exact pending identity',(await a.ready).pending,true);
  check('New process resends original command once',(await a.call({kind:'retry'})).replayed,true);
  wa=await a.call({kind:'world'});
  check('Lost response did not cause a second world mutation',wa.world.version,versionBeforeTurn+1);
  check('Definitive recovery clears persisted outbox',(await a.call({kind:'pending'})).pending,{});
  invalidNextReceipt=true;
  const uncertain={type:'rotate',object:'crate',expectedVersion:wa.world.objects.crate.version,requestId:'godot:invalid:receipt'};
  check('Malformed gateway receipt remains uncertain',(await a.call({kind:'command',command:uncertain})).code,'INVALID_RECEIPT');
  check('Malformed receipt does not erase pending identity',(await a.call({kind:'pending'})).pending.requestId,uncertain.requestId);
  check('Malformed receipt recovers without duplicate mutation',(await a.call({kind:'retry'})).replayed,true);
  wa=await a.call({kind:'world'});
  const persisted=structuredClone(wa.world);
  await app.close();app=null;
  const offlineCommand={type:'rotate',object:'crate',expectedVersion:persisted.objects.crate.version,requestId:'godot:offline:retained'};
  const offline=await b.call({kind:'command',command:offlineCommand});
  check('Server outage retains pending Godot command',offline.transport_error,true);
  check('Offline outbox keeps its request identity',(await b.call({kind:'pending'})).pending.requestId,offlineCommand.requestId);
  app=startServer({dbPath,port:backendPort,environment:'test',keys,quiet:true});prepareTrial(app.store);await once(app.server,'listening');
  wb=await b.call({kind:'world'});
  check('Godot credentials reconnect after server restart',wb.world.terrain,persisted.terrain);
  check('Persisted soil survives restart',wb.world.inventories,persisted.inventories);
  check('Queued offline command commits after restart',(await b.call({kind:'retry'})).ok,true);
  check('Pre-restart terrain command still replays',(await a.call({kind:'command',command:edit})).replayed,true);
  const forged=await b.call({kind:'raw',command:{protocol:99,requestId:'godot:protocol',type:'move',x:127,y:125}});
  check('Protocol mismatch is rejected',forged.code,'PROTOCOL_MISMATCH');
  const visitor=new Probe('visitor',configPath);await visitor.ready;
  const noGrant=await visitor.call({kind:'command',command:{type:'earthwork',cx:32,cy:32,delta:100,
    expectedVersion:app.store.read().version,requestId:'godot:visitor:denied'}});
  check('Visitor cannot bypass authoritative permissions',noGrant.code,'FORBIDDEN');
  [wa,wb]=await Promise.all([a.call({kind:'world'}),b.call({kind:'world'})]);
  check('Both Godot clients converge after recovery',wa.world,wb.world);
  check('Client-adapter test has not replaced authoritative surface',surface(wa.world.terrain,128,128),.1);
  suites.push({suite:'godot-http-multiplayer',status:'PASS',checks:checks.length,cases:checks,clients:2,
    additionalPermissionProbe:'visitor',restart:true,lostResponseRecovery:true});
  console.log(`godot-http-multiplayer: PASS (${checks.length} checks)`);
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=String(error.stack??error);console.error(report.error);process.exitCode=1;
}finally{
  await Promise.allSettled(Probe.all.map(p=>p.stop()));
  if(proxy){await new Promise(resolveClose=>{proxy.close(resolveClose);proxy.closeAllConnections();});}
  if(app)await app.close();
  // Probe transcripts can contain sessions in request bodies only inside memory; do not persist them.
  writeFileSync(resolve(evidence,'test-report.json'),JSON.stringify(report,null,2)+'\n');
  rmSync(temporary,{recursive:true,force:true});
}
