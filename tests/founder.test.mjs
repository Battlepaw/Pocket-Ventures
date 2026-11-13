import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {coordinate} from '../server/commands.mjs';
import {advance} from '../server/simulation.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'pv-founder-'));const path=join(dir,'world.sqlite');
 let store=new Store(path,'test','founder'),time=store.read().clock.epoch,seq=0;
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 return {get world(){return store.read();},run(type,args={},actor='alice'){return coordinate(store,actor,{protocol:1,requestId:'case'+(++seq),type,...args},time);},tick(ms,actors=['alice']){time+=ms;advance(store,time,new Set(actors));},reopen(){store.close();store=new Store(path,'test','founder');}};
}
const starter={name:'Rowan',training:'woodworker',policy:'stasis',start:'depot'};
function loadCart(f,policy='stasis'){
 for(const [type,args] of [['createFounder',{...starter,policy}],['makePlanks',{}],['takeHandle',{}],['loadCart',{}],['loadCart',{}]])assert.equal(f.run(type,args).ok,true);
}
function deliver(f){
 for(let i=0;i<8;i++){f.tick(250);assert.equal(f.run('stepLane',{direction:1}).ok,true);}
 for(let i=0;i<2;i++)assert.equal(f.run('unloadCart').ok,true);
 assert.equal(f.run('startSite').ok,true);
}
test('Founder identity, explicit policy and scenario command boundary',t=>{
 const f=fixture(t);assert.equal(f.run('loadCart').code,'CREATE_FOUNDER_FIRST');
 assert.equal(f.run('createFounder',{...starter,policy:''}).code,'CHOOSE_START_OPTIONS');
 assert.equal(f.run('createFounder',starter,'visitor').code,'FORBIDDEN');
 assert.equal(f.run('createFounder',starter).ok,true);f.reopen();
 assert.equal(f.run('createFounder',starter).code,'FOUNDER_EXISTS');
 assert.equal(f.run('reserveWork').code,'UNKNOWN_FOUNDER_ACTION');
});
test('Shared handcart has one handler, finite load and persistent position through disconnect',t=>{
 const f=fixture(t);loadCart(f);f.run('createFounder',starter,'bob');
 assert.equal(f.run('takeHandle',{},'bob').code,'CART_IN_USE');assert.equal(f.run('loadCart').code,'CART_FULL');assert.equal(f.run('unloadCart').code,'APPROACH_SITE');
 assert.equal(f.run('stepLane',{direction:1}).code,'SPEED_LIMIT');f.tick(250);f.run('stepLane',{direction:1});
 f.tick(250,[]);f.reopen();assert.equal(f.world.expedition.cart.x,122);assert.equal(f.world.expedition.cart.handler,null);assert.equal(f.world.inventories.handcart.plank,2);
 assert.equal(f.run('takeHandle',{},'bob').ok,true);
});
for(const policy of ['stasis','finishAssignment'])test('Assigned construction through absence and restart: '+policy,t=>{
 const f=fixture(t);loadCart(f,policy);deliver(f);f.tick(500,[]);f.reopen();f.tick(60000,[]);
 assert.equal(f.world.foundations.length,policy==='stasis'?0:1);
 for(let i=0;i<12;i++)f.tick(250);
 assert.equal(f.world.foundations.length,1);assert.equal(f.world.inventories.project.plank,2);
 assert.equal(f.world.inventories.depot.wood,6);assert.equal(f.world.inventories.handcart.plank,0);
});
