import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {startServer} from '../server/main.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES].filter(Boolean)}));
const dir=mkdtempSync(join(tmpdir(),'pv-terrain-ui-'));
const options={dbPath:join(dir,'world.sqlite'),port:0,environment:'test',scenario:'foundation',keys:{alice:'a',bob:'b'},quiet:true};
let app=startServer(options),browser;
try{
 await once(app.server,'listening');const port=app.server.address().port,url='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.PV_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-gpu']});
 const errors=[];
 async function enter(actor,key){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.on('pageerror',err=>errors.push(err.message));await page.goto(url);
  await page.selectOption('#actor',actor);await page.fill('#key',key);await page.click('#connect');
  await page.click('#inspect');await page.locator('summary').click();
  await page.getByText('Open terrain editor').click();await page.waitForFunction(()=>document.querySelector('#coords').textContent.includes('Carried soil'));return page;
 }
 const a=await enter('alice','a'),b=await enter('bob','b');
 await a.locator('#map').tap({position:{x:160,y:100}});
 for(const [id,n] of Object.entries({x1:31,y1:31,x2:32,y2:32}))await a.fill('#'+id,String(n));
 await a.click('#preview');await a.waitForFunction(()=>document.querySelector('#result').textContent.includes('9 affected tiles'));
 assert.equal(Object.keys(app.store.read().terrain).length,0);
 mkdirSync('evidence/terrain',{recursive:true});await a.screenshot({path:'evidence/terrain/preview.png',fullPage:true});
 await a.click('#clear');assert.equal(await a.locator('#commit').isDisabled(),true);
 await a.click('#preview');await a.click('#commit');
 await b.waitForFunction(()=>document.querySelector('#orders').textContent.includes('4/4 · complete'));
 assert.equal(app.store.read().terrain['32,32'],-100);assert.equal(app.store.read().inventories.alice.soil,67200);
 await a.selectOption('#mode','grade');
 await a.fill('#rx','31');await a.fill('#ry','31');
 await a.click('#preview');await a.waitForFunction(()=>document.querySelector('#result').textContent.includes('fill 3.20 m³'));
 await a.screenshot({path:'evidence/terrain/grade.png',fullPage:true});
 await a.click('#commit');await b.waitForFunction(()=>document.querySelector('#orders').textContent.includes('grade · 2/2 · complete'));
 assert.equal(app.store.read().terrain['32,32'],0);assert.equal(app.store.read().terrain['31,32'],-100);
 assert.equal(app.store.read().inventories.alice.soil,57600);
 console.log('PASS: grade preview, confirmation, synchronized completion and exact 3.20 cubic metre fill.');
 assert.deepEqual(errors,[]);assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS: two authenticated browsers; touch and numeric selection, nine-tile preview, cancel without mutation, confirmed four increments visible to second client, exact soil balance, mobile layout.');
}finally{await browser?.close();await app.close();rmSync(dir,{recursive:true,force:true});}
