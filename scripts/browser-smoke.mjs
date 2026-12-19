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
 await page.locator('#app > canvas').waitFor({state:'visible'});
 await page.locator('#minimap').waitFor({state:'visible'});
 await page.locator('[data-ability="q"]').waitFor({state:'visible'});
 await page.locator('[data-item="blade"]').waitFor({state:'visible'});
 const state=await page.evaluate(()=>({
  title:document.title,
  webgl2:Boolean(document.querySelector('#app > canvas')?.getContext('webgl2')),
  hero:document.querySelector('.hero-identity strong')?.textContent,
  minimap:document.querySelector('#minimap')?.getAttribute('width'),
  score:document.querySelector('#score')?.textContent
 }));
 assert.match(state.title,/ЧЕРНОЛЕС/);
 assert.equal(state.webgl2,true,'WebGL2 must be available');
 assert.equal(state.hero,'Следопыт Межи');
 assert.ok(state.minimap);
 await page.waitForFunction(()=>document.querySelector('#waveCount')?.textContent?.includes('СЛЕДУЮЩАЯ ВОЛНА'),null,{timeout:1500});
 await page.keyboard.press('q');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'false');
 await page.keyboard.press('c');
 assert.equal(await page.locator('#cameraMode').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');
 await page.locator('[data-item="blade"]').click();
 await page.locator('#app > canvas').click({button:'right',position:{x:650,y:440}});
 await page.setViewportSize({width:1024,height:768});
 await page.waitForFunction(()=>{const c=document.querySelector('#app > canvas');return c?.width===1024&&c?.height===768;});
 assert.deepEqual(pageErrors,[],'no uncaught page errors');
 console.log('Classic MOBA smoke passed: WebGL2, minimap, waves, abilities, shop, camera, right-click, resize.');
}finally{await browser.close();}
