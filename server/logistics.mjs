import {readFileSync} from 'node:fs';
import {requireRule as check} from './authority.mjs';
export const logisticsConfig=JSON.parse(readFileSync(new URL('../config/logistics-fixture.json',import.meta.url)));
const live=s=>['in_transit','paused'].includes(s.status);
export function cargoLoad(item,quantity){const size=logisticsConfig.items[item];check(size&&Number.isSafeInteger(quantity)&&quantity>0,'INVALID_CARGO');const weightG=size.weightG*quantity,volumeMl=size.volumeMl*quantity;check(Number.isSafeInteger(weightG)&&Number.isSafeInteger(volumeMl),'INVALID_CARGO');return {weightG,volumeMl};}
// Synthetic pooled transport capacity, not spawned carts or an NPC workforce.
export function upgradeLogistics(w){
 const e=w.economy;if(!e)return false;
 check(e.schema===1||e.schema===2,'UNSUPPORTED_ECONOMY_SCHEMA');if(e.schema===2){check(e.logistics?.schema===1,'INVALID_LOGISTICS_SCHEMA');return false;}
 e.logistics={schema:1,pools:Object.fromEntries(Object.keys(e.settlements).map(id=>[id,{...logisticsConfig.capacity}]))};
 for(const s of Object.values(e.shipments)){s.load=cargoLoad(s.item,s.quantity);s.version=0;s.interruptions=[];s.legacyCapacity=true;}
 e.schema=2;return true;
}
export function transportLedger(w,origin){const pool=w.economy.logistics.pools[origin];check(pool,'UNKNOWN_TRANSPORT_POOL');const held=Object.values(w.economy.shipments).filter(s=>s.origin===origin&&live(s));return {...pool,usedWeightG:held.reduce((n,s)=>n+s.load.weightG,0),usedVolumeMl:held.reduce((n,s)=>n+s.load.volumeMl,0)};}
export function reserveTransport(w,origin,item,quantity){const load=cargoLoad(item,quantity),p=transportLedger(w,origin);check(p.usedWeightG+load.weightG<=p.weightG,'TRANSPORT_WEIGHT_LIMIT');check(p.usedVolumeMl+load.volumeMl<=p.volumeMl,'TRANSPORT_VOLUME_LIMIT');return load;}
export function controlShipment(w,actor,c,now){
 check(actor==='alice','OPERATOR_REQUIRED'); // Separate development role; no in-world punishment/authority.
 const s=w.economy.shipments[c.shipmentId];check(s,'UNKNOWN_SHIPMENT');check(c.expectedVersion===s.version,'CONFLICT');
 if(c.type==='pauseShipment'){
  check(s.status==='in_transit','SHIPMENT_NOT_MOVING');check(typeof c.reason==='string'&&c.reason.trim().length>0&&c.reason.length<=160,'INVALID_REASON');
  s.remainingMs=Math.max(0,s.due-now);s.status='paused';s.interruptions.push({at:now,reason:c.reason.trim(),actor});s.due=null;
 }else{
  check(s.status==='paused','SHIPMENT_NOT_PAUSED');s.status='in_transit';s.due=now+s.remainingMs;s.interruptions.at(-1).resumedAt=now;delete s.remainingMs;
 }
 s.version++;
}
