import {Network} from './network.mjs';
import {Renderer} from './render.mjs';
import {unproject,quadrant,surface} from '/shared/geometry.mjs';
const $=id=>document.getElementById(id),net=new Network(),renderer=new Renderer($('world'));
let world=null,connected=false,busy=false,target=null,preview=null,placing=false,polling=false;
const message=s=>$('message').textContent=s;
const hide=(id,value)=>$(id).hidden=value;
async function refresh(){if(!net.token||polling)return;polling=true;try{
 if(net.pending){const receipt=await net.retry();message(receipt.ok?'Recovered pending request without duplication':receipt.message);}
 const r=await net.request('world');if(!r.world)throw Error(r.code);world=r.world;connected=true;hide('economy',!world.economy);hide('settlementBuild',!world.grants.some(g=>g.actor===net.actor&&g.action==='supplyConstruction'&&g.scope==='south'));
 $('connection').textContent=`${net.actor} · synced v${world.version}`;hide('login',true);hide('toolbar',false);hide('camera',false);
 $('objectState').textContent=`Facing ${['north','east','south','west'][world.objects.crate.orientation]} · revision ${world.objects.crate.version} · ${world.inventories.crate.wood} wood`;
 const inv=world.inventories[net.actor];$('inventory').textContent=`Carried: ${inv.wood} wood · ${(inv.soil/3).toFixed(0)} L soil · ${inv.iron} iron units`;
 $('jobs').textContent=Object.values(world.workOrders).map(j=>`${j.actor}: ${j.status}${j.reason?' — '+j.reason:''}`).join(' / ');
 
 }catch(e){connected=false;target=null;$('connection').textContent='Disconnected · retrying';message(e.message);if(!net.token)hide('login',false);}finally{polling=false;}}
async function command(c){if(busy||!connected)return;busy=true;try{const r=await net.command(c);message(r.ok?`${c.type} confirmed · v${r.version}`:`${r.code}: ${r.message??'Request rejected'}`);if(!r.ok)target=null;await refresh();return r;}catch(e){connected=false;message('Connection lost. This request will retry with the same identity.');}finally{busy=false;}}
$('connect').onclick=async()=>{try{await net.login($('actor').value,$('key').value);$('key').value='';await refresh();message('Connected. Select the crate, or tap terrain to walk.');}catch(e){message(e.message);}};
$('rotate').onclick=()=>command({type:'rotate',object:'crate',expectedVersion:world.objects.crate.version});
$('take').onclick=()=>command({type:'take',object:'crate',item:'wood',quantity:1});
$('inspect').onclick=()=>hide('inspector',!$('inspector').hidden);
$('place').onclick=()=>{placing=true;target=null;message('Tap a nearby tile quadrant to preview; then confirm.');hide('confirm',false);hide('cancel',false);};
$('cancel').onclick=()=>{placing=false;preview=null;hide('confirm',true);hide('cancel',true);};
$('confirm').onclick=async()=>{if(!preview)return;const r=await command({type:'place',object:'crate',expectedVersion:world.objects.crate.version,tx:preview.tx,ty:preview.ty,quadrant:preview.q});if(r?.ok)$('cancel').click();};
for(const [id,delta] of [['dig',-100],['fill',100]])$(id).onclick=()=>command({type:'earthwork',cx:32,cy:32,delta,expectedVersion:world.version});
$('settlementBuild').onclick=()=>command({type:'reserveWork',tx:30,ty:30,supplyFromSettlement:'south',offlineAuthorized:$('offline').checked});
$('build').onclick=()=>command({type:'reserveWork',tx:30,ty:30,offlineAuthorized:$('offline').checked});
$('zoomIn').onclick=()=>renderer.camera.scale=Math.min(24,renderer.camera.scale*1.2);
$('zoomOut').onclick=()=>renderer.camera.scale=Math.max(6,renderer.camera.scale/1.2);
$('turn').onclick=()=>renderer.camera.rotation=(renderer.camera.rotation+1)%4;
$('center').onclick=()=>renderer.camera.follow=true;
$('settingsButton').onclick=()=>hide('settings',!$('settings').hidden);
$('closeSettings').onclick=()=>hide('settings',true);
$('large').onchange=()=>document.body.classList.toggle('large',$('large').checked);
$('walk').onclick=()=>{target=preview;preview=null;hide('walk',true);};
$('disconnect').onclick=()=>{net.token=null;sessionStorage.removeItem('pv.dev.token');connected=false;target=null;world=null;hide('login',false);hide('inspector',true);hide('toolbar',true);hide('camera',true);$('connection').textContent='Disconnected';message('World state remains on the server. Reconnect using the same tester key.');};
$('economy').onclick=()=>location.href='/economy.html';
$('dashboard').onclick=()=>location.href='/diagnostics.html';
$('diagnostics').onclick=async()=>{const r=await net.request('diagnostics');const blob=new Blob([JSON.stringify({diagnostics:r,history:world.history},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='pocket-ventures-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);message(`Build ${r.build} · ${r.environment} · world v${r.version} · report downloaded`);};
const pointers=new Map();let gesture=null;
const ground=(x,y)=>{const c=renderer.camera;let p=unproject(x-innerWidth/2,y-innerHeight*.48,c.rotation,c.scale);p={x:p.x+c.x,y:p.y+c.y};for(let i=0;i<3;i++){const z=world?surface(world.terrain,p.x,p.y):0;const q=unproject(x-innerWidth/2,y-innerHeight*.48+z*c.scale*2,c.rotation,c.scale);p={x:q.x+c.x,y:q.y+c.y};}return p;};
$('world').onpointerdown=e=>{if(!connected)return;$('world').setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1)gesture={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,cancel:false,start:performance.now()};else{gesture.cancel=true;gesture.distance=null;}};
$('world').onpointermove=e=>{if(!pointers.has(e.pointerId)||!gesture)return;const prior=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>1){gesture.cancel=true;renderer.camera.follow=false;const [a,b]=[...pointers.values()];const distance=Math.hypot(a.x-b.x,a.y-b.y);if(gesture.distance)renderer.camera.scale=Math.max(6,Math.min(24,renderer.camera.scale*distance/gesture.distance));gesture.distance=distance;}else if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10||gesture.cancel){gesture.cancel=true;renderer.camera.follow=false;}
 if(gesture.cancel){const d=unproject((e.clientX-prior.x)/pointers.size,(e.clientY-prior.y)/pointers.size,renderer.camera.rotation,renderer.camera.scale);renderer.camera.x-=d.x;renderer.camera.y-=d.y;}};
function end(e,cancel){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);if(cancel&&gesture)gesture.cancel=true;if(pointers.size)return;if(!gesture)return;
 if(!gesture.cancel&&connected){const hit=renderer.hits.find(h=>Math.hypot(h.x-e.clientX,h.y-e.clientY)<28);if(hit&&!placing){hide('inspector',false);target=null;}else{const p=ground(e.clientX,e.clientY);if(placing){const tx=Math.floor(p.x/4),ty=Math.floor(p.y/4),q=(p.x-tx*4>=2?1:0)+(p.y-ty*4>=2?2:0);preview={...quadrant(tx,ty,q),tx,ty,q};}else if($('confirmMove').checked){preview=p;hide('settings',false);hide('walk',false);}else target=p;}}
 gesture=null;
}
$('world').onpointerup=e=>end(e,false);$('world').onpointercancel=e=>end(e,true);
const keys=new Set();addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&e.target.tagName!=='INPUT'){e.preventDefault();keys.add(e.key);}});addEventListener('keyup',e=>keys.delete(e.key));addEventListener('blur',()=>{keys.clear();target=null;pointers.clear();gesture=null;});
setInterval(async()=>{if(!world||!connected||busy||net.pending)return;const p=world.characters[net.actor];let dx=0,dy=0;if(keys.size){const d=unproject((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0),(keys.has('ArrowDown')?1:0)-(keys.has('ArrowUp')?1:0),renderer.camera.rotation,1);dx=d.x;dy=d.y;}else if(target){dx=target.x-p.x;dy=target.y-p.y;if(Math.hypot(dx,dy)<.1){target=null;return;}}else return;
 const dist=Math.hypot(dx,dy);if(!dist)return;const step=Math.min(.3,dist);await command({type:'move',x:p.x+dx/dist*step,y:p.y+dy/dist*step});},100);
setInterval(refresh,250);function draw(){renderer.draw(world,net.actor,preview);requestAnimationFrame(draw);}draw();refresh();
