import {readFileSync} from 'node:fs';
import {edgeKey} from '../shared/geometry.mjs';
export const config=JSON.parse(readFileSync(new URL('../config/fixture.json',import.meta.url)));
export function initialWorld(now=Date.now()) {
 return {schema:1,version:0,seed:config.seed,clock:{epoch:now,processed:now},terrain:{},cover:{},
  characters:{alice:{id:'alice',name:'Tester A',x:125,y:125,z:0,facing:0,lastMove:0},bob:{id:'bob',name:'Tester B',x:127,y:125,z:0,facing:0,lastMove:0},visitor:{id:'visitor',name:'Visitor',x:125,y:127,z:0,facing:0,lastMove:0}},
  objects:{crate:{id:'crate',name:'Shared supply crate',owner:'development',x:129,y:129,orientation:0,version:0}},
  inventories:{alice:{wood:5,soil:48000,iron:10000},bob:{wood:5,soil:48000,iron:10000},visitor:{wood:0,soil:0,iron:0},crate:{wood:1,soil:0,iron:0},project:{wood:0,soil:0,iron:0}},
  grants:[...['alice','bob'].flatMap(actor=>[{actor,action:'move',scope:'crate'},{actor,action:'take',scope:'crate'},{actor,action:'terrain',scope:'development'},{actor,action:'build',scope:'development'},{actor,action:'work',scope:'development'}])],
  claims:[{id:'development',minX:0,minY:0,maxX:63,maxY:63}],protectedTiles:[],obstacles:[],
  walls:[{id:edgeKey([34,30],[34,31]),a:[34,30],b:[34,31]}],foundations:[],reservations:{},workOrders:{},history:[]};
}
