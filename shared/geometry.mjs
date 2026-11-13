export const TILE = 4, CHUNK = 32, SIZE = 64;
export const key = (x,y) => `${x},${y}`;
export const inTile = (x,y) => Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<SIZE&&y<SIZE;
export const height = (terrain,x,y) => (terrain[key(x,y)]??0)/1000;
export function tileVertices(terrain,x,y) {
  return [[x,y],[x+1,y],[x+1,y+1],[x,y+1]].map(([a,b])=>[a*TILE,b*TILE,height(terrain,a,b)]);
}
// Authoritative piecewise-planar center-fan surface: one shared corner grid,
// one derived (non-editable) center and four triangles per terrain cell.
export function triangles(terrain,x,y) {
  const v=tileVertices(terrain,x,y);
  const center=[(x+.5)*TILE,(y+.5)*TILE,v.reduce((sum,p)=>sum+p[2],0)/4];
  return [[v[0],v[1],center],[v[1],v[2],center],[v[2],v[3],center],[v[3],v[0],center]];
}
// Compatibility alias for clients built against the earlier rendering experiment.
export const renderTriangles=triangles;
export function surface(terrain,x,y) {
  if(!Number.isFinite(x)||!Number.isFinite(y))return NaN;
  const tx=Math.min(SIZE-1,Math.max(0,Math.floor(x/TILE)));
  const ty=Math.min(SIZE-1,Math.max(0,Math.floor(y/TILE)));
  const u=x/TILE-tx,v=y/TILE-ty;
  const [a,b,c,d]=tileVertices(terrain,tx,ty).map(p=>p[2]);
  const center=(a+b+c+d)/4;
  // Four triangular sectors around the center; each is barycentrically linear.
  if(v<=u&&v<=1-u)return a*(1-u-v)+b*(u-v)+center*(2*v);
  if(v<=u&&v>=1-u)return b*(u-v)+c*(u+v-1)+center*(2-2*u);
  if(v>=u&&v>=1-u)return c*(u+v-1)+d*(v-u)+center*(2-2*v);
  return d*(v-u)+a*(1-u-v)+center*(2*u);
}
// Magnitude of the exact planar gradient of a triangle (rise / horizontal run).
export function triangleSlope(t) {
  const [a,b,c]=t;
  const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1];
  const det=ux*vy-uy*vx;
  if(!det)return Infinity;
  const dz1=b[2]-a[2],dz2=c[2]-a[2];
  return Math.hypot((dz1*vy-dz2*uy)/det,(ux*dz2-vx*dz1)/det);
}
export function affectedTiles(x,y) {return [[x-1,y-1],[x,y-1],[x-1,y],[x,y]].filter(([a,b])=>inTile(a,b));}
// Volume unit = 1/3 litre. A center-fan triangle has area 4 m².
// A changed corner contributes area/3 directly plus 1/4 of the center
// contribution for all four fan triangles: 4 m² per affected cell.
// With integer-mm heights this is exactly 12 units per affected cell/mm.
export function soilDelta(x,y,deltaMm) {
  return affectedTiles(x,y).length*12*deltaMm;
}
export function quadrant(x,y,q) {return {x:x*TILE+(q%2?3:1),y:y*TILE+(q<2?1:3)};}
export function flat(terrain,x,y,w=1,h=1) {
  const z=height(terrain,x,y);
  for(let a=x;a<=x+w;a++)for(let b=y;b<=y+h;b++)if(height(terrain,a,b)!==z)return false;
  return true;
}
export function edgeKey(a,b) {return [key(...a),key(...b)].sort().join('|');}
export function project(x,y,z=0,rotation=0,scale=12) {
  for(let i=0;i<rotation;i++) [x,y]=[-y,x];
  return {x:(x-y)*scale,y:(x+y)*scale/2-z*scale*2};
}
export function unproject(x,y,rotation=0,scale=12) {
  let a=x/(2*scale)+y/scale,b=y/scale-x/(2*scale);
  for(let i=0;i<rotation;i++) [a,b]=[b,-a];return {x:a,y:b};
}
function intersects(a,b,c,d) {
  const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  const eps=1e-8;
  if(Math.max(a.x,b.x)+eps<Math.min(c.x,d.x)||Math.max(c.x,d.x)+eps<Math.min(a.x,b.x)||Math.max(a.y,b.y)+eps<Math.min(c.y,d.y)||Math.max(c.y,d.y)+eps<Math.min(a.y,b.y))return false;
  return cross(a,b,c)*cross(a,b,d)<=eps&&cross(c,d,a)*cross(c,d,b)<=eps;
}
export function canMove(world,a,b,maxSlope) {
  if(!Number.isFinite(b.x)||!Number.isFinite(b.y)||b.x<.1||b.y<.1||b.x>=SIZE*TILE-.1||b.y>=SIZE*TILE-.1)return false;
  for(const wall of world.walls)if(intersects(a,b,{x:wall.a[0]*TILE,y:wall.a[1]*TILE},{x:wall.b[0]*TILE,y:wall.b[1]*TILE}))return false;
  const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.1));
  for(let i=0;i<=n;i++) {
    const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
    const ts=triangles(world.terrain,Math.floor(x/TILE),Math.floor(y/TILE));
    for(const t of ts)if(triangleSlope(t)>maxSlope+1e-12)return false;
  }return true;
}
