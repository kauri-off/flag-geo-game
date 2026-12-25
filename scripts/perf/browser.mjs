import assert from 'node:assert/strict';
import { launchBrowser, serve } from '../browser.mjs';
import countries from '../../src/data/countries.json' with { type: 'json' };

function storageState(origin) {
  const settings = { soundOn: false, language: 'en', difficulty: { size: 'large', continents: ['Oceania'] } };
  const rounds = Array.from({ length: 1000 }, (_, i) => {
    const { id: targetId, alpha2: flagAlpha2 } = countries[i % countries.length];
    const correct = i % 4 !== 0;
    return {
      id: String(i), mode: 'flag-to-map', kind: i % 3 ? 'practice' : 'challenge', targetId, flagAlpha2, correct,
      guessId: correct ? targetId : countries[(i + 1) % countries.length].id, timeMs: 1000 + i, date: 1700000000000 - i * 1000,
    };
  });
  const localStorage = [
    { name: 'flag-geo-settings', value: JSON.stringify({ state: settings }) },
    { name: 'flag-geo-history', value: JSON.stringify({ state: { rounds } }) },
  ];
  return { cookies: [], origins: [{ origin, localStorage }] };
}

function observeStartup() {
  const observer = new MutationObserver(() => {
    if (!document.querySelector('.world [data-id="36"]')) return;
    observer.disconnect();
    const image = new Image();
    image.src = getComputedStyle(document.querySelector('.stamp .fi-au')).backgroundImage.slice(5, -2);
    Promise.all([image.decode(), document.fonts.ready]).then(() => requestAnimationFrame(() =>
      requestAnimationFrame(() => { window.gameReady = performance.now(); })));
  });
  observer.observe(document, { subtree: true, childList: true });
}

async function gesture({ x, y, steps, zoom, touch }) {
  const svg = document.querySelector('.world');
  const camera = svg.querySelector('g');
  const next = () => new Promise(resolve => requestAnimationFrame(resolve));
  const frames = [];
  let changes = 0, writes = 0;
  const observer = new MutationObserver(() => { changes++; });
  observer.observe(camera, { attributeFilter: ['transform'] });
  const names = new MutationObserver(records => { writes += records.length; });
  names.observe(svg.querySelector('.names'), { attributes: true, subtree: true });
  let before = await next();
  for (let i = 1; i <= steps; i++) {
    svg.dispatchEvent(zoom ? new WheelEvent('wheel', {
      clientX: x, clientY: y, deltaY: -64, bubbles: true, cancelable: true,
    }) : new PointerEvent('pointermove', {
      pointerId: window.dragPointer, pointerType: touch ? 'touch' : 'mouse', buttons: 1, bubbles: true,
      clientX: x - (touch ? 6 : 10) * i, clientY: y + Math.sin(i / 9) * (touch ? 18 : 55),
    }));
    const time = await next();
    frames.push(time - before);
    before = time;
  }
  await next();
  observer.disconnect();
  names.disconnect();
  if (changes < steps * 0.9) throw new Error('Dropped camera updates');
  const p95 = frames.sort((a, b) => a - b)[Math.ceil(steps * 0.95) - 1];
  return {
    p95, writes: writes / steps, scale: camera.getCTM().a,
    labels: svg.querySelectorAll('.names text').length, paths: svg.querySelectorAll('.land [data-id]').length,
  };
}

async function expandHistory() {
  const start = performance.now();
  for (let i = 2; i <= 20; i++) {
    document.querySelector('.history .secondary').click();
    await Promise.resolve();
    const table = document.querySelector('table');
    if (table.rows.length !== i * 50 + 1 || !table.offsetHeight) throw new Error('Missing history rows');
  }
  return performance.now() - start;
}

async function sample(page, url, mobile) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', req => errors.push(req.url()));
  await page.addInitScript(observeStartup);
  const cdp = await page.context().newCDPSession(page);
  if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Performance.enable');
  async function taskTime() {
    const { metrics } = await cdp.send('Performance.getMetrics');
    return metrics.find(m => m.name === 'TaskDuration').value * 1000;
  }
  const start = await taskTime();
  await page.goto(url);
  await page.waitForFunction(() => window.gameReady);
  const startupTaskMs = await taskTime() - start;
  const { startupMs, transferred } = await page.evaluate(() => {
    const resources = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
    const transferred = resources.filter(r => r.name.startsWith(location.origin + '/'))
      .reduce((sum, r) => sum + r.encodedBodySize, 0);
    return { startupMs: window.gameReady, transferred };
  });
  assert(transferred > 0, 'Expected a cold navigation');
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize: heapBytes } = await cdp.send('Runtime.getHeapUsage');
  await page.context().setOffline(true);
  if (mobile) await page.getByRole('button', { name: 'Expand map' }).tap();
  const names = page.getByRole('button', { name: 'Country names' });
  if (mobile) await names.tap();
  else await names.click();
  await page.locator('.names text').first().waitFor();
  const box = await page.locator('.world').boundingBox();
  const x = box.x + box.width * (mobile ? 0.72 : 0.62);
  const y = box.y + box.height * (mobile ? 0.48 : 0.52);
  await page.evaluate(() => document.addEventListener('pointerdown', e => { window.dragPointer = e.pointerId; }, { once: true }));
  if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  const steps = mobile ? 36 : 48;
  const beforePan = await taskTime();
  const pan = await page.evaluate(gesture, { x, y, steps, zoom: false, touch: mobile });
  const panTaskMs = (await taskTime() - beforePan) / steps;
  assert(pan.labels > 5, 'The map must move with labels visible');
  if (mobile) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(errors, []);
    return { startupMs, startupTaskMs, panTaskMs, panP95Ms: pan.p95 };
  }
  await page.mouse.up();
  await page.getByRole('button', { name: 'Reset view' }).click();
  const beforeZoom = await taskTime();
  const zoom = await page.evaluate(gesture, {
    x: box.x + box.width * 0.55, y: box.y + box.height * 0.29, steps: 24, zoom: true,
  });
  const zoomTaskMs = (await taskTime() - beforeZoom) / 24;
  assert(zoom.scale > 40 && zoom.paths > 0, 'Zoom into Europe with visible land');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page.locator('tbody').waitFor();
  const historyMs = await page.evaluate(expandHistory);
  assert.deepEqual(errors, []);
  return {
    transferred, startupMs, startupTaskMs, heapBytes, panTaskMs, panP95Ms: pan.p95, panLabelWrites: pan.writes,
    zoomTaskMs, zoomP95Ms: zoom.p95, zoomPaths: zoom.paths, historyMs,
  };
}

function medians(samples) {
  return Object.fromEntries(Object.keys(samples[0]).map(key => {
    const sorted = samples.map(s => s[key]).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return [key, sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2];
  }));
}

export async function browserMetrics(dist, runs, compare, mobile = false) {
  assert(Number.isInteger(runs) && runs > 0, 'Expected a positive --runs count');
  const servers = [];
  let browser;
  try {
    servers.push(await serve(dist));
    if (compare) servers.push(await serve(compare));
    browser = await launchBrowser();
    const samples = servers.map(() => []);
    const device = mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1366, height: 800 } };
    for (let i = 0; i < runs; i++) {
      const order = [...servers.keys()];
      if (i % 2) order.reverse();
      for (const index of order) {
        const { url } = servers[index];
        const page = await browser.newPage({
          ...device, locale: 'en-US', reducedMotion: 'reduce', storageState: storageState(url),
        });
        samples[index].push(await sample(page, url, mobile));
        await page.close();
      }
    }
    return samples.map(medians);
  } finally {
    await browser?.close();
    await Promise.all(servers.map(server => server.close()));
  }
}
