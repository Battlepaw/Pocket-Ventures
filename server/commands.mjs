import {manualEarthwork,queueTerrain,cancelTerrain} from './earthworks.mjs';
import {founderAction} from './founder.mjs';
import {affectedTiles,canMove,flat,height,inTile,key,quadrant,soilDelta,surface,TILE} from '../shared/geometry.mjs';
import {allowed,available,requireRule as check,tilePermission,transfer,RuleError} from './authority.mjs';
import {config} from './fixture.mjs';
import {digest} from './store.mjs';
import {economyCommand,advanceEconomy,economyConfig} from './economy.mjs';
const integer=(x)=>Number.isSafeInteger(x);
function reach(c,p){check(Math.hypot(c.x-p.x,c.y-p.y)<=config.reachM,'OUT_OF_REACH');}
export function execute(w,actor,c,now){
 const person=w.characters[actor];check(person,'UNKNOWN_ACTOR');
 if(w.expedition)return founderAction(w,actor,c,now);
 switch(c.type){
 case 'pauseShipment':case 'resumeShipment':case 'produce':case 'postContract':case 'dispatch':economyCommand(w,actor,c,now);break;
 case 'move': {
  check(typeof c.x==='number'&&typeof c.y==='number','INVALID_POSITION');
  const distance=Math.hypot(c.x-person.x,c.y-person.y);
  const elapsed=Math.min(.25,Math.max(0,(now-person.lastMove)/1000));
  check(distance<=elapsed*config.speedMps+.000001,'SPEED_LIMIT');
  check(canMove(w,person,c,config.maxSlope),'BLOCKED');
  person.x=c.x;person.y=c.y;person.z=surface(w.terrain,c.x,c.y);person.lastMove=now;break;
 }
 case 'face':check(integer(c.direction)&&c.direction>=0&&c.direction<4,'INVALID_DIRECTION');person.facing=c.direction;break;
 case 'rotate': {
  const o=w.objects[c.object];check(o,'UNKNOWN_OBJECT');check(allowed(w,actor,'move',o.id),'FORBIDDEN');reach(person,o);
  check(c.expectedVersion===o.version,'CONFLICT','Object changed; inspect and try again');o.orientation=(o.orientation+1)%4;o.version++;break;
 }
 case 'place': {
  const o=w.objects[c.object];check(o,'UNKNOWN_OBJECT');check(allowed(w,actor,'move',o.id),'FORBIDDEN');
  check(inTile(c.tx,c.ty)&&integer(c.quadrant)&&c.quadrant>=0&&c.quadrant<4,'INVALID_PLACEMENT');
  check(tilePermission(w,actor,'build',c.tx,c.ty),'FORBIDDEN');check(c.expectedVersion===o.version,'CONFLICT');
  const p=quadrant(c.tx,c.ty,c.quadrant);reach(person,o);reach(person,p);
  check(flat(w.terrain,c.tx,c.ty),'UNEVEN_SITE');Object.assign(o,p,{version:o.version+1});break;
 }
 case 'take': {
  const o=w.objects[c.object];check(o,'UNKNOWN_OBJECT');check(allowed(w,actor,'take',o.id),'FORBIDDEN');reach(person,o);
  check(['wood'].includes(c.item),'INVALID_ITEM');transfer(w,o.id,actor,c.item,c.quantity);break;
 }
 case 'earthwork':manualEarthwork(w,actor,c);break;
 case 'cancelTerrain':cancelTerrain(w,actor,c.orderId);break;
 case 'terrainOrder':queueTerrain(w,actor,c,now);break;
 case 'reserveWork': {
  check(allowed(w,actor,'work','development'),'FORBIDDEN');
  check(!Object.values(w.workOrders).some(j=>j.actor===actor&&j.status==='pending'),'WORKER_BUSY');
  check(inTile(c.tx,c.ty)&&tilePermission(w,actor,'build',c.tx,c.ty),'FORBIDDEN');
  check(flat(w.terrain,c.tx,c.ty),'UNEVEN_SITE');reach(person,{x:c.tx*TILE+2,y:c.ty*TILE+2});
  check(!w.foundations.some(f=>f.x===c.tx&&f.y===c.ty)&&!Object.values(w.workOrders).some(j=>j.status==='pending'&&j.x===c.tx&&j.y===c.ty),'SITE_RESERVED');
  let materials={inventory:actor,item:'wood',quantity:2};
  if(c.supplyFromSettlement!==undefined){
   const site=economyConfig.constructionSite;
   check(w.economy && c.supplyFromSettlement===site.settlement && c.tx===site.tx && c.ty===site.ty,'INVALID_SUPPLY_SITE');
   check(allowed(w,actor,'supplyConstruction',site.settlement),'FORBIDDEN');
   materials={inventory:site.settlement,item:site.item,quantity:site.quantity};
  }
  check(!w.protectedTiles.includes(key(c.tx,c.ty))&&!w.obstacles.includes(key(c.tx,c.ty)),'PROTECTED_TILE');
  check(available(w,materials.inventory,materials.item)>=materials.quantity,'INSUFFICIENT_STOCK');
  const id=`work:${actor}:${c.requestId}`;
  w.reservations[id]={...materials};
  w.workOrders[id]={id,actor,x:c.tx,y:c.ty,due:now+config.workDurationMs,status:'pending',recipe:'fixture-foundation',materials,...(c.supplyFromSettlement?{settlement:c.supplyFromSettlement}:{}),offlineAuthorized:c.offlineAuthorized===true};break;
 }
 default:throw new RuleError('UNKNOWN_COMMAND');
 }
}
export function coordinate(store,actor,command,now=Date.now()) {
 check(command&&typeof command==='object'&&!Array.isArray(command),'INVALID_COMMAND');
 check(command.protocol===1,'PROTOCOL_MISMATCH');
 check(typeof command.requestId==='string'&&/^[\w:-]{1,100}$/.test(command.requestId),'INVALID_REQUEST_ID');
 // Stable key order makes semantically identical JSON retries equivalent.
 const payload=digest(JSON.stringify(Object.fromEntries(Object.entries(command).sort(([a],[b])=>a.localeCompare(b)))));
 return store.transaction(()=>{
  const old=store.db.prepare('SELECT * FROM requests WHERE actor=? AND id=?').get(actor,command.requestId);
  if(old){check(old.payload===payload,'REQUEST_ID_REUSED');return {...JSON.parse(old.result),replayed:true};}
  const original=store.read(),w=structuredClone(original);let result;
  try{const catchup=advanceEconomy(w,now);check(!catchup.backlog,'SIMULATION_CATCHUP','World catching up; retry with a new request after refresh');execute(w,actor,command,now);w.version++;w.history.push({version:w.version,actor,type:command.type,requestId:command.requestId,time:now});w.history=w.history.slice(-200);store.save(w);result={ok:true,version:w.version,requestId:command.requestId};}
  catch(e){if(!(e instanceof RuleError))throw e;result={ok:false,code:e.code,message:e.message,version:original.version,requestId:command.requestId};}
  store.db.prepare('INSERT INTO requests VALUES (?,?,?,?)').run(actor,command.requestId,payload,JSON.stringify(result));return result;
 });
}
