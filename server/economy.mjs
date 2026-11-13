import {upgradeLogistics,reserveTransport,transportLedger,controlShipment} from './logistics.mjs';
import {readFileSync} from 'node:fs';
import {allowed,available,reserved,transfer,requireRule as check} from './authority.mjs';
export const economyConfig=JSON.parse(readFileSync(new URL('../config/economy-fixture.json',import.meta.url)));
// Called only for an explicitly selected NEW synthetic economy world.
export function seedEconomy(w,now){
 check(!w.economy,'SCENARIO_ALREADY_EXISTS');
 w.inventories.north={wood:8,plank:4,iron:200};w.inventories.south={wood:2,plank:0,iron:500};
 w.economy={schema:1,settlements:{north:{id:'north',name:'Test North',inventory:'north',nextConsumption:now+economyConfig.consumptionMs,unmet:0},south:{id:'south',name:'Test South',inventory:'south',nextConsumption:now+economyConfig.consumptionMs,unmet:0}},contracts:{},shipments:{},production:{},consumed:{plank:0},lastEvent:now};
 for(const actor of ['alice','bob'])for(const scope of ['north','south'])for(const action of ['produce','purchase','ship'])w.grants.push({actor,action,scope});
 // Only newly seeded test worlds assign this narrow spending permission.
 for(const actor of ['alice','bob'])w.grants.push({actor,action:'supplyConstruction',scope:economyConfig.constructionSite.settlement});
 upgradeLogistics(w);return w;
}
function permission(w,actor,action,settlement){check(Object.hasOwn(w.economy.settlements,settlement),'UNKNOWN_SETTLEMENT');check(allowed(w,actor,action,settlement),'FORBIDDEN');}
export function economyCommand(w,actor,c,now){
 check(w.economy?.schema===2,'ECONOMY_NOT_ENABLED');const e=w.economy;
 if(['pauseShipment','resumeShipment'].includes(c.type)){controlShipment(w,actor,c,now);return;}
 if(c.type==='produce'){
  permission(w,actor,'produce',c.settlement);
  check(!Object.values(e.production).some(j=>j.settlement===c.settlement&&j.status==='pending'),'WORKSHOP_BUSY');
  const recipe=economyConfig.recipe;check(available(w,c.settlement,recipe.input)>=recipe.inputQuantity,'INSUFFICIENT_STOCK');
  const id=`production:${actor}:${c.requestId}`;w.reservations[id]={inventory:c.settlement,item:recipe.input,quantity:recipe.inputQuantity};
  e.production[id]={id,actor,settlement:c.settlement,status:'pending',due:now+economyConfig.productionMs,recipe:{...recipe}};return;
 }
 if(c.type==='postContract'){
  permission(w,actor,'purchase',c.buyer);check(Number.isSafeInteger(c.quantity)&&c.quantity>0&&c.quantity<=economyConfig.maxContractQuantity,'INVALID_QUANTITY');
  const payment=c.quantity*economyConfig.ironPerPlank;check(available(w,c.buyer,'iron')>=payment,'UNFUNDED_CONTRACT');
  const id=`contract:${actor}:${c.requestId}`;w.reservations[id]={inventory:c.buyer,item:'iron',quantity:payment};
  e.contracts[id]={id,buyer:c.buyer,item:'plank',quantity:c.quantity,payment,status:'open',postedAt:now,expires:now+economyConfig.contractExpiryMs};return;
 }
 if(c.type==='dispatch'){
  const contract=e.contracts[c.contractId];check(contract,'UNKNOWN_CONTRACT');check(contract.status==='open','CONTRACT_UNAVAILABLE');check(now<contract.expires,'CONTRACT_EXPIRED');
  permission(w,actor,'ship',c.supplier);check(c.supplier!==contract.buyer,'SELF_DELIVERY');
  check(available(w,c.supplier,contract.item)>=contract.quantity,'INSUFFICIENT_STOCK');
  const load=reserveTransport(w,c.supplier,contract.item,contract.quantity);
  const id=`shipment:${actor}:${c.requestId}`;w.inventories[id]={plank:0,iron:0};transfer(w,c.supplier,id,contract.item,contract.quantity);
  e.shipments[id]={id,load,version:0,interruptions:[],contractId:contract.id,cargoInventory:id,cargoOwner:c.supplier,origin:c.supplier,destination:contract.buyer,quantity:contract.quantity,item:contract.item,departedAt:now,due:now+economyConfig.deliveryMs,status:'in_transit'};
  contract.status='in_transit';contract.shipmentId=id;return;
 }
 check(false,'UNKNOWN_COMMAND');
}
function events(w,now){const e=w.economy;return [
 ...Object.values(e.production).filter(j=>j.status==='pending').map(j=>({type:'production',id:j.id,due:j.due,priority:0})),
 ...Object.values(e.shipments).filter(s=>s.status==='in_transit').map(s=>({type:'delivery',id:s.id,due:s.due,priority:1})),
 ...Object.values(e.contracts).filter(c=>c.status==='open').map(c=>({type:'expiry',id:c.id,due:c.expires,priority:2})),
 ...Object.values(e.settlements).map(s=>({type:'consumption',id:s.id,due:s.nextConsumption,priority:3}))
 ].filter(x=>x.due<=now).sort((a,b)=>a.due-b.due||a.priority-b.priority||a.id.localeCompare(b.id));}
export function advanceEconomy(w,now){
 if(!w.economy)return {processed:0,backlog:false};const e=w.economy;let processed=0;
 while(processed<economyConfig.maxEventsPerAdvance){const event=events(w,now)[0];if(!event)break;
  if(event.type==='production'){
   const job=e.production[event.id],r=w.reservations[job.id];check(r&&r.inventory===job.settlement&&r.item===job.recipe.input&&r.quantity===job.recipe.inputQuantity,'BROKEN_RESERVATION');
   if(!allowed(w,job.actor,'produce',job.settlement)){job.status='blocked';job.reason='Production permission revoked';delete w.reservations[job.id];}
   else{const inv=w.inventories[job.settlement];check(inv[job.recipe.input]>=r.quantity,'BROKEN_RESERVATION');delete w.reservations[job.id];inv[job.recipe.input]-=r.quantity;inv[job.recipe.output]=(inv[job.recipe.output]??0)+job.recipe.outputQuantity;job.status='complete';job.completedAt=event.due;}
  }else if(event.type==='delivery'){
   const shipment=e.shipments[event.id],c=e.contracts[shipment.contractId],r=w.reservations[c.id];
   check(c.status==='in_transit'&&c.shipmentId===shipment.id&&r?.inventory===c.buyer&&r.item==='iron'&&r.quantity===c.payment,'BROKEN_CONTRACT');
   // Cargo and payment settle in the enclosing world transaction, or neither does.
   transfer(w,shipment.cargoInventory,c.buyer,c.item,c.quantity);delete w.reservations[c.id];transfer(w,c.buyer,shipment.origin,'iron',c.payment);
   shipment.status='delivered';shipment.version++;shipment.cargoOwner=c.buyer;shipment.arrivedAt=event.due;c.status='complete';c.completedAt=event.due;
  }else if(event.type==='expiry'){
   const c=e.contracts[event.id];delete w.reservations[c.id];c.status='expired';
  }else{
   const s=e.settlements[event.id],amount=Math.min(economyConfig.planksPerCycle,available(w,s.inventory,'plank'));
   w.inventories[s.inventory].plank-=amount;e.consumed.plank+=amount;s.unmet+=economyConfig.planksPerCycle-amount;s.nextConsumption+=economyConfig.consumptionMs;
  }
  processed++;e.lastEvent=Math.max(e.lastEvent,event.due);w.version++;w.history.push({type:`economy.${event.type}`,id:event.id,time:event.due,version:w.version});
 }
 w.history=w.history.slice(-200);return {processed,backlog:events(w,now).length>0};
}
// Read-only projection. No ledger-owned stocks or currency balances.
export function economyLedger(w){if(!w.economy)return null;return Object.values(w.economy.settlements).map(s=>({id:s.id,name:s.name,stock:{...w.inventories[s.inventory]},available:{wood:available(w,s.inventory,'wood'),plank:available(w,s.inventory,'plank'),iron:available(w,s.inventory,'iron')},transport:transportLedger(w,s.id),pausedPlanks:Object.values(w.economy.shipments).filter(x=>x.destination===s.id&&x.status==='paused').reduce((n,x)=>n+x.quantity,0),committedIron:reserved(w,s.inventory,'iron'),incomingPlanks:Object.values(w.economy.shipments).filter(x=>x.destination===s.id&&x.status==='in_transit').reduce((n,x)=>n+x.quantity,0),unmetCycles:s.unmet,shortage:Math.max(0,economyConfig.planksPerCycle-available(w,s.inventory,'plank'))}));}
