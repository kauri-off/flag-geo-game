import assert from 'node:assert/strict';
import { createServer } from 'vite';

function timeEach(inputs, run) {
  const batch = () => {
    let count = 0;
    for (const input of inputs) count += run(input);
    return count;
  };
  const expected = batch();
  assert(expected > 0);
  const samples = [];
  for (let i = 0; i < 9; i++) {
    const start = performance.now();
    let elapsed, iterations = 0;
    do {
      assert.equal(batch(), expected);
      iterations++;
      elapsed = performance.now() - start;
    } while (elapsed < 30);
    samples.push(1000 * elapsed / (iterations * inputs.length));
  }
  return samples.sort((a, b) => a - b)[4];
}

export async function mapMetrics(root = process.cwd()) {
  const server = await createServer({
    root, server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom',
  });
  try {
    const { playable, width, height } = await server.ssrLoadModule('/src/map/world.ts');
    const { hitTest } = await server.ssrLoadModule('/src/map/camera.ts');
    const { captions, layoutLabels } = await server.ssrLoadModule('/src/map/labels.ts');
    let seed = 12345;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const points = Array.from({ length: 4096 }, (_, i) => {
      const shape = playable[i % playable.length];
      const scale = [0.37, 0.97, 2, 7.3, 18, 120][i % 6];
      const point = i % 3
        ? { x: (shape.x + (random() - 0.5) * 24 / scale + width) % width, y: shape.y + (random() - 0.5) * 24 / scale }
        : { x: random() * width, y: random() * height };
      return { point, id: i % 3 === 2 ? shape.id : undefined, scale, snap: [0, 25, 60, 10][i % 4] };
    });
    const hitUs = timeEach(points, ({ id, point, scale, snap }) => Number(hitTest(id, point, scale, snap)));
    const names = captions('ru', s => s.length * 7);
    const views = Array.from({ length: 200 }, (_, i) => {
      const x = (width / 2 + i * 7) % width;
      const view = {
        center: { x, y: height / 2 + Math.sin(i * 0.05) * 80 },
        scale: [0.95, 1.5, 2.1, 4, 6, 12][i % 6], size: { w: 1024, h: 700 },
        offsets: x < width / 2 ? [-width, 0] : [0, width],
        obstacles: [{ x: 60, y: 40, halfWidth: 40, halfHeight: 25 }, { x: 964, y: 620, halfWidth: 25, halfHeight: 60 }],
      };
      return { view, id: playable[i].id, priority: i % 6 === 0 ? playable[i].id : null };
    });
    const layoutUs = timeEach(views, ({ view, priority, id }) => {
      const layout = layoutLabels(names, view, priority);
      return layout.placed.length + Number(!!layout.hoverLabel(id));
    });
    return { hitUs, layoutUs };
  } finally {
    await server.close();
  }
}
