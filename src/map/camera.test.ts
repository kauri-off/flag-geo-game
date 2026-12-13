import { expect, it } from 'vitest';
import { focus, hitTest, origin, zoomAt } from './camera';
import { byId, playable } from './world';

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
