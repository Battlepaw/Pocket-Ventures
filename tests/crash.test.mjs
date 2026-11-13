import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {once} from 'node:events';import {mkdtempSync,readFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {Store} from '../server/store.mjs';
test('Acknowledged command survives abrupt process kill and reopens with receipt',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pv-kill-')),path=join(dir,'world.sqlite');
 const child=spawn(process.execPath,['server/main.mjs'],{env:{...process.env,PV_DB:path,PV_ENV:'test',PORT:'0'},stdio:['ignore','pipe','pipe']});
 try{
  const url=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('Server readiness timeout')),10000);child.once('error',reject);child.stdout.on('data',chunk=>{out+=chunk;for(const line of out.split('\n'))if(line.startsWith('{')){try{const r=JSON.parse(line);if(r.status==='ready'){clearTimeout(timer);resolve(r.url);}}catch{}}});});
  const keys=JSON.parse(readFileSync(join(dir,'access-keys.json')));
  const session=await (await fetch(url+'/api/v1/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({actor:'alice',key:keys.alice})})).json();
  const r=await (await fetch(url+'/api/v1/command',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.token}`},body:JSON.stringify({protocol:1,requestId:'kill-test',type:'rotate',object:'crate',expectedVersion:0})})).json();assert.equal(r.ok,true);
  const exit=once(child,'exit');child.kill('SIGKILL');await exit;
  const s=new Store(path,'test');assert.equal(s.read().objects.crate.orientation,1);assert.equal(s.actor(session.token),'alice');assert.ok(s.db.prepare('SELECT id FROM requests WHERE id=?').get('kill-test'));s.close();
 }finally{if(child.exitCode===null&&!child.killed)child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});}
});
