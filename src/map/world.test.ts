import { expect, it } from 'vitest';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import source from '../assets/countries-110m.json';
import { countries } from '../data/countries';
import { flags, height, playable, shapes, units, width } from './world';

function absolutePath(d: string) {
  return d.split('Z').slice(0, -1).map(ring => {
    const [start, steps] = ring.slice(1).split('l');
    let [x, y] = start.split(' ').map(Number);
    const deltas = steps.split(' ').map(Number);
    let path = 'M' + x / units + ',' + y / units;
    for (let i = 0; i < deltas.length; i += 2) {
      x += deltas[i];
      y += deltas[i + 1];
      path += 'L' + x / units + ',' + y / units;
    }
    return path + 'Z';
  }).join('');
}

it('restores every vertex of the original Natural Earth projection', () => {
  const topo = source as unknown as Topology;
  const { features } = feature(topo, topo.objects.countries as GeometryCollection);
  const draw = geoPath(geoNaturalEarth1().fitSize([width, height], { type: 'Sphere' }));
  const expected = new Map<string, string>();
  features.forEach((f, index) => {
    const id = Number(f.id) ? String(Number(f.id)) : 'area-' + index;
    expected.set(id, (expected.get(id) ?? '') + draw(f));
  });
  expect(shapes).toHaveLength(expected.size);
  for (const shape of shapes) {
    expect(absolutePath(shape.d), shape.id).toBe(expected.get(shape.id));
  }
});

it('keeps offline artwork for the deck and historical country codes', () => {
  expect(playable).toHaveLength(229);
  expect(countries.filter(c => c.unMember && playable.some(shape => shape.id === c.id))).toHaveLength(193);
  for (const { alpha2 } of countries) expect(flags[alpha2]).toMatch(/^<svg\b/);
});
