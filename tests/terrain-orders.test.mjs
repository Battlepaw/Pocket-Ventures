import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../server/store.mjs';
import {coordinate} from '../server/commands.mjs';
import {advance} from '../server/simulation.mjs';
import {terrainPlan} from '../server/earthworks.mjs';
import {flat} from '../shared/geometry.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'pv-earth-')),path=join(dir,'world.sqlite');let store=new Store(path,'test'),time=store.read().clock.epoch,seq=0;
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 return {get w(){return store.read();},save:w=>store.save(w),reopen(){store.close();store=new Store(path,'test');},tick(online=[]){time+=2100;advance(store,time,new Set(online));},send(c,actor='alice'){return coordinate(store,actor,{protocol:1,requestId:'r'+(++seq),expectedVersion:store.read().version,...c},time);}};
}
const shape={type:'terrainOrder',mode:'dig',start:[31,31],end:[32,32],offlineAuthorized:true};
test('Area preview spans four chunks without mutation; partial progress, replay and restart conserve soil',t=>{
 const f=fixture(t),before=f.w,plan=terrainPlan(before,'alice',shape);
 assert.deepEqual(before,f.w);assert.equal(plan.tiles.length,9);assert.equal(plan.cut,19200);
 const command={...shape,requestId:'area',expectedVersion:before.version};
 assert.equal(f.send(command).ok,true);f.tick();f.reopen();assert.equal(f.send(command).replayed,true);
 for(let i=0;i<4;i++)f.tick();
 const w=f.w;assert.equal(w.workOrders['terrain:alice:area'].done,4);assert.equal(w.inventories.alice.soil-before.inventories.alice.soil,19200);
 assert.ok(flat(w.terrain,31,31));assert.equal(w.terrain['32,32'],-100);
 assert.equal(f.send({...shape,mode:'level',reference:[30,30]}).ok,true);
 for(let i=0;i<4;i++)f.tick();assert.equal(f.w.inventories.alice.soil,before.inventories.alice.soil);assert.equal(f.w.terrain['32,32'],0);
});
test('Selection conflicts, visitor, opt-in absence and owner cancellation',t=>{
 const f=fixture(t);assert.equal(f.send(shape,'visitor').code,'FORBIDDEN');
 assert.equal(f.send({...shape,offlineAuthorized:false,requestId:'area'}).ok,true);
 assert.equal(f.send(shape,'bob').code,'CORNER_RESERVED');
 assert.equal(f.send({type:'earthwork',cx:32,cy:32,delta:-100},'bob').code,'CORNER_RESERVED');
 f.tick();assert.equal(f.w.workOrders['terrain:alice:area'].done,0);f.tick(['alice']);
 assert.equal(f.send({type:'cancelTerrain',orderId:'terrain:alice:area'},'bob').code,'FORBIDDEN');
 assert.equal(f.send({type:'cancelTerrain',orderId:'terrain:alice:area'}).ok,true);f.tick();assert.equal(f.w.workOrders['terrain:alice:area'].done,1);
});
test('New obstruction blocks the next increment without partial mutation or material loss',t=>{
 const f=fixture(t);f.send({...shape,requestId:'area'});f.tick();
 const w=f.w;w.obstacles.push('30,32');f.save(w);f.tick();
 assert.equal(f.w.workOrders['terrain:alice:area'].reason,'PROTECTED_TILE');assert.deepEqual(f.w.terrain,w.terrain);assert.deepEqual(f.w.inventories,w.inventories);
});

test('Reference grade crosses chunk seam with balanced cut/fill and survives restart',t=>{
 const f=fixture(t), before=f.w;
 const grade={...shape,mode:'grade',start:[30,31],end:[32,32],reference:[31,31],axis:'x',sign:1};
 const plan=terrainPlan(before,'alice',grade);
 assert.equal(plan.cut,9600);assert.equal(plan.fill,9600);
 assert.equal(f.send(grade).ok,true);f.tick();f.reopen();
 for(let i=0;i<4;i++)f.tick();
 for(const y of [31,32])for(let x=30;x<=32;x++)assert.equal(f.w.terrain[x+','+y]??0,(x-31)*100);
 assert.equal(f.w.inventories.alice.soil,before.inventories.alice.soil);
});
test('Descending Y grade validates its reference and neighboring protected tiles before queueing',t=>{
 const f=fixture(t), g={...shape,mode:'grade',axis:'y',sign:-1,reference:[31,31]};
 assert.equal(terrainPlan(f.w,'alice',g).cut,9600);
 assert.equal(f.send({...g,reference:[31,30]}).code,'REFERENCE_OUTSIDE_GRADE');
 assert.equal(f.send({...g,sign:999}).code,'INVALID_GRADE');
 const w=f.w;w.protectedTiles.push('32,32');f.save(w);
 assert.equal(f.send(g).code,'PROTECTED_TILE');assert.deepEqual(f.w,w);
});
