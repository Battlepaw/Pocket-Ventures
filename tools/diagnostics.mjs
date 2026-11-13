import {spawnSync} from 'node:child_process';import {mkdirSync,writeFileSync,readdirSync} from 'node:fs';
mkdirSync('evidence',{recursive:true});const files=readdirSync('tests').filter(f=>f.endsWith('.test.mjs')).sort().map(f=>'tests/'+f),started=performance.now();
const result=spawnSync(process.execPath,['--test',...files],{encoding:'utf8',timeout:60000});
const report={build:'0.3.0',date:new Date().toISOString(),runtime:process.version,platform:process.platform,durationMs:Math.round(performance.now()-started),status:result.status===0?'PASS':'FAIL',exitCode:result.status,stdout:result.stdout,stderr:result.stderr};
writeFileSync('evidence/test-results.json',JSON.stringify(report,null,2));writeFileSync('evidence/test-results.txt',result.stdout+'\n'+result.stderr);console.log(result.stdout);process.exitCode=result.status??1;
