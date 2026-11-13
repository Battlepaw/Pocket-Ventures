import {requireRule as check, transfer, available, tilePermission, allowed} from './authority.mjs';
import {canMove,flat,surface} from '../shared/geometry.mjs';
import {config} from './fixture.mjs';

// One short, straight test lane. Coordinates are world metres.
const depotX=121, siteX=129, laneY=126;
export function seedFounder(w){
  w.expedition={profiles:{},cart:{x:depotX,y:laneY,handler:null},depot:{x:depotX,y:laneY},site:{x:siteX,y:laneY,tx:32,ty:31}};
  w.inventories.depot={wood:8,plank:0};
  w.inventories.handcart={plank:0};
  w.inventories.worksite={plank:0};
  for(const actor of ['alice','bob'])w.inventories[actor]={wood:0,plank:0,iron:0,soil:0};
  return w;
}
export function founderAction(w,actor,c,now){
  const e=w.expedition, p=w.characters[actor], cart=e.cart;
  check(actor==='alice'||actor==='bob','FORBIDDEN');
  if(c.type==='createFounder'){
    check(!e.profiles[actor],'FOUNDER_EXISTS');
    check(typeof c.name==='string'&&c.name.trim().length>0&&c.name.trim().length<=32,'INVALID_NAME');
    check(['woodworker','hauler'].includes(c.training)&&['stasis','finishAssignment'].includes(c.policy)&&['depot','worksite'].includes(c.start),'CHOOSE_START_OPTIONS');
    e.profiles[actor]={training:c.training,policy:c.policy,start:c.start,readThrough:0};
    Object.assign(p,{name:c.name.trim(),x:c.start==='depot'?depotX:siteX,y:laneY,z:0,lastMove:now});
    return;
  }
  const profile=e.profiles[actor];check(profile,'CREATE_FOUNDER_FIRST');
  const at=(x)=>Math.hypot(p.x-x,p.y-laneY)<=1;
  const hasCart=()=>check(cart.handler===actor,'TAKE_CART_HANDLE');
  switch(c.type){
    case 'readJournal':profile.readThrough=w.version;break;
    case 'takeHandle':
      check(at(cart.x),'APPROACH_CART');check(!cart.handler||cart.handler===actor,'CART_IN_USE');cart.handler=actor;break;
    case 'releaseHandle':hasCart();cart.handler=null;break;
    case 'stepLane':{
      check(c.direction===1||c.direction===-1,'INVALID_DIRECTION');
      const next={x:p.x+c.direction,y:laneY};
      check(now-p.lastMove>=250,'SPEED_LIMIT');
      check(next.x>=depotX&&next.x<=siteX,'END_OF_TEST_LANE');
      check(canMove(w,p,next,config.maxSlope),'BLOCKED');
      if(cart.handler===actor){
        const end={x:cart.x+c.direction,y:laneY};
        check(end.x>=depotX&&end.x<=siteX&&canMove(w,cart,end,config.maxSlope),'CART_BLOCKED');cart.x=end.x;
      }
      Object.assign(p,next,{z:surface(w.terrain,next.x,next.y),lastMove:now});break;
    }
    case 'makePlanks':{
      check(at(depotX),'APPROACH_DEPOT');
      const batch=profile.training==='woodworker'?2:1;
      check(available(w,'depot','wood')>=batch,'INSUFFICIENT_STOCK');
      w.inventories.depot.wood-=batch;w.inventories.depot.plank+=batch;break;
    }
    case 'loadCart':
      hasCart();check(at(depotX)&&Math.abs(cart.x-depotX)<=1,'APPROACH_DEPOT');
      check(w.inventories.handcart.plank<2,'CART_FULL');transfer(w,'depot','handcart','plank',1);break;
    case 'unloadCart':
      hasCart();check(at(siteX)&&Math.abs(cart.x-siteX)<=1,'APPROACH_SITE');transfer(w,'handcart','worksite','plank',1);break;
    case 'startSite':{
      check(at(siteX),'APPROACH_SITE');
      const {tx,ty}=e.site;
      check(allowed(w,actor,'work','development')&&tilePermission(w,actor,'build',tx,ty),'FORBIDDEN');
      check(flat(w.terrain,tx,ty)&&!w.protectedTiles.includes(tx+','+ty)&&!w.obstacles.includes(tx+','+ty),'SITE_BLOCKED');
      check(!w.foundations.some(f=>f.x===tx&&f.y===ty)&&!Object.values(w.workOrders).some(j=>j.x===tx&&j.y===ty&&j.status==='pending'),'SITE_RESERVED');
      check(available(w,'worksite','plank')>=2,'DELIVER_TWO_PLANKS');
      const id='work:'+actor+':'+c.requestId, materials={inventory:'worksite',item:'plank',quantity:2};
      w.reservations[id]={...materials};w.workOrders[id]={id,actor,x:tx,y:ty,status:'pending',materials,due:now+config.workDurationMs,offlineAuthorized:profile.policy==='finishAssignment'};break;
    }
    default:check(false,'UNKNOWN_FOUNDER_ACTION');
  }
}
