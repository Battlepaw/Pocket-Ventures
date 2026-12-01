// Must run in a real graphical session (DISPLAY), not a headless renderer.
import {once} from 'node:events';
import {spawn} from 'node:child_process';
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
let child;
try{
  child=spawn(process.env.PV_GODOT_BIN??'godot',['--path','godot','--audio-driver','Dummy','--script','res://tests/render_trial.gd','--',
    `--config=${config}`,`--captures=${destination}`],{cwd:repo,stdio:['ignore','pipe','pipe'],env:process.env});
  let output='';child.stdout.on('data',b=>{output+=b;process.stdout.write(b);});
  child.stderr.on('data',b=>{output+=b;process.stderr.write(b);});
  const timeout=setTimeout(()=>child.kill('SIGTERM'),45000);
  const [code]=await once(child,'exit');clearTimeout(timeout);
  writeFileSync(resolve(destination,'render.log'),output);
  assert.equal(code,0,'Graphical client acceptance failed');
  const report=JSON.parse(readFileSync(resolve(destination,'visual-report.json')));
  assert.equal(report.status,'PASS',JSON.stringify(report.failures));
  assert.ok(!/SCRIPT ERROR|Parse Error/.test(output),'Runtime script error');
  console.log(`Native visual acceptance: ${report.checks} checks passed; screenshots saved.`);
}finally{
  if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  await app.close();rmSync(temporary,{recursive:true,force:true});
}
