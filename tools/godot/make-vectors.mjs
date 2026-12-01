import {writeFileSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {surface, triangles, soilDelta, affectedTiles} from '../../shared/geometry.mjs';

export function makeVectors(path) {
  const terrain = {};
  let random = 41;
  for (let y = 28; y <= 36; y++) for (let x = 28; x <= 36; x++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    terrain[`${x},${y}`] = (random % 21 - 10) * 100;
  }
  // Explicit nonplanar and boundary cases, including negative integer-mm heights.
  Object.assign(terrain, {'0,0': -200, '1,0': 700, '1,1': 1600, '0,1': 100,
    '63,63': 100, '64,63': 300, '64,64': 900, '63,64': -100});
  const cells = [[0,0],[63,63], ...Array.from({length:64},(_,i)=>[28+i%8,28+Math.floor(i/8)])];
  const faces = [], heights = [];
  for (const [x,y] of cells) {
    const fan = triangles(terrain,x,y);
    faces.push({tile:[x,y],faces:fan});
    for (const t of fan) {
      const px=t.reduce((s,v)=>s+v[0],0)/3, py=t.reduce((s,v)=>s+v[1],0)/3;
      heights.push({x:px,y:py,z:surface(terrain,px,py)});
    }
    for (const [u,v] of [[.1,.2],[.8,.15],[.8,.75],[.1,.85],[.5,.5],[0,0],[.999,.5]]) {
      const px=(x+u)*4,py=(y+v)*4;
      heights.push({x:px,y:py,z:surface(terrain,px,py)});
    }
  }
  const soil = [[32,32],[0,0],[0,32],[64,64]].map(([x,y])=>
    ({corner:[x,y],deltaMm:100,units:soilDelta(x,y,100),affected:affectedTiles(x,y)}));
  const document={schema:1,source:'shared/geometry.mjs at baseline 59100cc',terrain,faces,heights,soil};
  mkdirSync(resolve(path,'..'),{recursive:true});
  writeFileSync(path,JSON.stringify(document));
  return document;
}

if (process.argv[1]?.endsWith('make-vectors.mjs')) makeVectors(resolve(process.argv[2]??'evidence/godot/geometry-vectors.json'));
