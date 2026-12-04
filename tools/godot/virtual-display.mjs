// Optional Linux graphical harness. Uses real OpenGL on Xvfb, not Godot's dummy renderer.
// All child processes share this invocation's network namespace. No public game service.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomInt} from 'node:crypto';
import net from 'node:net';

const temporary=mkdtempSync(join(tmpdir(),'pv-virtual-display-'));
const display=String(randomInt(200,500)), auth=join(temporary,'Xauthority');
const fields=[Buffer.alloc(0),Buffer.from(display),Buffer.from('MIT-MAGIC-COOKIE-1'),randomBytes(16)];
const record=[Buffer.from([255,255])]; // FamilyWild address, exact display number.
for(const field of fields){const size=Buffer.alloc(2);size.writeUInt16BE(field.length);record.push(size,field);}
writeFileSync(auth,Buffer.concat(record),{mode:0o600});
const x=spawn(process.env.PV_XVFB_BIN??'Xvfb',[`:${display}`,'-screen','0','1280x900x24',
  '-nolisten','local','-nolisten','unix','-listen','tcp','-auth',auth,'-noreset'],{stdio:['ignore','ignore','pipe']});
let xLog='',startupError; x.stderr.on('data',b=>xLog+=b);x.on('error',e=>startupError=e);
let child;
const reachable=()=>new Promise(resolve=>{const socket=net.connect(6000+Number(display),'127.0.0.1',()=>{
  socket.destroy();resolve(true);
});socket.on('error',()=>resolve(false));socket.setTimeout(100,()=>{socket.destroy();resolve(false);});});
try{
  let ready=false;
  for(let attempt=0;attempt<50&&!startupError&&x.exitCode===null;attempt++){
    if(await reachable()){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  if(!ready)throw Error(`Xvfb unavailable: ${startupError?.message??xLog}. Set PV_XVFB_BIN to an installed Xvfb executable.`);
  const [command,...args]=process.argv.slice(2).length?process.argv.slice(2):[process.execPath,'tools/godot/render.mjs'];
  child=spawn(command,args,{stdio:'inherit',env:{...process.env,DISPLAY:`127.0.0.1:${display}`,XAUTHORITY:auth,
    LIBGL_ALWAYS_SOFTWARE:'1',PV_VIRTUAL_DISPLAY:'Xvfb / software OpenGL'}});
  const [code]=await once(child,'exit');process.exitCode=code??1;
}finally{
  if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  if(x.pid&&x.exitCode===null&&x.signalCode===null){x.kill('SIGTERM');await once(x,'exit');}
  rmSync(temporary,{recursive:true,force:true});
}
