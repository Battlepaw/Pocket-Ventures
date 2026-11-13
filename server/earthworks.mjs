import {affectedTiles,height,inTile,key,soilDelta,surface,triangles,triangleSlope,TILE,SIZE} from '../shared/geometry.mjs';
import {allowed,available,tilePermission,requireRule as check,RuleError} from './authority.mjs';
import {config} from './fixture.mjs';

function corner(x,y){
  return [x,y].every(n=>Number.isInteger(n)&&n>=0&&n<=SIZE);
}
function pendingAt(w,x,y){
  return Object.values(w.workOrders).some(job=>job.kind==='terrain'&&job.status==='pending'&&(job.footprint??job.targets).some(t=>t.x===x&&t.y===y));
}
// Validate all consequences before writing. Used by manual edits and scheduled increments.
export function changeCorner(w,actor,x,y,delta){
  check(corner(x,y),'INVALID_CORNER');
  check(Math.abs(delta)===config.stepMm,'INVALID_INCREMENT');
  const p=w.characters[actor];
  check(Math.hypot(p.x-x*TILE,p.y-y*TILE)<=config.reachM,'OUT_OF_REACH');
  const tiles=affectedTiles(x,y);
  for(const [a,b] of tiles){
    check(tilePermission(w,actor,'terrain',a,b),'FORBIDDEN');
    const id=key(a,b);
    check(!w.protectedTiles.includes(id)&&!w.obstacles.includes(id)&&!w.foundations.some(f=>f.x===a&&f.y===b),'PROTECTED_TILE');
  }
  check(!w.walls.some(wall=>[wall.a,wall.b].some(([a,b])=>a===x&&b===y)),'PROTECTED_WALL');
  const id=key(x,y),next=(w.terrain[id]??0)+delta;
  check(next>=config.minMm&&next<=config.maxMm,'ELEVATION_LIMIT');
  const soil=soilDelta(x,y,delta);
  check(soil<=available(w,actor,'soil'),'INSUFFICIENT_SOIL');
  for(const [a,b] of tiles){
    const candidate={...w.terrain,[id]:next};
    check(triangles(candidate,a,b).every(t=>triangleSlope(t)<=config.maxSlope+1e-12),'SLOPE_LIMIT');
  }
  w.terrain[id]=next;
  w.inventories[actor].soil-=soil;
  for(const [a,b] of tiles)w.cover[key(a,b)]='dirt';
  for(const person of Object.values(w.characters))person.z=surface(w.terrain,person.x,person.y);
}
export function manualEarthwork(w,actor,c){
  check(c.expectedVersion===w.version,'CONFLICT');
  check(!pendingAt(w,c.cx,c.cy),'CORNER_RESERVED');
  changeCorner(w,actor,c.cx,c.cy,c.delta);
}
export function terrainPlan(w,actor,c){
  check(!w.expedition,'SCENARIO_UNAVAILABLE');
  check(allowed(w,actor,'work','development'),'FORBIDDEN');
  check([c.start,c.end].every(a=>Array.isArray(a)&&a.length===2&&corner(...a)),'INVALID_CORNER');
  const [x1,y1]=c.start,[x2,y2]=c.end;
  check(Math.abs(x1-x2)<=2&&Math.abs(y1-y2)<=2,'AREA_TOO_LARGE');
  check(['dig','fill','level','grade'].includes(c.mode),'INVALID_MODE');
  let reference;
  if(c.mode==='level'||c.mode==='grade'){
    check(Array.isArray(c.reference)&&c.reference.length===2&&corner(...c.reference),'INVALID_REFERENCE');
    reference=w.terrain[key(...c.reference)]??0;
  }
  let axis;
  if(c.mode==='grade'){
    check(['x','y'].includes(c.axis)&&[-1,1].includes(c.sign),'INVALID_GRADE');
    axis=c.axis==='x'?0:1;
    check(c.start[axis]!==c.end[axis],'GRADE_NEEDS_SPAN');
    check(c.reference.every((n,i)=>n>=Math.min(c.start[i],c.end[i])&&n<=Math.max(c.start[i],c.end[i])),'REFERENCE_OUTSIDE_GRADE');
  }
  const targets=[],footprint=[],tiles=new Set();let cut=0,fill=0,steps=0;
  for(let x=Math.min(x1,x2);x<=Math.max(x1,x2);x++)for(let y=Math.min(y1,y2);y<=Math.max(y1,y2);y++){
    const from=w.terrain[key(x,y)]??0;
    const to=c.mode==='grade'
      ? reference+([x,y][axis]-c.reference[axis])*c.sign*config.stepMm
      : reference??(from+(c.mode==='dig'?-config.stepMm:config.stepMm));
    check(!pendingAt(w,x,y),'CORNER_RESERVED');
    footprint.push({x,y});
    if(from===to)continue;
    check((to-from)%config.stepMm===0,'UNSUPPORTED_INCREMENT');
    targets.push({x,y,from,to});steps+=Math.abs(to-from)/config.stepMm;
    const quantity=soilDelta(x,y,to-from);if(quantity<0)cut-=quantity;else fill+=quantity;
    for(const pair of affectedTiles(x,y))tiles.add(key(...pair));
  }
  check(steps>0,'ALREADY_AT_TARGET');
  // Cut before fill so material recovered by this order is available for later increments.
  targets.sort((a,b)=>Math.sign(a.to-a.from)-Math.sign(b.to-b.from));
  const scratch=structuredClone(w);
  for(const t of targets)for(let z=t.from;z!==t.to;){
    const delta=Math.sign(t.to-z)*config.stepMm;changeCorner(scratch,actor,t.x,t.y,delta);z+=delta;
  }
  return {version:w.version,targets,footprint,tiles:[...tiles],steps,cut,fill};
}
export function queueTerrain(w,actor,c,now){
  check(c.expectedVersion===w.version,'CONFLICT');
  check(!Object.values(w.workOrders).some(j=>j.actor===actor&&j.status==='pending'),'WORKER_BUSY');
  const plan=terrainPlan(w,actor,c),id='terrain:'+actor+':'+c.requestId;
  w.workOrders[id]={id,kind:'terrain',mode:c.mode,actor,targets:plan.targets,footprint:plan.footprint,steps:plan.steps,done:0,status:'pending',due:now+config.workDurationMs,offlineAuthorized:c.offlineAuthorized===true};
}
export function advanceTerrain(w,job,now){
  try{
    check(allowed(w,job.actor,'work','development'),'FORBIDDEN');
    const target=job.targets.find(t=>(w.terrain[key(t.x,t.y)]??0)!==t.to);
    if(target){changeCorner(w,job.actor,target.x,target.y,Math.sign(target.to-(w.terrain[key(target.x,target.y)]??0))*config.stepMm);job.done++;}
    if(job.done===job.steps){job.status='complete';job.completedAt=now;}else job.due=now+config.workDurationMs;
  }catch(e){if(!(e instanceof RuleError))throw e;job.status='blocked';job.reason=e.code;}
}

export function cancelTerrain(w,actor,id){
  const job=w.workOrders[id];
  check(job?.kind==='terrain'&&job.actor===actor,'FORBIDDEN');
  check(job.status==='pending','ORDER_FINISHED');
  job.status='cancelled';
}
