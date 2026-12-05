import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.TEST_URL ?? 'http://127.0.0.1:8790';
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 620 } });
  const errors = [];
  let warningLoaded = false;
  page.on('response', response => {
    if (response.url().endsWith('/timer-warning.mp3') && response.ok()) warningLoaded = true;
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  // Simulate a returning player who already earned gold in regular play.
  await page.evaluate(() => localStorage.setItem('moe-best-12', '3'));
  await page.goto(new URL('/play.html?game=12&mode=timed&webgl', base).href);
  await page.getByRole('button', { name: '進入挑戰' }).click();

  async function press(key) {
    await page.keyboard.down(key);
    try { await page.waitForTimeout(200); }
    finally { await page.keyboard.up(key); }
    // The game's menus poll the keyboard on simulation ticks.
    await page.waitForTimeout(350);
  }

  async function placeFirstBalloon() {
    await page.waitForFunction(() => !document.querySelector('#pause').disabled);
    const game = page.frames().find(frame => frame.url().includes('/Game12/complete/'));
    await game.waitForFunction(() => window.game?.scene?.t > 1);
    await game.locator('canvas').first().focus();
    await press('Enter');
    await game.waitForFunction(() => window.game?.scene?.cards?.length === 8);
    await press('Enter');
    await game.waitForFunction(() => window.game?.scene?.phase === 'play');
    await press('Space');
    await page.waitForFunction(() => document.querySelector('#run-current').textContent === '本次最高 1 顆');
    assert.equal(await page.locator('#run-progress').getAttribute('max'), '2');
    assert.match(await page.locator('#mission-target').innerText(), /距銀章還差 1 顆/);
  }

  await placeFirstBalloon();
  assert.equal(await page.locator('#mission-best').innerText(), '限時最佳 0 顆');
  await page.locator('#pause').click();
  await page.waitForFunction(() => document.querySelector('#game-frame').contentWindow.game.paused);
  const stopped = await page.locator('#run-clock').innerText();
  await page.locator('#help').click();
  await page.waitForTimeout(1500);
  await page.locator('#close-help').click();
  assert.equal(await page.locator('#run-clock').innerText(), stopped);
  assert.equal(await page.locator('#pause').innerText(), '繼續');
  await page.locator('#pause').click();
  await page.waitForFunction(old => document.querySelector('#run-clock').textContent !== old, stopped);
  // A tab can go into the background while a previously running game has its guide open.
  await page.locator('#help').click();
  await page.waitForFunction(() => document.querySelector('#game-frame').contentWindow.game.paused);
  const beforeHiding = await page.locator('#run-clock').innerText();
  await page.evaluate(() => {
    const documents = [document, document.querySelector('#game-frame').contentDocument];
    for (const doc of documents) {
      Object.defineProperty(doc, 'hidden', { configurable: true, value: true });
      doc.dispatchEvent(new Event('visibilitychange'));
    }
    for (const doc of documents) {
      delete doc.hidden;
      doc.dispatchEvent(new Event('visibilitychange'));
    }
  });
  await page.locator('#close-help').click();
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('#pause').innerText(), '繼續');
  assert.equal(await page.locator('#run-clock').innerText(), beforeHiding);
  await page.locator('#pause').click();
  await page.locator('#run-clock.low-time').waitFor({ timeout: 95000 });
  assert.match(await page.locator('#run-announcement').innerText(), /剩餘 \d+ 秒/);
  await page.locator('#result-dialog[open]').waitFor();
  assert.ok(warningLoaded, 'the final seconds should load the warning chime');
  assert.match(await page.locator('#result-title').innerText(), /時間到/);
  assert.match(await page.locator('#result-record').innerText(), /刷新紀錄.*1 顆/);
  assert.equal(await page.evaluate(() => localStorage.getItem('moe-best-timed-12')), '1');

  await page.locator('#retry-run').click();
  assert.equal(await page.locator('#brief').isVisible(), false);
  assert.equal(await page.locator('#run-current').innerText(), '本次最高 0 顆');
  assert.equal(await page.locator('#mission-best').innerText(), '限時最佳 1 顆');
  assert.match(await page.locator('#run-clock').innerText(), /等待開局/);
  await placeFirstBalloon();
  await press('Escape');
  await page.locator('#result-dialog[open]').waitFor();
  assert.match(await page.locator('#result-title').innerText(), /對局結束/);
  assert.match(await page.locator('#result-record').innerText(), /追平紀錄.*1 顆/);
  assert.equal(await page.evaluate(() => localStorage.getItem('moe-best-12')), '3');
  assert.deepEqual(errors, []);
  console.log('TIMED_OK: live score, medal target, guide and visibility pauses, final seconds, timeout, direct retry and tied record');
} finally { await browser.close(); }
