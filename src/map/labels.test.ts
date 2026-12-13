import { expect, it } from 'vitest';
import { captions, layoutLabels } from './labels';
import { byId, width } from './world';

const names = captions('ru', text => text.length * 7);
const size = { w: 940, h: 610 };

it('shows small Pacific islands at regional scale across the map seam', () => {
  const view = { x: 960, y: 295 };
  const labels = layoutLabels(names, { center: view, scale: 4, size, offsets: [0, width], obstacles: [] }, null).placed;
  const ids = labels.map(label => label.id);
  expect(ids).toEqual(expect.arrayContaining(['242', '520', '776', '882', '16', '548', '184']));
  expect(new Set(ids).size).toBe(ids.length);
  for (const [index, a] of labels.entries()) {
    expect(a.x - a.halfWidth).toBeGreaterThanOrEqual(0);
    expect(a.x + a.halfWidth).toBeLessThanOrEqual(size.w);
    for (const b of labels.slice(index + 1)) {
      expect(Math.abs(a.x - b.x) >= a.halfWidth + b.halfWidth ||
        Math.abs(a.y - b.y) >= a.halfHeight + b.halfHeight).toBe(true);
    }
  }
});

it('reserves the hovered island at world scale without duplicating its name', () => {
  const nauru = byId.get('520')!;
  const layout = layoutLabels(names, { center: nauru, scale: 1, size, offsets: [0, width], obstacles: [] }, null);
  expect(layout.placed.some(label => label.id === nauru.id)).toBe(false);
  expect(layout.hoverLabel(nauru.id)).toMatchObject({ lines: ['Науру'], marker: { x: 470, y: 305 } });
  expect(layout.hoverLabel(layout.placed[0].id)).toBeNull();
});

it('moves a caption above its marker if map controls cover the lower position', () => {
  const view = byId.get('184')!;
  const controls = { x: 470, y: 332, halfWidth: 75, halfHeight: 18 };
  const [label] = layoutLabels(names, { center: view, scale: 5, size, offsets: [-width, 0], obstacles: [controls] }, view.id).placed;
  expect(label.id).toBe(view.id);
  expect(label.y).toBeLessThan(label.marker!.y);
});

it('wraps long names without losing words', () => {
  expect(names.get('583')!.lines).toEqual(['Федеративные', 'Штаты Микронезии']);
});
