import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl=process.env.SMOKE_BASE_URL??'http://127.0.0.1:4173/';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pageErrors=[];
try{
 const page=await browser.newPage({viewport:{width:1365,height:900}});
 page.on('pageerror',error=>pageErrors.push(error.message));
 const response=await page.goto(baseUrl,{waitUntil:'load'});
 assert.equal(response?.status(),200);
 await page.locator('#app > canvas:not(#world-health-overlay)').waitFor({state:'visible'});
 await page.locator('#minimap').waitFor({state:'visible'});
 await page.locator('#world-health-overlay').waitFor({state:'visible'});
 const healthOverlay=await page.locator('#world-health-overlay').evaluate(el=>({
  width:el.width,height:el.height,pointerEvents:getComputedStyle(el).pointerEvents
 }));
 assert.ok(healthOverlay.width>0&&healthOverlay.height>0,'world health overlay must have a drawing surface');
 assert.equal(healthOverlay.pointerEvents,'none','health overlay must not intercept game input');
 await page.locator('[data-ability="q"]').waitFor({state:'visible'});
 await page.locator('[data-item="blade"]').waitFor({state:'visible'});
 const state=await page.evaluate(()=>({
  title:document.title,
  webgl2:Boolean(document.querySelector('#app > canvas:not(#world-health-overlay)')?.getContext('webgl2')),
  hero:document.querySelector('.hero-identity strong')?.textContent,
  minimap:document.querySelector('#minimap')?.getAttribute('width'),
  score:document.querySelector('#score')?.textContent
 }));
 assert.match(state.title,/ЧЕРНОЛЕС/);
 assert.equal(state.webgl2,true,'WebGL2 must be available');
 assert.equal(state.hero,'СЛЕДОПЫТ МЕЖИ');
 assert.ok(state.minimap);
 await page.waitForFunction(()=>document.querySelector('#waveCount')?.textContent?.includes('СЛЕДУЮЩАЯ ВОЛНА'),null,{timeout:1500});
 await page.keyboard.press('q');
 const startingPosition = await page.locator('#app').evaluate(el => ({
  x: Number(el.dataset.heroX), z: Number(el.dataset.heroZ)
 }));
 await page.mouse.click(950,243,{button:'right'});
 try {
  await page.waitForFunction(({x,z}) => {
   const app = document.querySelector('#app');
   return Math.hypot(Number(app?.dataset.heroX)-x, Number(app?.dataset.heroZ)-z) > 0.35;
  }, startingPosition, {timeout:5000});
 } catch (error) {
  const diagnostics=await page.locator('#app').evaluate(el=>({
   heroX:el.dataset.heroX,heroZ:el.dataset.heroZ,moveCommand:el.dataset.moveCommand,
   moveRouteLength:el.dataset.moveRouteLength,moveTarget:el.dataset.moveTarget,
   rightClickCount:el.dataset.rightClickCount,rightClickGroundHit:el.dataset.rightClickGroundHit,
   status:document.querySelector('#statusText')?.textContent
  }));
  throw new Error('Hero did not leave the base: '+JSON.stringify(diagnostics)+'; '+String(error));
 }
 const assetState = await page.evaluate(() => ({
  forest: document.documentElement.dataset.forestAssets,
  radiantRig: document.documentElement.dataset.radiantRig,
  direRig: document.documentElement.dataset.direRig
 }));
 assert.equal(assetState.forest,'loaded','CC0 KayKit forest GLB must load');
 assert.equal(assetState.radiantRig,'loaded','player rig and animations must load');
 assert.equal(assetState.direRig,'loaded','enemy rig and animations must load');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'false');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.pointerLockElement===null);
 await page.locator('[data-item="blade"]').click(); await page.setViewportSize({width:1024,height:768});
 await page.waitForFunction(()=>{const c=document.querySelector('#app > canvas:not(#world-health-overlay)');return c?.width===1024&&c?.height===768;});
 assert.deepEqual(pageErrors,[],'no uncaught page errors');
 console.log('Classic MOBA smoke passed: WebGL2, minimap, waves, abilities, shop, camera, right-click, resize.');
}finally{await browser.close();}
