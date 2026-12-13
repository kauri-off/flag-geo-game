import { geoArea, geoCentroid, geoGraticule, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import type { FeatureCollection, Polygon } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import topo from '../assets/countries-110m.json';
import { countryById } from '../data/countries';
import { nonGuessableTwins } from '../game/flagTwins';

export const width = 980;
export const height = 514;
const source = topo as unknown as Topology;
const collection = source.objects.countries as GeometryCollection;
const { features } = feature(source, collection) as FeatureCollection;
const projection = geoNaturalEarth1().fitSize([width, height], { type: 'Sphere' });
const path = geoPath(projection);
export const grid = path(geoGraticule().step([15, 15])())!;
export const project = (lon: number, lat: number) => projection([lon, lat])!;

const edges = neighbors(collection.geometries);
const regions = new Map<string, { parts: Polygon[]; borders: Set<string> }>();
const ids = features.map((f, index) => Number(f.id) ? String(Number(f.id)) : 'area-' + index);
features.forEach(({ geometry }, i) => {
  const id = ids[i];
  const region = regions.get(id) ?? { parts: [] as Polygon[], borders: new Set<string>() };
  if (geometry.type === 'Polygon') region.parts.push(geometry);
  if (geometry.type === 'MultiPolygon') {
    for (const coordinates of geometry.coordinates) region.parts.push({ type: 'Polygon', coordinates });
  }
  for (const neighbor of edges[i]) region.borders.add(ids[neighbor]);
  regions.set(id, region);
});

const palette = ['#a0d8bc', '#ffd39a', '#b9c9f3', '#f7bba8', '#c4dfa0', '#8dd5d3', '#dfc0e8', '#f5dc8e'];
const paint = new Map<string, string>([
  ['124', palette[0]], ['840', palette[1]], ['76', palette[0]], ['32', palette[2]],
  ['643', palette[2]], ['156', palette[1]], ['36', palette[3]], ['304', '#eff8fb'],
  ['10', '#f3fafc'], ['356', palette[0]], ['484', palette[3]], ['496', palette[4]],
]);

export const shapes = Array.from(regions, ([id, { parts, borders }]) => {
  const meta = countryById.get(id);
  let main = parts[0];
  let largest = 0;
  for (const part of parts) {
    const area = geoArea(part);
    if (area > largest) {
      largest = area;
      main = part;
    }
  }
  const [x, y] = projection(geoCentroid(main))!;
  const [[left, top], [right, bottom]] = path.bounds(main);
  return {
    id, x, y, d: parts.map(p => path(p)).join(''), borders,
    w: right - left, h: bottom - top, area: meta?.area ?? 0,
    playable: !!meta && !nonGuessableTwins.has(id),
  };
}).sort((a, b) => b.area - a.area);

for (const shape of shapes) {
  if (paint.has(shape.id)) continue;
  const taken = new Set(Array.from(shape.borders, id => paint.get(id)));
  const available = palette.filter(color => !taken.has(color));
  paint.set(shape.id, available[Number(shape.id) % available.length] ?? '#d6e5d6');
}

export const color = (id: string) => paint.get(id);
export type Shape = typeof shapes[number];
export const playable = shapes.filter(s => s.playable);
export const mapIds = new Set(playable.map(s => s.id));
export const byId = new Map(playable.map(s => [s.id, s]));
