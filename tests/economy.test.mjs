import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {Store} from '../server/store.mjs';import {coordinate} from '../server/commands.mjs';import {advance} from '../server/simulation.mjs';import {available} from '../server/authority.mjs';import {economyLedger,economyConfig as cfg} from '../server/economy.mjs';
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'pv-economy-')),path=join(dir,'world.sqlite');const s=new Store(path,'test','economy');t.after(()=>{try{s.close();}catch{}rmSync(dir,{recursive:true,force:true});});return {s,path,now:s.read().clock.epoch};}
let seq=0;function run(s,actor,c,now){return coordinate(s,actor,{protocol:1,requestId:`e${++seq}`,...c},now);}
const money=w=>Object.values(w.inventories).reduce((n,i)=>n+(i.iron??0),0);
const material=w=>Object.values(w.inventories).reduce((n,i)=>n+(i.wood??0)+(i.plank??0),0)+(w.economy?.consumed.plank??0);
function contract(s,now,id='order'){assert.equal(run(s,'bob',{type:'postContract',buyer:'south',quantity:2,requestId:id},now).ok,true);return `contract:bob:${id}`;}
test('Two funded purchases cannot reserve the same treasury; posting replay does not double reserve',t=>{const {s,now}=fixture(t);assert.equal(run(s,'alice',{type:'postContract',buyer:'south',quantity:4,requestId:'fund'},now).ok,true);assert.equal(available(s.read(),'south','iron'),100);assert.equal(run(s,'bob',{type:'postContract',buyer:'south',quantity:2},now).code,'UNFUNDED_CONTRACT');assert.equal(run(s,'alice',{type:'postContract',buyer:'south',quantity:4,requestId:'fund'},now).replayed,true);assert.equal(available(s.read(),'south','iron'),100);});
test('Production reserves actual inputs, respects workshop capacity and completes once',t=>{const {s,now}=fixture(t),before=material(s.read());assert.equal(run(s,'alice',{type:'produce',settlement:'north'},now).ok,true);assert.equal(available(s.read(),'north','wood'),6);assert.equal(run(s,'bob',{type:'produce',settlement:'north'},now).code,'WORKSHOP_BUSY');advance(s,now+cfg.productionMs);advance(s,now+cfg.productionMs);assert.equal(s.read().inventories.north.wood,6);assert.equal(s.read().inventories.north.plank,6);assert.equal(material(s.read()),before);const w=s.read();w.inventories.north.wood=0;s.save(w);assert.equal(run(s,'alice',{type:'produce',settlement:'north'},now+cfg.productionMs).code,'INSUFFICIENT_STOCK');});
test('Shipment removes supplier stock immediately and delivers stock/payment atomically once',t=>{const {s,now}=fixture(t),before=s.read(),id=contract(s,now);assert.equal(run(s,'alice',{type:'dispatch',supplier:'north',contractId:id,requestId:'load'},now).ok,true);let w=s.read();assert.equal(w.inventories.north.plank,2);assert.equal(w.inventories.south.plank,0);assert.equal(w.economy.shipments['shipment:alice:load'].cargoOwner,'north');assert.equal(w.inventories['shipment:alice:load'].plank,2);assert.equal(run(s,'bob',{type:'dispatch',supplier:'north',contractId:id},now).code,'CONTRACT_UNAVAILABLE');advance(s,now+cfg.deliveryMs-1);assert.equal(s.read().inventories.south.plank,0);advance(s,now+cfg.deliveryMs);advance(s,now+cfg.deliveryMs);w=s.read();assert.equal(w.inventories.south.plank,2);assert.equal(w.inventories.north.iron,400);assert.equal(w.inventories.south.iron,300);assert.equal(w.inventories['shipment:alice:load'].plank,0);assert.equal(w.economy.contracts[id].status,'complete');assert.equal(money(w),money(before));assert.equal(material(w),material(before));});
test('Delivery rollback preserves cargo if payment reservation is invalid',t=>{const {s,now}=fixture(t),id=contract(s,now);run(s,'alice',{type:'dispatch',supplier:'north',contractId:id},now);const w=s.read();w.inventories.south.iron=0;s.save(w);assert.throws(()=>advance(s,now+cfg.deliveryMs));assert.deepEqual(s.read(),w);});
test('Expired unaccepted contracts release funds',t=>{const {s,now}=fixture(t),id=contract(s,now);advance(s,now+cfg.contractExpiryMs);assert.equal(s.read().economy.contracts[id].status,'expired');assert.equal(available(s.read(),'south','iron'),500);});
test('Offline consumption produces persistent shortages without replenishing stock or money',t=>{const {s,now}=fixture(t),before=s.read();advance(s,now+60000);const w=s.read();assert.equal(w.inventories.north.plank,0);assert.equal(w.inventories.south.plank,0);assert.equal(w.economy.settlements.south.unmet,6);assert.equal(money(w),money(before));assert.equal(material(w),material(before));const snapshot=structuredClone(w);advance(s,now+60000);assert.deepEqual(s.read(),snapshot);assert.equal(economyLedger(w).find(x=>x.id==='south').shortage,1);});
test('Bounded catch-up converges to incremental processing and uses canonical ledgers',t=>{const {s:a,now}=fixture(t),{s:b}=fixture(t);b.save(a.read());for(let i=1;i<=120;i++)advance(a,now+i*cfg.consumptionMs);for(let i=0;i<3;i++)advance(b,now+120*cfg.consumptionMs);assert.deepEqual(a.read(),b.read());const ledger=economyLedger(a.read());ledger[0].stock.iron=999999;assert.notEqual(a.read().inventories.north.iron,999999);});
test('Pending funded shipment and receipts survive reopen, with no fixture reseeding',t=>{const {s,path,now}=fixture(t),id=contract(s,now);run(s,'alice',{type:'dispatch',supplier:'north',contractId:id,requestId:'persist'},now);s.close();const reopened=new Store(path,'test','economy');try{assert.equal(available(reopened.read(),'south','iron'),300);assert.equal(run(reopened,'alice',{type:'dispatch',supplier:'north',contractId:id,requestId:'persist'},now).replayed,true);advance(reopened,now+cfg.deliveryMs);assert.equal(reopened.read().inventories.south.iron,300);assert.equal(reopened.read().inventories.north.iron,400);}finally{reopened.close();}});
test('Scenario guard refuses adding economic fixture to an existing foundation DB',t=>{const {s,path}=fixture(t);assert.throws(()=>new Store(path,'test','foundation'),/Scenario mismatch/);assert.equal(run(s,'visitor',{type:'produce',settlement:'north'},s.read().clock.epoch).code,'FORBIDDEN');});
test('Permission revocation releases production inputs without manufacturing output',t=>{const {s,now}=fixture(t);run(s,'alice',{type:'produce',settlement:'north'},now);const w=s.read();w.grants=w.grants.filter(g=>!(g.actor==='alice'&&g.action==='produce'));s.save(w);advance(s,now+cfg.productionMs);assert.equal(s.read().inventories.north.wood,8);assert.equal(s.read().inventories.north.plank,4);assert.equal(available(s.read(),'north','wood'),8);});

test('Accepted delivery honors committed terms after the original offer expiry',t=>{const {s,now}=fixture(t),id=contract(s,now);const w=s.read();w.economy.contracts[id].expires=now+1000;s.save(w);run(s,'alice',{type:'dispatch',supplier:'north',contractId:id},now);advance(s,now+cfg.deliveryMs);assert.equal(s.read().economy.contracts[id].status,'complete');assert.equal(s.read().inventories.north.iron,400);assert.equal(s.read().inventories.south.iron,300);});

test('Delivered construction supplies remain reserved through restart; revocation releases them',t=>{
 const {s,path,now}=fixture(t);
 const id=contract(s,now);
 run(s,'alice',{type:'dispatch',supplier:'north',contractId:id},now);
 advance(s,now+cfg.deliveryMs);
 const request={type:'reserveWork',tx:30,ty:30,supplyFromSettlement:'south',offlineAuthorized:true,requestId:'build'};
 assert.equal(run(s,'alice',request,now+cfg.deliveryMs).ok,true);
 assert.equal(available(s.read(),'south','plank'),0);
 s.close();
 const reopened=new Store(path,'test','economy');
 try{
  assert.equal(run(reopened,'alice',request,now+cfg.deliveryMs).replayed,true);
  const world=reopened.read();
  world.grants=world.grants.filter(g=>!(g.actor==='alice'&&g.action==='supplyConstruction'));
  reopened.save(world);
  advance(reopened,now+6000);
  assert.equal(reopened.read().workOrders['work:alice:build'].status,'blocked');
  assert.equal(available(reopened.read(),'south','plank'),2);
  assert.equal(reopened.read().foundations.length,0);
  assert.equal(run(reopened,'alice',{...request,requestId:'retry'},now+6000).code,'FORBIDDEN');
 }finally{reopened.close();}
});
