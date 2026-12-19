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
 await page.locator('#shopModal').waitFor({state:'visible'});
 const state=await page.evaluate(()=>({
  title:document.title,
  webgl2:Boolean(document.querySelector('#app > canvas:not(#world-health-overlay)')?.getContext('webgl2')),
  hero:document.querySelector('.hero-identity strong')?.textContent,
  minimap:document.querySelector('#minimap')?.getAttribute('width'),
  fps:document.querySelector('#fpsCounter')?.textContent,
  score:document.querySelector('#score')?.textContent
 }));
 assert.match(state.title,/ЧЕРНОЛЕС/);
 assert.equal(state.webgl2,true,'WebGL2 must be available');
 assert.equal(state.hero,'СЛЕДОПЫТ МЕЖИ');
 assert.ok(state.minimap);
 await page.locator('#fpsCounter').waitFor({state:'visible'});
 await page.waitForFunction(()=>/\d+ FPS/.test(document.querySelector('#fpsCounter')?.textContent??''),null,{timeout:2500});
 await page.waitForFunction(()=>document.querySelector('#waveCount')?.textContent?.includes('ПОДГОТОВКА'),null,{timeout:1500});
 const goldBeforePurchase=Number(await page.locator('#app').getAttribute('data-gold'));
 assert.ok(goldBeforePurchase>=600,'starting gold must be at least the documented amount');
 await page.locator('[data-item="blade"]').click();
 await page.waitForFunction(value=>Number(document.querySelector('#app')?.dataset.gold)<value-250,goldBeforePurchase,{timeout:1500});
 assert.equal(await page.locator('#app').getAttribute('data-inventory-count'),'1');
 await page.locator('#shopClose').click();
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
 const miniRect=await page.locator('#minimap').boundingBox();
 assert.ok(miniRect);
 await page.mouse.click(miniRect.x+miniRect.width*.53,miniRect.y+miniRect.height*.52,{button:'left'});
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'false','left-click on minimap should release hero follow');
 assert.ok(Number(await page.locator('#app').getAttribute('data-minimap-focus-count'))>0,'left-click on minimap should move the camera focus');
 await page.mouse.click(miniRect.x+miniRect.width*.2,miniRect.y+miniRect.height*.8,{button:'right'});
 assert.ok(Number(await page.locator('#app').getAttribute('data-minimap-move-count'))>0,'right-click on minimap should issue a movement order');
 await page.waitForFunction(()=>Number(document.querySelector('#app')?.dataset.shopDistance)>22,null,{timeout:12000});
 const zoomBefore=Number(await page.locator('#app').getAttribute('data-camera-zoom'));
 await page.mouse.move(700,430);await page.mouse.wheel(0,-120);
 await page.waitForFunction(value=>Number(document.querySelector('#app')?.dataset.cameraZoom)<value,zoomBefore,{timeout:1500});
 await page.mouse.move(700,430);await page.mouse.down({button:'middle'});await page.mouse.move(735,450,{steps:4});await page.mouse.up({button:'middle'});
 assert.ok(Number(await page.locator('#app').getAttribute('data-camera-drag-count'))>0,'middle mouse drag should pan the camera');
 const assetState = await page.evaluate(() => ({
  forest: document.documentElement.dataset.forestAssets,
  radiantRig: document.documentElement.dataset.radiantRig,
  direRig: document.documentElement.dataset.direRig
 }));
 assert.equal(assetState.forest,'loaded','CC0 KayKit forest GLB must load');
 assert.equal(assetState.radiantRig,'loaded','player rig and animations must load');
 assert.equal(assetState.direRig,'loaded','enemy rig and animations must load');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'false');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.pointerLockElement===null);
 await page.keyboard.press('F1');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'true','F1 should restore hero follow');
 await page.locator('#shopToggle').click();
 assert.equal(await page.locator('[data-item="boots"]').isDisabled(),true,'shop purchases should be unavailable away from base');
 await page.locator('#shopClose').click();
 await page.setViewportSize({width:1024,height:768});
 await page.waitForFunction(()=>{const c=document.querySelector('#app > canvas:not(#world-health-overlay)');return c?.width===1024&&c?.height===768;});
 assert.deepEqual(pageErrors,[],'no uncaught page errors');
 console.log('Classic MOBA smoke passed: WebGL2, minimap focus/move, camera zoom/drag/follow, FPS telemetry, waves, abilities, shop, right-click, resize.');
}finally{await browser.close();}
