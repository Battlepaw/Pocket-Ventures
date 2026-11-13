import {project,surface,renderTriangles,quadrant} from '/shared/geometry.mjs';
export class Renderer {
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.camera={x:128,y:128,rotation:0,scale:12,follow:true};this.hits=[];}
 screen(x,y,z=0){const c=this.camera,p=project(x-c.x,y-c.y,z,c.rotation,c.scale);return {x:p.x+this.canvas.width/2,y:p.y+this.canvas.height*.48};}
 draw(w,actor,preview){const canvas=this.canvas,ctx=this.ctx,c=this.camera;canvas.width=innerWidth;canvas.height=innerHeight;ctx.imageSmoothingEnabled=false;ctx.fillStyle='#293f32';ctx.fillRect(0,0,canvas.width,canvas.height);if(!w)return;
  if(c.follow){c.x=w.characters[actor].x;c.y=w.characters[actor].y;}
  const radius=Math.ceil(Math.max(canvas.width,canvas.height)/(c.scale*4))+4,tx=Math.floor(c.x/4),ty=Math.floor(c.y/4);
  for(let y=Math.max(0,ty-radius);y<Math.min(64,ty+radius);y++)for(let x=Math.max(0,tx-radius);x<Math.min(64,tx+radius);x++){
   const ts=renderTriangles(w.terrain,x,y);ts.forEach((t,i)=>{const pts=t.map(p=>this.screen(...p));ctx.beginPath();pts.forEach((p,j)=>j?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=w.cover[`${x},${y}`]==='dirt'?(i?'#76634a':'#817052'):((x*13+y*7)%5===0?'#4b6745':i?'#42613f':'#466643');ctx.fill();ctx.strokeStyle='#365438';ctx.lineWidth=.5;ctx.stroke();});
   if(x===31||x===32||y===31||y===32){const p=this.screen(x*4,y*4,surface(w.terrain,x*4,y*4));ctx.fillStyle='#c9b571';ctx.fillRect(p.x-1,p.y-1,2,2);}
  }
  for(const f of w.foundations){const pts=[[f.x*4,f.y*4],[(f.x+1)*4,f.y*4],[(f.x+1)*4,(f.y+1)*4],[f.x*4,(f.y+1)*4]].map(([x,y])=>this.screen(x,y,surface(w.terrain,x,y)+.02));ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle='#929188';ctx.fill();}
  for(const wall of w.walls){const a=this.screen(wall.a[0]*4,wall.a[1]*4,0),b=this.screen(wall.b[0]*4,wall.b[1]*4,0);ctx.strokeStyle='#aca594';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(a.x,a.y-14);ctx.lineTo(b.x,b.y-14);ctx.stroke();}
  this.hits=[];const objects=[...Object.values(w.objects).map(o=>({...o,kind:'object'})),...Object.values(w.characters).map(o=>({...o,kind:'person'}))].sort((a,b)=>this.screen(a.x,a.y).y-this.screen(b.x,b.y).y);
  for(const o of objects){const p=this.screen(o.x,o.y,surface(w.terrain,o.x,o.y));ctx.fillStyle='#14271b66';ctx.beginPath();ctx.ellipse(p.x,p.y,10,4,0,0,7);ctx.fill();
   if(o.kind==='object'){ctx.fillStyle='#a67a48';ctx.fillRect(p.x-12,p.y-20,24,18);ctx.strokeStyle='#493b29';ctx.lineWidth=2;ctx.strokeRect(p.x-12,p.y-20,24,18);ctx.beginPath();ctx.moveTo(p.x-10,p.y-18);ctx.lineTo(p.x+10,p.y-4);ctx.stroke();ctx.fillStyle='#f3d990';ctx.fillText(['N','E','S','W'][o.orientation],p.x-3,p.y-24);this.hits.push({id:o.id,x:p.x,y:p.y-10});}
   else{const h=1.75*c.scale*2;ctx.fillStyle=o.id===actor?'#63b1ac':'#bd9464';ctx.fillRect(p.x-5,p.y-h+10,10,h-14);ctx.fillStyle='#dbc3a0';ctx.fillRect(p.x-4,p.y-h,8,9);ctx.fillStyle='#202e29';ctx.fillRect(p.x-5,p.y-5,4,5);ctx.fillRect(p.x+1,p.y-5,4,5);ctx.fillStyle='#f2ebd7';ctx.font='11px system-ui';ctx.textAlign='center';ctx.fillText(o.name,p.x,p.y-h-6);}
  }
  if(preview){const p=this.screen(preview.x,preview.y,surface(w.terrain,preview.x,preview.y));ctx.strokeStyle='#f9d77e';ctx.lineWidth=3;ctx.strokeRect(p.x-14,p.y-22,28,24);}
 }
}
