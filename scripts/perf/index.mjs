import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { browserMetrics } from './browser.mjs';
import { mapMetrics } from './map.mjs';

const { values } = parseArgs({ options: {
  only: { type: 'string' },
  dist: { type: 'string', default: 'dist' },
  runs: { type: 'string', default: '5' },
  compare: { type: 'string' },
  report: { type: 'boolean' },
} });

function sizeMetrics(dir) {
  const paths = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(file => file.isFile()).map(file => join(file.parentPath, file.name));
  if (!paths.includes(join(dir, 'index.html'))) throw new Error('Run npm run build first');
  let bytes = 0, gzip = 0, codeGzip = 0;
  for (const path of paths) {
    const data = readFileSync(path);
    const compressed = gzipSync(data).length;
    bytes += data.length;
    gzip += compressed;
    if (/\.(html|css|js)$/.test(path)) codeGzip += compressed;
  }
  return { bytes, gzip, codeGzip };
}

const budgets = {
  size: { bytes: 1_120_000, gzip: 920_000, codeGzip: 130_000 },
  map: { hitUs: 0.5, layoutUs: 18 },
  browser: {
    transferred: 920_000, startupMs: 200, startupTaskMs: 95, heapBytes: 6_000_000,
    panTaskMs: 1.8, panP95Ms: 25, panLabelWrites: 8, zoomTaskMs: 3.5, zoomP95Ms: 25, zoomPaths: 80, historyMs: 90,
  },
  mobile: { startupMs: 600, startupTaskMs: 500, panTaskMs: 8, panP95Ms: 25 },
};
const compareSource = values.compare && existsSync(join(values.compare, 'src/map/world.ts'));
const compareDist = compareSource ? join(values.compare, 'dist') : values.compare;
const evaluators = {
  size: () => [sizeMetrics(values.dist), compareDist && sizeMetrics(compareDist)],
  map: async () => [await mapMetrics(), compareSource && await mapMetrics(values.compare)],
  browser: () => browserMetrics(values.dist, Number(values.runs), compareDist),
  mobile: () => browserMetrics(values.dist, Number(values.runs), compareDist, true),
};

for (const name of values.only ? [values.only] : Object.keys(budgets)) {
  if (!Object.hasOwn(budgets, name)) throw new Error('Expected --only size, map, browser or mobile');
  const [metrics, baseline] = await evaluators[name]();
  for (const [key, limit] of Object.entries(budgets[name])) {
    const value = metrics[key];
    const pass = value <= limit;
    const previous = baseline ? `  (baseline ${Number(baseline[key].toFixed(3))}, ${(100 * (value / baseline[key] - 1)).toFixed(1)}%)` : '';
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}.${key}  ${Number(value.toFixed(3))} / ${limit}${previous}`);
    if (!pass && !values.report) process.exitCode = 1;
  }
}
