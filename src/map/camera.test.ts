import { expect, it } from 'vitest';
import { focus, hitTest, origin, wrap, zoomAt, type Point } from './camera';
import { byId, height, playable, width } from './world';

it('keeps the pointer over the same position while zooming', () => {
  const pointer = { x: 120, y: -56 };
  const zoomed = zoomAt(origin, pointer, 4);
  expect(zoomed.x + pointer.x / zoomed.zoom).toBe(origin.x + pointer.x);
  expect(zoomed.y + pointer.y / zoomed.zoom).toBe(origin.y + pointer.y);
  expect(zoomAt(zoomed, pointer, 1 / 4)).toEqual(origin);
});

it('fits every playable country and preserves direct hits at high zoom', () => {
  for (const shape of playable) {
    expect(shape.d).toContain('M');
    const view = focus(shape);
    expect([view.x, view.y, view.zoom].every(Number.isFinite)).toBe(true);
    expect(hitTest(shape.id, shape, 120, 0)).toBe(shape.id);
  }
});

it('assists with microstates and respects the ocean setting', () => {
  expect(hitTest('380', byId.get('336')!, 1, 0)).toBe('336');
  expect(hitTest('348', byId.get('348')!, 1, 25)).toBe('348');
  const japan = byId.get('392')!;
  expect(hitTest(undefined, japan, 1, 0)).toBeNull();
  expect(hitTest(undefined, japan, 1, 10)).toBe('392');
});

function exhaustiveHit(id: string | undefined, point: Point, scale: number, snap: number) {
  if (id && !byId.has(id)) return null;
  let nearest = id ?? null, ocean = id ? 0 : snap;
  let assisted = null, micro = 10 / scale;
  for (const shape of playable) {
    const dx = Math.abs(shape.x - point.x);
    const distance = Math.hypot(Math.min(dx, width - dx), point.y - shape.y);
    if (distance < ocean) {
      nearest = shape.id;
      ocean = distance;
    }
    if (distance < micro && shape.area < 3000 && Math.max(shape.w, shape.h) * scale < 14) {
      assisted = shape.id;
      micro = distance;
    }
  }
  return assisted ?? nearest;
}

it('matches a full scan on land, at sea, around islands and across the seam', () => {
  const cases: [string | undefined, Point, number, number][] = [];
  for (const shape of playable) {
    for (const scale of [0.1, 0.4, 1, 5, 120]) {
      const point = { x: wrap(shape.x + 7 / scale), y: shape.y - 7 / scale };
      cases.push([shape.id, point, scale, 0], [undefined, point, scale, 60]);
    }
  }
  for (let i = 0; i < 2048; i++) {
    const x = i % 4 === 0 ? (i % 8 ? width - 0.01 : 0) : (i * 331) % width;
    const y = (i * 137) % (height + 120) - 60;
    cases.push([undefined, { x, y }, 0.8, [60, 25, 0][i % 3]]);
  }
  expect(cases.map(args => hitTest(...args))).toEqual(cases.map(args => exhaustiveHit(...args)));
  expect(hitTest('unknown', origin, 1, 60)).toBeNull();
});

it('picks the same island in either wrapped copy of the map', () => {
  const { x, y } = byId.get('520')!;
  for (const offset of [-width, 0, width]) {
    expect(hitTest(undefined, { x: x + offset, y }, 1, 0)).toBe('520');
  }
});
