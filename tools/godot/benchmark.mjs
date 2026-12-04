// Matched, alternating baseline/current runs on one graphical display.
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const baseline=process.argv.find(x=>x.startsWith('--baseline-dir='))?.slice(15);
assert.ok(baseline,'Pass --baseline-dir=/path/to/ea7df33/worktree');
assert.ok(process.env.DISPLAY,'Use a graphical DISPLAY or virtual-display.mjs');
const baselineCommit='ea7df33866c1771960dd486e1c67bd6fcf618d8e';
const head=spawnSync('git',['-C',baseline,'rev-parse','HEAD'],{encoding:'utf8'});
assert.equal(head.stdout.trim(),baselineCommit,'Baseline must be the saved streaming candidate');
const clean=spawnSync('git',['-C',baseline,'diff','--quiet']);assert.equal(clean.status,0,'Baseline tracked sources must be unchanged');
copyFileSync('godot/tests/terrain_benchmark.gd',resolve(baseline,'godot/tests/terrain_benchmark.gd'));
const output=resolve('evidence/godot/performance');mkdirSync(output,{recursive:true});
const runs=[];
async function run(label,round,directory){
  const path=resolve(output,`${label}-${round}.json`);
  const child=spawn(process.env.PV_GODOT_BIN??'godot',['--path',resolve(directory,'godot'),'--audio-driver','Dummy',
    '--script','res://tests/terrain_benchmark.gd','--',`--output=${path}`],{stdio:['ignore','pipe','pipe'],env:process.env});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const timeout=setTimeout(()=>child.kill('SIGTERM'),45000);
  const [code]=await once(child,'exit');clearTimeout(timeout);
  writeFileSync(resolve(output,`${label}-${round}.log`),log);
  assert.equal(code,0,log.slice(-1800));assert.ok(!/SCRIPT ERROR|Parse Error/.test(log));
  const result=JSON.parse(readFileSync(path));assert.equal(result.status,'PASS');
  runs.push({label,round,...result});console.log(`${label} ${round}: max frame ${result.frame_ms_max.toFixed(1)} ms; publish ${result.publish_ms_max.toFixed(3)} ms`);
}
for(let round=1;round<=3;round++){
  const order=round%2?[['before',baseline],['after','.']]:[['after','.'],['before',baseline]];
  for(const [label,directory] of order)await run(label,round,directory);
}
const median=a=>{a.sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
const summaries={};for(const label of ['before','after']){
  const selected=runs.filter(r=>r.label===label);summaries[label]={};
  for(const metric of ['frame_ms_p50','frame_ms_p95','frame_ms_max','publish_ms_p50','publish_ms_max','edit_latency_ms_p50'])
    summaries[label][`median_run_${metric}`]=median(selected.map(r=>r[metric]));
}
writeFileSync(resolve(output,'comparison.json'),JSON.stringify({ranAt:new Date().toISOString(),baselineCommit,
  method:'Three alternating matched runs per candidate; 16 shared-corner edits per run; 8 warmup frames; actual OpenGL; no video recording',
  renderer:'Mesa llvmpipe software desktop; not physical Android',timingAcceptance:'MEASUREMENT ONLY; no frame-budget guarantee',
  geometryFailures:runs.reduce((n,r)=>n+r.failures.length,0),summaries,runs},null,2)+'\n');
