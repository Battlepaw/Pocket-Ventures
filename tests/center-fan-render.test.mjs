import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTriangles,tileVertices,triangles,TILE} from '../shared/geometry.mjs';
test('render fan uses four triangles and preserves corners',()=>{
 const h={'0,0':1000,'1,0':3000,'1,1':7000,'0,1':2000};
 const ts=renderTriangles(h,0,0),v=tileVertices(h,0,0);
 assert.equal(ts.length,4);
 assert.deepEqual(ts.map(t=>t[0]),v);
 for(const t of ts)assert.deepEqual(t[2],[TILE/2,TILE/2,3.25]);
 assert.equal(triangles(h,0,0).length,4,'simulation uses authoritative fan');
});
test('adjacent fans share exact corner and edge heights',()=>{
 const h={'1,0':3000,'1,1':7000,'0,0':1000,'0,1':2000,'2,0':4000,'2,1':5000};
 const left=renderTriangles(h,0,0),right=renderTriangles(h,1,0);
 assert.deepEqual(left[1][0],right[0][0]);
 assert.deepEqual(left[2][0],right[3][0]);
});
import {surface,triangleSlope,soilDelta,canMove} from '../shared/geometry.mjs';
function baryHeight(t,p) {
 const [a,b,c]=t,det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
 const wa=((b[1]-c[1])*(p[0]-c[0])+(c[0]-b[0])*(p[1]-c[1]))/det;
 const wb=((c[1]-a[1])*(p[0]-c[0])+(a[0]-c[0])*(p[1]-c[1]))/det;
 return wa*a[2]+wb*b[2]+(1-wa-wb)*c[2];
}
test('simulation height matches each rendered fan face at interior and center',()=>{
 const h={'0,0':1000,'1,0':3000,'1,1':7000,'0,1':2000};
 for(const t of triangles(h,0,0)) {
   const p=[t.reduce((s,v)=>s+v[0],0)/3,t.reduce((s,v)=>s+v[1],0)/3];
   assert.ok(Math.abs(surface(h,...p)-baryHeight(t,p))<1e-10);
 }
 assert.equal(surface(h,2,2),3.25);
});
test('soil accounting is exact for center fan, including boundary corners',()=>{
 assert.equal(soilDelta(32,32,100),4800);
 assert.equal(soilDelta(0,0,100),1200);
 assert.equal(soilDelta(0,32,100),2400);
});
test('movement slope uses full planar gradient rather than edge-only checks',()=>{
 const h={'0,0':0,'1,0':1000,'1,1':0,'0,1':0};
 const t=triangles(h,0,0);
 assert.ok(t.every(face=>Number.isFinite(triangleSlope(face))));
 const world={terrain:h,walls:[]};
 assert.equal(canMove(world,{x:1,y:1},{x:1.2,y:1.2},.05),false);
 assert.equal(canMove(world,{x:1,y:1},{x:1.2,y:1.2},1),true);
});
