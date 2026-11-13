import {Network} from './network.mjs';
import {project,height,renderTriangles,TILE,CHUNK} from '/shared/geometry.mjs';
const net=new Network(),$=id=>document.getElementById(id);
const canvas=$('map'),ctx=canvas.getContext('2d');
let world,points=[],plan=null,generation=0,first=true,busy=false,polling=false;
const number=id=>$(id).valueAsNumber;
const selection=()=>({start:[number('x1'),number('y1')],end:[number('x2'),number('y2')],mode:$('mode').value,axis:$('axis').value,sign:Number($('sign').value),reference:[number('rx'),number('ry')]});
function invalidate(message='Selection changed. Preview to review the order.'){
 generation++;plan=null;$('commit').disabled=true;$('result').textContent=message;
}
function draw(){
 const p=world.characters[net.actor],cx=Math.round(p.x/TILE),cy=Math.round(p.y/TILE),sel=selection();
 const screen=(x,y,z)=>{const v=project(x-cx*TILE,y-cy*TILE,z,0,6.6);return [240+v.x,150+v.y];};
 ctx.clearRect(0,0,480,300);points=[];
 for(let x=Math.max(0,cx-3);x<Math.min(64,cx+3);x++)for(let y=Math.max(0,cy-3);y<Math.min(64,cy+3);y++){
  for(const tri of renderTriangles(world.terrain,x,y)){
   ctx.beginPath();tri.forEach((v,i)=>ctx[i?'lineTo':'moveTo'](...screen(...v)));ctx.closePath();
   ctx.fillStyle=world.cover[x+','+y]==='dirt'?'#856143':'#416549';ctx.fill();ctx.strokeStyle='#709073';ctx.stroke();
  }
 }
 for(let x=Math.max(0,cx-3);x<=Math.min(64,cx+3);x++)for(let y=Math.max(0,cy-3);y<=Math.min(64,cy+3);y++){
  const z=height(world.terrain,x,y),[sx,sy]=screen(x*TILE,y*TILE,z);
  points.push({x,y,sx,sy});
  const selected=[x,y].every((n,i)=>n>=Math.min(sel.start[i],sel.end[i])&&n<=Math.max(sel.start[i],sel.end[i]));
  ctx.fillStyle=selected?'#ffd477':x%CHUNK===0||y%CHUNK===0?'#a9ddec':'#aac4af';ctx.beginPath();ctx.arc(sx,sy,selected?4:2,0,2*Math.PI);ctx.fill();
  if(selected){ctx.font='12px sans-serif';ctx.fillText(z.toFixed(1)+'m',sx+5,sy-4);}
 }
 if(plan){
  const projected={...world.terrain};
  for(const t of plan.targets)projected[t.x+','+t.y]=t.to;
  ctx.save();ctx.setLineDash([3,2]);ctx.strokeStyle='#ffd477';
  for(const tile of plan.tiles){const [tx,ty]=tile.split(',').map(Number);for(const tri of renderTriangles(projected,tx,ty)){ctx.beginPath();tri.forEach((v,i)=>ctx[i?'lineTo':'moveTo'](...screen(...v)));ctx.closePath();ctx.stroke();}}
  ctx.restore();
 }
 const mine=Object.values(world.workOrders).find(j=>j.kind==='terrain'&&j.actor===net.actor&&j.status==='pending');
 $('stop').hidden=!mine;$('stop').dataset.order=mine?.id??'';
 $('coords').textContent='Gold: selected corners · Blue: chunk boundary · Carried soil: '+(world.inventories[net.actor].soil/3000).toFixed(2)+' m³';
 const jobs=Object.values(world.workOrders).filter(j=>j.kind==='terrain').slice(-6);
 $('orders').textContent=jobs.map(j=>j.actor+' · '+j.mode+' · '+j.done+'/'+j.steps+' · '+j.status+(j.reason?' · '+j.reason:'')).join('  |  ')||'No terrain orders yet.';
}
async function sync(){
 if(polling||busy)return;polling=true;
 try{
  if(net.pending)await net.retry();
  const r=await net.request('world');if(!r.world)throw Error(r.code);
  if(!world){const p=r.world.characters[net.actor];for(const [id,n] of Object.entries({x1:Math.round(p.x/TILE),y1:Math.round(p.y/TILE),x2:Math.round(p.x/TILE),y2:Math.round(p.y/TILE),rx:Math.round(p.x/TILE),ry:Math.round(p.y/TILE)}))$(id).value=n;}
  world=r.world;if(plan&&plan.version!==world.version)invalidate('World changed. Preview again.');draw();
 }catch(e){invalidate(e.message);}finally{polling=false;}
}
canvas.onclick=e=>{if(!world)return;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*480/r.width,y=(e.clientY-r.top)*300/r.height;
 const point=points.reduce((best,p)=>Math.hypot(p.sx-x,p.sy-y)<Math.hypot(best.sx-x,best.sy-y)?p:best,points[0]);
 if(Math.hypot(point.sx-x,point.sy-y)>15)return;
 if(first){$('x1').value=point.x;$('y1').value=point.y;}$('x2').value=point.x;$('y2').value=point.y;first=!first;invalidate();draw();};
document.querySelectorAll('input,select').forEach(el=>el.oninput=()=>{invalidate();$('ref').hidden=!['level','grade'].includes($('mode').value);$('grade').hidden=$('mode').value!=='grade';if(world)draw();});
$('clear').onclick=()=>{first=true;invalidate('Preview cleared.');};
$('preview').onclick=async()=>{invalidate('Checking terrain…');const g=generation;
 try{const r=await net.request('terrain-preview',selection());if(g!==generation)return;if(!r.targets)throw Error(r.message||r.code);
 plan=r;draw();$('result').textContent=r.steps+' increments · '+r.tiles.length+' affected tiles · cut '+(r.cut/3000).toFixed(2)+' m³ · fill '+(r.fill/3000).toFixed(2)+' m³';$('commit').disabled=false;
 }catch(e){if(g===generation)invalidate(e.message);}};
$('commit').onclick=async()=>{if(!plan||busy)return;const cmd={type:'terrainOrder',...selection(),expectedVersion:plan.version,offlineAuthorized:$('away').checked};busy=true;invalidate('Submitting…');
 try{const r=await net.command(cmd);$('result').textContent=r.ok?'Work order accepted.':r.message||r.code;}catch(e){$('result').textContent=e.message;}finally{busy=false;await sync();}};
$('stop').onclick=async()=>{if(busy)return;busy=true;try{const r=await net.command({type:'cancelTerrain',orderId:$('stop').dataset.order});invalidate(r.ok?'Stopped. Completed increments are retained.':r.message);}catch(e){invalidate(e.message);}finally{busy=false;await sync();}};
sync();setInterval(sync,450);
