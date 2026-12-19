import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pageErrors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const response = await page.goto(baseUrl, { waitUntil: 'load' });
  assert.equal(response?.status(), 200, 'game page should return HTTP 200');
  await page.locator('canvas').waitFor({ state: 'visible' });
  const cameraButton = page.locator('#cameraMode');
  await cameraButton.waitFor({ state: 'visible' });
  assert.match(await page.title(), /ЧЕРНОЛЕС/);
  const canvasState = await page.locator('canvas').evaluate((canvas) => ({ width: canvas.width, height: canvas.height, webgl2: Boolean(canvas.getContext('webgl2')), rect: canvas.getBoundingClientRect().toJSON() }));
  assert.ok(canvasState.width > 0 && canvasState.height > 0, 'canvas drawing buffer should be non-empty');
  assert.ok(canvasState.webgl2, 'WebGL2 should be available');
  assert.ok(canvasState.rect.width >= 1200 && canvasState.rect.height >= 700, 'canvas should fill desktop viewport');
  assert.equal(await cameraButton.getAttribute('aria-pressed'), 'true', 'camera starts locked');
  await page.keyboard.press('c');
  assert.equal(await cameraButton.getAttribute('aria-pressed'), 'false', 'C unlocks camera');
  await page.keyboard.press('c');
  assert.equal(await cameraButton.getAttribute('aria-pressed'), 'true', 'C locks camera');
  await cameraButton.click();
  assert.equal(await cameraButton.getAttribute('aria-pressed'), 'false', 'HUD button toggles camera');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    const cursor = document.querySelector('.game-cursor');
    return document.pointerLockElement !== canvas || Boolean(cursor && !cursor.hidden);
  }, null, { timeout: 1500 });
  const pointerLock = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const cursor = document.querySelector('.game-cursor');
    return {
      supported: typeof canvas?.requestPointerLock === 'function',
      active: document.pointerLockElement === canvas,
      customCursorVisible: Boolean(cursor && !cursor.hidden)
    };
  });
  assert.ok(pointerLock.supported, 'Chromium should expose Pointer Lock for the game canvas');
  if (pointerLock.active) {
    assert.equal(pointerLock.customCursorVisible, true, 'virtual cursor should be visible while locked');
    await page.mouse.move(1100, 700);
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.pointerLockElement === null, null, { timeout: 1500 });
  assert.equal(await page.evaluate(() => document.pointerLockElement === null), true, 'Escape releases pointer lock');
  await page.keyboard.press('c');
  assert.equal(await cameraButton.getAttribute('aria-pressed'), 'true', 'C returns to hero after mouse release');
  await page.evaluate(() => {
    window.__contextMenuPrevented = false;
    document.querySelector('canvas')?.addEventListener('contextmenu', (event) => { window.__contextMenuPrevented = event.defaultPrevented; }, { once: true });
  });
  const box = await page.locator('canvas').boundingBox();
  assert.ok(box, 'canvas should have a bounding box');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  assert.equal(await page.evaluate(() => window.__contextMenuPrevented), true, 'right-click menu is suppressed');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForFunction(() => { const canvas = document.querySelector('canvas'); return canvas?.width === 1024 && canvas?.height === 768; });
  await page.waitForTimeout(500);
  assert.deepEqual(pageErrors, [], 'no uncaught browser errors');
  console.log('Browser smoke test passed: page, WebGL2, camera controls, pointer lock, right-click, resize, no page errors.');
} finally { await browser.close(); }
