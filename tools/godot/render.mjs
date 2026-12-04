// Requires graphical DISPLAY (native or Xvfb), not Godot's headless dummy renderer.
import {once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {startServer} from '../../server/main.mjs';
import {prepareTrial} from './fixture.mjs';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const destination=resolve(repo,'evidence/godot/visual');
mkdirSync(destination,{recursive:true});
if(!process.env.DISPLAY)throw Error('A graphical DISPLAY is required. Run from the shared desktop terminal.');
const temporary=mkdtempSync(join(tmpdir(),'pv-godot-render-'));
const keys=Object.fromEntries(['alice','bob','visitor'].map(a=>[a,randomBytes(24).toString('hex')]));
const app=startServer({dbPath:join(temporary,'world.sqlite'),port:0,environment:'test',keys,quiet:true});
prepareTrial(app.store);await once(app.server,'listening');
const config=join(temporary,'session.json');
writeFileSync(config,JSON.stringify({server:`http://127.0.0.1:${app.server.address().port}`,keys,state_dir:temporary}),{mode:0o600});
let child,video,videoError,videoLog='';
async function stopVideo(){
  if(video&&video.exitCode===null&&video.signalCode===null){video.kill('SIGINT');await once(video,'exit');}
}
try{
  if(process.env.PV_RECORD_VIDEO==='1'){
    assert.equal(spawnSync('ffmpeg',['-version']).status,0,'Optional video recording requires ffmpeg');
    video=spawn('ffmpeg',['-y','-f','x11grab','-framerate','20','-video_size','1280x900','-draw_mouse','0',
      '-i',process.env.DISPLAY,'-an','-c:v','libx264','-preset','veryfast','-crf','26','-pix_fmt','yuv420p',
      '-movflags','+faststart',resolve(destination,'streaming-preview.mp4')],{stdio:['ignore','ignore','pipe'],env:process.env});
    video.stderr.on('data',b=>videoLog+=b);video.on('error',error=>videoError=error);
  }
  child=spawn(process.env.PV_GODOT_BIN??'godot',['--path','godot','--audio-driver','Dummy','--script','res://tests/render_trial.gd','--',
    `--config=${config}`,`--captures=${destination}`],{cwd:repo,stdio:['ignore','pipe','pipe'],env:process.env});
  let output='';child.stdout.on('data',b=>{output+=b;process.stdout.write(b);});
  child.stderr.on('data',b=>{output+=b;process.stderr.write(b);});
  const timeout=setTimeout(()=>child.kill('SIGTERM'),120000);
  const [code]=await once(child,'exit');clearTimeout(timeout);
  writeFileSync(resolve(destination,'render.log'),output);
  assert.equal(code,0,'Graphical client acceptance failed');
  const report=JSON.parse(readFileSync(resolve(destination,'visual-report.json')));
  assert.equal(report.status,'PASS',JSON.stringify(report.failures));
  assert.ok(!/SCRIPT ERROR|Parse Error/.test(output),'Runtime script error');
  if(video){
    await stopVideo();assert.ok(!videoError,videoError?.message);
    const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate',
      '-of','json',resolve(destination,'streaming-preview.mp4')],{encoding:'utf8'});
    assert.equal(probe.status,0,videoLog.slice(-1500));
    const recording=JSON.parse(probe.stdout);assert.ok(Number(recording.format.duration)>1,'Recorded moving renderer');
    writeFileSync(resolve(destination,'video-report.json'),JSON.stringify({ranAt:new Date().toISOString(),
      capture:'Actual X11 framebuffer, recorded during the passing graphical test',
      scope:'Software desktop demonstration; not an Android performance test',...recording},null,2)+'\n');
  }
  console.log(`Native visual acceptance: ${report.checks} checks passed; screenshots saved.`);
}finally{
  if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  await stopVideo();
  await app.close();rmSync(temporary,{recursive:true,force:true});
}
