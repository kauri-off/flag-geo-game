import assert from 'node:assert/strict';
import countries from '../src/data/countries.json' with { type: 'json' };
import { launchBrowser, serve } from './browser.mjs';

const server = await serve();
const { url } = server;
const errors = [];
let browser;

async function open(options) {
  const page = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce', ...options });
  page.setDefaultTimeout(4500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('request', r => {
    if (r.url().startsWith('http') && !r.url().startsWith(url + '/')) errors.push(r.url());
  });
  await page.goto(url);
  await page.locator('.world').waitFor();
  return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function checkOfflineHistory() {
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.evaluate(countries => {
    const rounds = countries.map(({ id, alpha2 }, i) => ({
      id, flagAlpha2: alpha2.toLowerCase(), targetId: id, guessId: id, correct: true,
      kind: i % 2 ? 'practice' : 'challenge', timeMs: 1250, date: 1700000000000 - i * 1000,
    }));
    localStorage.setItem('flag-geo-history', JSON.stringify({ state: { rounds } }));
  }, countries);
  await page.reload();
  await page.locator('.world').waitFor();
  await page.context().setOffline(true);
  await button(page, 'History').click();
  for (let i = 50; i < countries.length; i += 50) await button(page, 'Show more').click();
  const flags = page.locator('tbody .fi');
  assert.equal(await flags.count(), countries.length);
  const decoded = await flags.evaluateAll(async nodes => {
    const codes = [];
    for (const node of nodes) {
      const url = getComputedStyle(node).backgroundImage.slice(5, -2);
      if (!url.startsWith('data:image/svg+xml,')) throw new Error('Missing artwork for ' + node.className);
      const image = new Image();
      image.src = url;
      await image.decode();
      codes.push(node.classList[1].slice(3).toUpperCase());
    }
    return codes;
  });
  assert.deepEqual(decoded, countries.map(c => c.alpha2));
  await button(page, 'Language').click();
  await page.getByText('Франция', { exact: true }).first().waitFor();
  for (const width of [1280, 701, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await flags.last().scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => {
      const scroll = document.querySelector('.scroll');
      return document.documentElement.scrollWidth <= innerWidth && scroll.scrollWidth <= scroll.clientWidth;
    }), 'History fits at ' + width);
  }
  await button(page.locator('.choices'), 'Тренировка').click();
  assert.equal(await flags.count(), 50);
  await button(page, 'Показать ещё').click();
  assert.equal(await flags.count(), 100);
  await page.close();
}

async function checkPinch(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const box = await page.locator('.world').boundingBox();
    const scale = () => page.locator('.world > g').first().evaluate(g => g.getCTM().a);
    const start = await scale();
    const points = distance => [-1, 1].map((side, id) => ({
      x: box.x + box.width / 2 + side * distance, y: box.y + box.height / 2, id,
    }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(30) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(80) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert(await scale() > start * 2);
    assert.equal(await page.locator('.status').count(), 0);
    await button(page, 'Reset view').tap();
    assert.equal(await scale(), start);
  } finally {
    await cdp.detach();
  }
}

async function checkExpandedFlag(page, minWidth) {
  const flag = page.locator('.expanded .map-flag .fi');
  await flag.waitFor();
  const box = await flag.boundingBox();
  const controls = await page.locator('.expanded .corner').boundingBox();
  assert(box.x >= 0 && box.x <= 32 && box.y >= 0 && box.y <= 32);
  assert(box.width >= minWidth && Math.abs(box.height - box.width * 0.75) < 1);
  assert(box.x + box.width < controls.x);
  assert.equal(await flag.getAttribute('class'), await page.locator('.stamp .fi').getAttribute('class'));
}

async function checkPacificLabels(page) {
  const map = await page.locator('.world').boundingBox();
  await page.mouse.move(map.x + map.width * 0.75, map.y + map.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(map.x + map.width * 0.27, map.y + map.height * 0.55 - map.width * 0.04, { steps: 6 });
  await page.mouse.up();
  for (let i = 0; i < 3; i++) await button(page, 'Zoom in').click();
  const names = await page.locator('.names text').allTextContents();
  for (const name of ['Fiji', 'Nauru', 'Samoa', 'American Samoa', 'Cook Islands']) {
    assert.equal(names.filter(n => n === name).length, 1, name);
  }
  const overlaps = await page.locator('.atlas').evaluate(map => {
    const boxes = Array.from(map.querySelectorAll('.names text, .corner, .region, .zoom, .gestures'), el => el.getBoundingClientRect());
    return boxes.some((a, i) => boxes.slice(i + 1).some(b =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
  });
  assert.equal(overlaps, false);
  await button(page, 'Reset view').click();
}

async function checkMediterraneanHover(page) {
  const map = await page.locator('.world').boundingBox();
  const x = map.x + map.width / 2;
  const y = map.y + map.height / 2;
  await page.mouse.move(x + 50, y - 105);
  await page.mouse.wheel(0, -620);
  await page.waitForFunction(() => document.querySelector('.world > g').getCTM().a > 4);
  await page.mouse.move(10, 10);
  await page.locator('.names [data-country="380"]').waitFor();
  const tracker = await page.locator('.names').evaluateHandle(layer => {
    const original = new Set(layer.children);
    const moved = new Set();
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) if (original.has(node)) moved.add(node.textContent);
      }
    });
    observer.observe(layer, { childList: true });
    return () => {
      observer.disconnect();
      return [...moved];
    };
  });
  for (let i = -240; i <= 240; i += 12) await page.mouse.move(x + i, y + Math.sin(i / 50) * 45);
  assert.deepEqual(await tracker.evaluate(stop => stop()), []);
  await tracker.dispose();
  await button(page, 'Reset view').click();
}

const select = async (page, id, touch = false) => {
  const point = await page.locator('[data-id="' + id + '"]').first().evaluate(path => {
    const rect = path.getBoundingClientRect();
    for (let y = rect.top + 4; y < rect.bottom; y += 3) {
      for (let x = rect.left + 4; x < rect.right; x += 3) {
        if ([-3, 0, 3].every(dx => [-3, 0, 3].every(dy => document.elementFromPoint(x + dx, y + dy) === path))) return { x, y };
      }
    }
  });
  assert(point, 'Country is visible on the map: ' + id);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
};

try {
  browser = await launchBrowser();
  const page = await open({ viewport: { width: 1280, height: 720 } });
  await page.evaluate(() => {
    const difficulty = { size: 'large', continents: ['Oceania'] };
    const lastChallenge = { difficulty, rounds: 2, attempts: 2, timeLimitSec: 0 };
    const state = { language: 'en', difficulty, lastChallenge, confirmMode: 'spacebar', soundOn: false, showPickedFlag: true };
    localStorage.setItem('flag-geo-settings', JSON.stringify({ version: 0, state }));
    const rounds = [{ id: 'legacy', flagAlpha2: 'FR', targetId: '250', guessId: '250', correct: true, timeMs: 1200, date: 1 }];
    localStorage.setItem('flag-geo-history', JSON.stringify({ version: 0, state: { rounds } }));
  });
  await page.evaluate(() => document.fonts.ready);
  await page.reload();
  await page.locator('.stamp .fi-au').waitFor();
  await page.keyboard.down('f');
  await page.keyboard.down('f');
  await page.keyboard.up('f');
  await checkExpandedFlag(page, 200);
  await page.locator('.region').click();
  await page.keyboard.press('f');
  await page.keyboard.press('Escape');
  await checkExpandedFlag(page, 200);
  await page.keyboard.press('f');
  await button(page, 'Expand map').waitFor();
  await page.keyboard.press('Control+f');
  await button(page, 'Expand map').waitFor();
  await page.locator('body').dispatchEvent('keydown', { code: 'KeyF', key: 'а', bubbles: true });
  await checkExpandedFlag(page, 200);
  await page.keyboard.press('Escape');
  await button(page, 'Expand map').click();
  await checkExpandedFlag(page, 200);
  await page.keyboard.press('Escape');
  await page.locator('.region').click();
  await button(page.getByRole('dialog'), 'Oceania').click();
  await button(page, 'Antarctic').click();
  await button(page, 'UN members only').click();
  assert(await button(page, 'Done').isDisabled());
  await page.keyboard.press('Escape');
  await page.locator('.stamp .fi-au').waitFor();
  await button(page, 'Country names').click();
  assert(await page.locator('.names text').count() > 5);
  await checkMediterraneanHover(page);
  await checkPacificLabels(page);
  const map = await page.locator('.world').boundingBox();
  await page.mouse.move(map.x + 200, map.y + 250);
  await page.mouse.down();
  await page.mouse.move(map.x + 350, map.y + 270, { steps: 6 });
  await page.mouse.up();
  assert.equal(await page.locator('.selected').count(), 0);
  await button(page, 'Reset view').click();
  await select(page, '36');
  await button(page, 'Confirm').waitFor();
  await page.keyboard.press('Space');
  await page.locator('.status.good').waitFor();
  await page.locator('.stamp').click();
  const camera = page.locator('.world > g').first();
  const focused = await camera.getAttribute('transform');
  await button(page, 'Reset view').click();
  assert.notEqual(await camera.getAttribute('transform'), focused);
  await button(page, 'Expand map').click();
  await page.locator('.map-flag').click();
  await button(page, 'Collapse map').click();
  assert.equal(await camera.getAttribute('transform'), focused);
  await button(page, 'Reset view').click();
  await page.keyboard.press('Space');
  await page.getByText('Round 2', { exact: true }).waitFor();
  await select(page, '76');
  await button(page, 'Confirm').click();
  await page.locator('.answer .fi-br').waitFor();
  await button(page, 'Challenge').click();
  await button(page, 'Start challenge').click();
  await select(page, '76');
  await button(page, 'Confirm').click();
  await page.getByText('Try again').waitFor();
  await select(page, '36');
  await button(page, 'Confirm').click();
  await button(page, 'Next flag').click();
  await button(page, 'Practice').click();
  await page.locator('.answer .fi-br').waitFor();
  await button(page, 'Challenge').click();
  await button(page, 'Skip').click();
  await button(page, 'Results').click();
  await page.getByText('Challenge complete').waitFor();
  assert.match(await page.locator('.results strong').innerText(), /^1000\s*\/ 2000/);
  await button(page, 'History').click();
  assert.equal(await page.locator('tbody tr').count(), 5);
  await page.locator('.choices').getByText('Practice').click();
  assert.equal(await page.locator('tbody tr').count(), 3);
  await button(page, 'Language').click();
  await page.evaluate(() => document.fonts.ready);
  await page.reload();
  await button(page, 'История').click();
  assert.equal(await page.locator('tbody tr').count(), 5);
  await page.getByText('Франция').first().waitFor();
  await page.close();

  const mobile = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.locator('.region').tap();
  await button(mobile, 'Oceania').tap();
  await button(mobile, 'Large').tap();
  await button(mobile, 'Done').tap();
  await mobile.locator('.stamp .fi-au').waitFor();
  await mobile.locator('.region').tap();
  await mobile.locator('dialog').getByText('Whole world').tap();
  await button(mobile, 'Done').tap();
  await button(mobile, 'Expand map').tap();
  await mobile.locator('.expanded .world').waitFor();
  await checkExpandedFlag(mobile, 140);
  await checkPinch(mobile);
  const flag = mobile.locator('.map-flag');
  assert(await flag.isDisabled());
  await select(mobile, '36', true);
  await mobile.locator('.status').waitFor();
  const mobileCamera = mobile.locator('.expanded .world > g').first();
  const overview = await mobileCamera.getAttribute('transform');
  await flag.tap();
  assert.notEqual(await mobileCamera.getAttribute('transform'), overview);
  await mobile.locator('.mini .primary').tap();
  await checkExpandedFlag(mobile, 140);
  assert(await flag.isDisabled());
  await button(mobile, 'Collapse map').tap();
  await button(mobile, 'Skip').tap();
  await button(mobile, 'Next flag').tap();
  await button(mobile, 'Settings').tap();
  await mobile.locator('input[type=range]').first().fill('1');
  await mobile.waitForTimeout(1100);
  assert.equal(await mobile.locator('.status').count(), 0);
  await button(mobile, 'Done').tap();
  await mobile.getByText(/Time’s up/).waitFor();
  await button(mobile, 'Settings').tap();
  await mobile.locator('input[type=range]').first().fill('0');
  await button(mobile, 'Done').tap();
  await mobile.context().setOffline(true);
  await button(mobile, 'Language').tap();
  await button(mobile, 'Язык').tap();
  for (let i = 0; i < 10; i++) {
    await button(mobile, 'Next flag').tap();
    assert.match(await mobile.locator('.stamp .fi').evaluate(el => getComputedStyle(el).backgroundImage), /^url\("data:image/);
    await button(mobile, 'Skip').tap();
  }
  await mobile.close();
  await checkOfflineHistory();
  assert.deepEqual(errors, []);
  console.log(`Passed desktop, challenge, storage, mobile, timer and all ${countries.length} offline flags`);
} finally {
  await browser?.close();
  await server.close();
}
