import test from 'node:test';import assert from 'node:assert/strict';import {once} from 'node:events';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {startServer} from '../server/main.mjs';
test('Two HTTP clients: authentication, concurrency, replay, reconnect, restart and input rejection',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pv-http-'));const opts={dbPath:join(dir,'world.sqlite'),port:0,environment:'test',keys:{alice:'key-a',bob:'key-b',visitor:'key-v'},quiet:true};let app=startServer(opts);await once(app.server,'listening');const port=app.server.address().port,url=`http://127.0.0.1:${port}`;
 t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 async function call(path,token,body){const r=await fetch(url+'/api/v1/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Connection:'close',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
 assert.equal((await call('world')).status,401);assert.equal((await call('session',null,{actor:'alice',key:'bad'})).status,401);
 const a=(await call('session',null,{actor:'alice',key:'key-a'})).data.token,b=(await call('session',null,{actor:'bob',key:'key-b'})).data.token,v=(await call('session',null,{actor:'visitor',key:'key-v'})).data.token;
 const request={protocol:1,requestId:'race',type:'take',object:'crate',item:'wood',quantity:1};const results=await Promise.all([call('command',a,request),call('command',b,request)]);assert.equal(results.filter(r=>r.data.ok).length,1);assert.equal(results.filter(r=>r.data.code==='INSUFFICIENT_STOCK').length,1);
 assert.equal((await call('command',a,request)).data.replayed,true);assert.equal((await call('command',v,{protocol:1,requestId:'denied',type:'rotate',object:'crate',expectedVersion:0})).data.code,'FORBIDDEN');
 assert.deepEqual((await call('world',a)).data.world,(await call('world',b)).data.world);
 await app.close();app=startServer({...opts,port});await once(app.server,'listening');assert.equal((await call('command',a,request)).data.replayed,true);assert.equal((await call('world',b)).data.world.inventories.crate.wood,0);
 const hostile=await fetch(url+'/api/v1/command',{method:'POST',headers:{Origin:'https://untrusted.invalid',Authorization:`Bearer ${a}`},body:'{}'});assert.equal(hostile.status,403);
 const malformed=await fetch(url+'/api/v1/command',{method:'POST',headers:{Authorization:`Bearer ${a}`},body:'{bad'});assert.equal(malformed.status,400);
 assert.equal((await call('checks',b,{})).status,403);assert.equal((await fetch(url+'/diagnostics.html')).status,200);assert.equal((await fetch(url+'/server/store.mjs')).status,404);assert.equal((await fetch(url+'/shared/geometry.mjs')).status,200);
});

test('Hosted HTTPS origin works while hostile and forged forwarded origins stay rejected',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pv-hosted-'));
 const app=startServer({dbPath:join(dir,'world.sqlite'),port:0,host:'0.0.0.0',publicOrigin:'https://preview.example',environment:'test',keys:{alice:'hosted-key',bob:'b',visitor:'v'},quiet:true});
 await once(app.server,'listening');t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 assert.equal(app.server.address().address,'0.0.0.0');
 const url=`http://127.0.0.1:${app.server.address().port}`;
 assert.equal((await fetch(url+'/healthz')).status,200);
 for(const [origin,status] of [['https://preview.example',200],['https://hostile.example',403],[url,403]]){
  const r=await fetch(url+'/api/v1/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Forwarded-Host':'hostile.example','X-Forwarded-Proto':'https'},body:JSON.stringify({actor:'alice',key:'hosted-key'})});
  assert.equal(r.status,status);
 }
 assert.equal((await fetch(url+'/api/v1/world')).status,401);
});
