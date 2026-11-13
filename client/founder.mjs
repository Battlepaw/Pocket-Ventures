import {Network} from './network.mjs';
import {project} from '/shared/geometry.mjs';
const net=new Network(), $=id=>document.getElementById(id);
const events={createFounder:'entered the world',makePlanks:'crafted planks at the depot',takeHandle:'took the cart handle',releaseHandle:'parked the cart',cartParked:'left the loaded or empty cart in place',loadCart:'loaded one plank',unloadCart:'delivered one plank to the site',startSite:'started the foundation'};
const blockers={APPROACH_CART:'Walk to the handcart first.',APPROACH_DEPOT:'Move to the supply depot.',APPROACH_SITE:'Move to the building site.',TAKE_CART_HANDLE:'Take the cart handle first.',CART_IN_USE:'Another founder holds the handle.',CART_FULL:'Both cart spaces are full.',INSUFFICIENT_STOCK:'There is too little material here.',DELIVER_TWO_PLANKS:'Deliver two planks to the site first.',END_OF_TEST_LANE:'You reached the end of this test lane.',SPEED_LIMIT:'Wait a moment before taking another step.'};
const actions={Depot:[['makePlanks','Craft planks'],['loadCart','Load one plank']],Handcart:[['takeHandle','Take handle'],['releaseHandle','Park handcart']], 'Building site':[['unloadCart','Unload one plank'],['startSite','Build foundation']]};
let world,busy=false,syncing=false;
function draw(){
 const e=world.expedition,p=world.characters[net.actor],inv=world.inventories;
 $('title').textContent=p.name;$('position').textContent='Founder '+p.x+' m · cart '+e.cart.x+' m · handle: '+(e.cart.handler||'parked');
 const focus=$('focus').value;
 $('inspect').textContent=focus==='Depot'?inv.depot.wood+' wood · '+inv.depot.plank+' planks':focus==='Handcart'?inv.handcart.plank+' of 2 plank spaces used':inv.worksite.plank+' planks at site · '+world.foundations.length+' foundations';
 const canvas=$('world');canvas.width=340;canvas.height=116;const ctx=canvas.getContext('2d');
 function point(x,y){const v=project(x-125,y-126,0,0,14);return [170+v.x,64+v.y];}
 ctx.fillStyle='#284437';ctx.fillRect(0,0,340,116);
 function mark(x,y,label,color,offset){const [a,b]=point(x,y);ctx.fillStyle=color;ctx.fillRect(a-4,b-5,8,5);ctx.font='12px sans-serif';ctx.fillText(label,a-12,b+offset);}
 mark(e.depot.x,126,'Depot','#f9c773',16);mark(e.site.x,126,world.foundations.length?'Foundation':'Site','#c9d7c1',16);
 mark(e.cart.x,126,'Cart','#d5a472',-10);
 for(const [id] of Object.entries(e.profiles)){const c=world.characters[id];mark(c.x,c.y,c.name,'#b5e6ed',-25);}
 const read=e.profiles[net.actor].readThrough;
 $('journal').textContent=world.history.filter(h=>h.version>read&&!['stepLane','readJournal'].includes(h.type)).slice(-12).map(h=>'#'+h.version+' '+(h.actor||'worksite')+' · '+(h.type==='workResolved'?'foundation '+h.status:events[h.type]||h.type)).join('\n')||'No new recorded activity.';
}
function buttons(){const a=$('actions');a.replaceChildren();for(const [key,label] of actions[$('focus').value]){const btn=document.createElement('button');btn.textContent=label;btn.dataset.action=key;a.append(btn);}if(world)draw();}
async function refresh(){if(!net.token||syncing||busy)return;syncing=true;try{if(net.pending)await net.retry();const r=await net.request('world');if(!r.world)throw Error(r.code);world=r.world;const created=!!world.expedition.profiles[net.actor];$('login').hidden=true;$('creation').hidden=created;$('play').hidden=!created;if(created)draw();}catch(err){$('message').textContent=err.message;if(!net.token)$('login').hidden=false;}finally{syncing=false;}}
async function command(c){if(busy)return;busy=true;try{const r=await net.command(c);$('message').textContent=r.ok?'Confirmed':blockers[r.code]||r.message||r.code;}catch(err){$('message').textContent=err.message;}finally{busy=false;await refresh();}}
$('login').onsubmit=async ev=>{ev.preventDefault();try{await net.login($('actor').value,$('key').value);$('key').value='';await refresh();}catch(err){$('message').textContent=err.message;}};
$('creation').onsubmit=ev=>{ev.preventDefault();command({type:'createFounder',name:$('name').value,training:$('training').value,start:$('start').value,policy:$('policy').value});};
$('play').onclick=ev=>{const btn=ev.target.closest('[data-action]');if(btn)command({type:btn.dataset.action,...(btn.dataset.direction?{direction:Number(btn.dataset.direction)}:{})});};
$('focus').onchange=buttons;buttons();refresh();setInterval(refresh,450);
