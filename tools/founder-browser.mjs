import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {startServer} from '../server/main.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES].filter(Boolean)}));
const dir=mkdtempSync(join(tmpdir(),'pv-founder-ui-'));
const options={dbPath:join(dir,'world.sqlite'),port:0,environment:'test',scenario:'founder',keys:{alice:'a',bob:'b'},quiet:true};
let app=startServer(options),browser;
try{
 await once(app.server,'listening');const port=app.server.address().port,url='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.PV_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-gpu']});
 const errors=[];
 async function create(actor,key,name){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url);await page.selectOption('#actor',actor);await page.fill('#key',key);await page.getByText('Connect',{exact:true}).click();
  await page.fill('#name',name);await page.selectOption('#policy','finishAssignment');await page.getByText('Create founder',{exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#play').hidden);return page;
 }
 const a=await create('alice','a','Rowan'),b=await create('bob','b','Ash');
 async function action(label){
  const v=app.store.read().version;await a.getByRole('button',{name:label,exact:true}).click();
  await a.waitForFunction(n=>window.performance.now()>0&&document.querySelector('#message').textContent==='Confirmed',v);
  assert.ok(app.store.read().version>v,label);
 }
 await action('Craft planks');await a.selectOption('#focus','Handcart');await action('Take handle');
 await a.selectOption('#focus','Depot');await action('Load one plank');await action('Load one plank');
 await b.selectOption('#focus','Handcart');await b.waitForFunction(()=>document.querySelector('#inspect').textContent.startsWith('2 of 2'));
 for(let i=0;i<8;i++){await a.waitForTimeout(275);await action('Step toward site');}
 await a.selectOption('#focus','Building site');await action('Unload one plank');await action('Unload one plank');await action('Build foundation');
 await a.waitForFunction(()=>document.querySelector('#inspect').textContent.includes('1 foundations'));
 await app.close();app=startServer({...options,port});await once(app.server,'listening');await a.reload();
 await a.waitForFunction(()=>document.querySelector('#journal').textContent.includes('foundation complete'));
 assert.equal(await a.locator('#title').textContent(),'Rowan');
 await a.selectOption('#focus','Building site');await a.waitForFunction(()=>document.querySelector('#inspect').textContent.includes('1 foundations'));
 mkdirSync('evidence/founder',{recursive:true});await a.screenshot({path:'evidence/founder/return.png',fullPage:true});
 await action('Mark entries read');await a.waitForFunction(()=>document.querySelector('#journal').textContent.includes('No new'));
 assert.equal(app.store.read().inventories.project.plank,2);assert.deepEqual(errors,[]);
 console.log('PASS: two browsers created founders, observed shared cargo, moved cart, delivered planks, built one foundation, reloaded after server restart, and read the journal.');
}finally{await browser?.close();await app.close();rmSync(dir,{recursive:true,force:true});}
