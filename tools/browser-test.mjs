import {createRequire} from 'node:module';import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import assert from 'node:assert/strict';import {once} from 'node:events';import {startServer} from '../server/main.mjs';
const require=createRequire(import.meta.url);let playwright;try{playwright=require('playwright');}catch{playwright=require(require.resolve('playwright',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES].filter(Boolean)}));}
const dir=mkdtempSync(join(tmpdir(),'pv-browser-'));mkdirSync('evidence',{recursive:true});
const options={dbPath:join(dir,'world.sqlite'),port:0,environment:'test',keys:{alice:'test-alice',bob:'test-bob',visitor:'test-visitor'},quiet:true};
let app=startServer(options);await once(app.server,'listening');const port=app.server.address().port,url=`http://127.0.0.1:${port}`;
let browser;try{browser=await playwright.chromium.launch({headless:true,executablePath:process.env.PV_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-gpu']});}catch(e){await app.close();rmSync(dir,{recursive:true,force:true});writeFileSync('evidence/browser-blocker.json',JSON.stringify({status:'BLOCKED',error:e.message},null,2));throw e;}let checks=[],errors=[];
try{
 const ca=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),cb=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 const a=await ca.newPage(),b=await cb.newPage();for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
 async function login(page,actor){await page.goto(url);await page.selectOption('#actor',actor);await page.fill('#key',`test-${actor}`);await page.click('#connect');await page.waitForFunction(()=>document.querySelector('#connection').textContent.includes('synced'));}
 await login(a,'alice');await login(b,'bob');checks.push('Two independent mobile browser contexts authenticated against the same server');
 await a.click('#inspect');await b.click('#inspect');await a.click('#rotate');await b.waitForFunction(()=>document.querySelector('#objectState').textContent.includes('east'));checks.push('UI rotation by A appears in B');
 async function api(page,command){return page.evaluate(async c=>{const r=await fetch('/api/v1/command',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${sessionStorage.getItem('pv.dev.token')}`},body:JSON.stringify({protocol:1,...c})});return r.json();},command);}
 const race=await Promise.all([api(a,{requestId:'race-a',type:'take',object:'crate',item:'wood',quantity:1}),api(b,{requestId:'race-b',type:'take',object:'crate',item:'wood',quantity:1})]);assert.equal(race.filter(r=>r.ok).length,1);assert.equal(race.filter(r=>r.code==='INSUFFICIENT_STOCK').length,1);checks.push('Concurrent HTTP stock race: one success, one rejection, no double spend');
 const duplicate=await api(a,{requestId:'race-a',type:'take',object:'crate',item:'wood',quantity:1});assert.equal(duplicate.replayed,true);checks.push('HTTP replay returns stored receipt');
 await a.click('#turn');await a.click('#zoomIn');await a.click('#zoomOut');assert.equal(app.store.read().objects.crate.orientation,1);checks.push('Camera controls leave authoritative state unchanged');
 await ca.setOffline(true);await a.waitForFunction(()=>document.querySelector('#connection').textContent.includes('Disconnected'));await b.click('#rotate');await ca.setOffline(false);await a.waitForFunction(()=>document.querySelector('#objectState').textContent.includes('south'));checks.push('Offline client reconnects to current shared state');
 await app.close();app=startServer({...options,port});await once(app.server,'listening');await a.waitForFunction(()=>document.querySelector('#connection').textContent.includes('synced'));assert.equal(app.store.read().objects.crate.orientation,2);const replay=await api(a,{requestId:'race-a',type:'take',object:'crate',item:'wood',quantity:1});assert.equal(replay.replayed,true);checks.push('Server restart retains world, sessions and deduplication receipts');
 await a.locator('summary').click();await a.click('#dig');await a.waitForFunction(()=>document.querySelector('#message').textContent.includes('earthwork confirmed'));assert.equal(app.store.read().terrain['32,32'],-100);checks.push('UI terrain edit reaches server across four chunks');
 // A lost response after commit must survive a reload and retry only once.
 const orientationBefore=app.store.read().objects.crate.orientation;
 await a.route('**/api/v1/command',async route=>{await route.fetch();await ca.setOffline(true);await route.abort();},{times:1});
 await a.click('#rotate');await a.waitForFunction(()=>sessionStorage.getItem('pv.dev.outbox')!==null);
 await a.waitForFunction(()=>document.querySelector('#connection').textContent.includes('Disconnected'));
 await a.goto('about:blank');await ca.setOffline(false);await a.goto(url);
 await a.waitForFunction(()=>document.querySelector('#connection').textContent.includes('synced')&&sessionStorage.getItem('pv.dev.outbox')===null);
 assert.equal(app.store.read().objects.crate.orientation,(orientationBefore+1)%4);checks.push('Committed action with lost reply survives page reload and retries exactly once');
 // Reload resets the camera. Choose the center quadrant of a nearby flat tile.
 await a.click('#inspect');const positionBefore={x:app.store.read().objects.crate.x,y:app.store.read().objects.crate.y};
 async function previewPlacement(){await a.click('#place');await a.click('#inspect');await a.touchscreen.tap(243,405);await a.click('#inspect');}
 await previewPlacement();await a.click('#cancel');assert.deepEqual({x:app.store.read().objects.crate.x,y:app.store.read().objects.crate.y},positionBefore);
 await previewPlacement();await a.click('#confirm');await a.waitForFunction(()=>document.querySelector('#message').textContent.includes('place confirmed'));
 assert.equal(app.store.read().objects.crate.x,127);assert.equal(app.store.read().objects.crate.y,123);checks.push('Placement preview/cancel is local; explicit confirmation persists a quadrant placement');
 await a.screenshot({path:'evidence/mobile-portrait.png'});await b.screenshot({path:'evidence/mobile-landscape.png'});await a.click('#inspect');await a.screenshot({path:'evidence/mobile-world.png'});
 await a.touchscreen.tap(243,429);await a.waitForFunction(()=>document.querySelector('#message').textContent.includes('move confirmed'));
 const deadline=Date.now()+8000;while(app.store.read().characters.alice.x<128.85&&Date.now()<deadline)await a.waitForTimeout(100);
 assert.ok(app.store.read().characters.alice.x>=128.85,JSON.stringify({actor:app.store.read().characters.alice,message:await a.locator('#message').textContent()}));checks.push('Touch-to-walk produces continuous server-validated movement');
 const cv=await browser.newContext({viewport:{width:390,height:844}}),v=await cv.newPage();await login(v,'visitor');await v.click('#inspect');await v.click('#rotate');await v.waitForFunction(()=>document.querySelector('#message').textContent.includes('FORBIDDEN'));checks.push('Visitor interaction is rejected visibly by the server');await cv.close();
 // Actual touch drag must pan, never dispatch movement on release.
 const before={...app.store.read().characters.alice};const touch=await ca.newCDPSession(a);
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:210,y:600}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:270,y:650}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await a.waitForTimeout(350);assert.equal(app.store.read().characters.alice.x,before.x);assert.equal(app.store.read().characters.alice.y,before.y);checks.push('Pan release does not issue movement');
 for(const p of [a,b])assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);checks.push('Portrait and landscape have no horizontal overflow');assert.deepEqual(errors,[]);checks.push('No uncaught browser errors');
 const report={build:'0.3.0',date:new Date().toISOString(),status:'PASS',checks,browser:browser.version(),limitations:['Emulated Chromium viewport; not physical Android','No latency/load soak test','CDP touch events are not physical touch validation']};writeFileSync('evidence/browser-results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(e){writeFileSync('evidence/browser-failure.json',JSON.stringify({error:e.stack,checks,errors},null,2));throw e;}finally{await browser.close();await app.close();rmSync(dir,{recursive:true,force:true});}
