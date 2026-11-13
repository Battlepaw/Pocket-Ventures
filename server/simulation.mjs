import {advanceTerrain} from './earthworks.mjs';
import {allowed,available,tilePermission,transfer} from './authority.mjs';
import {flat} from '../shared/geometry.mjs';
import {config} from './fixture.mjs';
import {advanceEconomy} from './economy.mjs';
export function calendar(epoch,now){const day=Math.floor((now-epoch)/10800000);return {day,year:Math.floor(day/240),month:Math.floor(day%240/30)+1,season:['spring','summer','autumn','winter'][Math.floor(day%240/60)]};}
// Scheduler owns no duplicate inventories. It commits to the same world transaction.
export function advance(store,now=Date.now(),activeActors=new Set()) {
 return store.transaction(()=>{
  const w=store.read();let processed=0;
  if(w.expedition?.cart.handler && !activeActors.has(w.expedition.cart.handler)){
   const cart=w.expedition.cart;
   w.history.push({type:'cartParked',actor:cart.handler,time:now,version:++w.version});
   cart.handler=null;
  }
  for(const job of Object.values(w.workOrders).sort((a,b)=>a.due-b.due||a.id.localeCompare(b.id))){
   if(processed>=config.maxCatchupEvents)break;
   if(job.status!=='pending')continue;
   if(w.expedition && !job.offlineAuthorized){
    // Count observed, consecutive scheduler intervals; a restart gap earns no work.
    const online=activeActors.has(job.actor);
    const elapsed=now-(job.lastObserved??now);
    if(online && job.wasOnline && elapsed>=0 && elapsed<=750)job.remainingMs=Math.max(0,(job.remainingMs??config.workDurationMs)-elapsed);
    job.wasOnline=online;job.lastObserved=now;
    if(!online||(job.remainingMs??config.workDurationMs)>0)continue;
   }else if(job.due>now||(!job.offlineAuthorized&&!activeActors.has(job.actor)))continue;
   if(job.kind==='terrain'){
    advanceTerrain(w,job,now);processed++;w.version++;
    w.history.push({type:'terrainIncrement',id:job.id,status:job.status,done:job.done,time:now,version:w.version});
    continue;
   }
   const reservation=w.reservations[job.id];
   if((job.settlement && !allowed(w,job.actor,'supplyConstruction',job.settlement))||!allowed(w,job.actor,'work','development')||!tilePermission(w,job.actor,'build',job.x,job.y)||!flat(w.terrain,job.x,job.y)||w.protectedTiles.includes(`${job.x},${job.y}`)||w.obstacles.includes(`${job.x},${job.y}`)){
    job.status='blocked';job.reason='Permission, protection or geometry changed';delete w.reservations[job.id];
   }else{
    const materials=job.materials??{inventory:job.actor,item:'wood',quantity:2};
    if(!reservation||reservation.inventory!==materials.inventory||reservation.item!==materials.item||reservation.quantity!==materials.quantity)throw Error('Invalid work reservation');
    delete w.reservations[job.id];transfer(w,materials.inventory,'project',materials.item,materials.quantity);
    job.status='complete';job.completedAt=now;w.foundations.push({id:job.id,x:job.x,y:job.y,owner:job.settlement??job.actor});
   }
   processed++;w.version++;w.history.push({type:'workResolved',id:job.id,status:job.status,time:now,version:w.version});
  }
  const economy=advanceEconomy(w,now);processed+=economy.processed;w.clock.processed=Math.max(w.clock.processed,now);w.history=w.history.slice(-200);store.save(w);return {processed,version:w.version};
 });
}
