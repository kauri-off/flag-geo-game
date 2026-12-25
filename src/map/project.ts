import { geoArea, geoCentroid, geoGraticule, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import type { FeatureCollection, Polygon } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

const width = 980;
const height = 514;
const projection = geoNaturalEarth1().fitSize([width, height], { type: 'Sphere' });
const path = geoPath(projection);
const units = 1000;

const palette = ['#a0d8bc', '#ffd39a', '#b9c9f3', '#f7bba8', '#c4dfa0', '#8dd5d3', '#dfc0e8', '#f5dc8e'];
const initialColors = new Map<string, string>([
  ['124', palette[0]], ['840', palette[1]], ['76', palette[0]], ['32', palette[2]],
  ['643', palette[2]], ['156', palette[1]], ['36', palette[3]], ['304', '#eff8fb'],
  ['10', '#f3fafc'], ['356', palette[0]], ['484', palette[3]], ['496', palette[4]],
]);

function color(id: string, borders: Set<string>, paint: Map<string, string>) {
  const fixed = paint.get(id);
  if (fixed) return fixed;
  const taken = new Set(Array.from(borders, neighbor => paint.get(neighbor)));
  const available = palette.filter(color => !taken.has(color));
  const fill = available[Number(id) % available.length] ?? '#d6e5d6';
  paint.set(id, fill);
  return fill;
}

function outline(parts: Polygon[], deltas: number[]) {
  const rings: [number, number, number][] = [];
  let x = 0, y = 0, start = 0;
  const draw = geoPath(projection, {
    beginPath() {},
    arc() { throw new Error('Expected polygon geometry'); },
    moveTo(a, b) {
      x = Math.round(a * units);
      y = Math.round(b * units);
      start = deltas.length;
      rings.push([x, y, 0]);
    },
    lineTo(a, b) {
      const nextX = Math.round(a * units), nextY = Math.round(b * units);
      deltas.push(nextX - x, nextY - y);
      x = nextX;
      y = nextY;
    },
    closePath() { rings[rings.length - 1][2] = deltas.length - start; },
  });
  for (const part of parts) draw(part);
  return rings;
}

export function projectWorld(source: Topology, countries: { id: string; area: number }[], flags: Record<string, string>) {
  const collection = source.objects.countries as GeometryCollection;
  const { features } = feature(source, collection) as FeatureCollection;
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

  const deltas: number[] = [];
  const paint = new Map(initialColors);
  const areas = new Map(countries.map(country => [country.id, country.area]));
  const sorted = [...regions].sort(([a], [b]) => (areas.get(b) ?? 0) - (areas.get(a) ?? 0));
  const shapes = sorted.map(([id, { parts, borders }]) => {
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
    const [[west, north], [east, south]] = path.bounds({
      type: 'MultiPolygon', coordinates: parts.map(part => part.coordinates),
    });
    const bounds = [Math.floor(west), Math.floor(north), Math.ceil(east), Math.ceil(south)];
    return {
      id, x, y, w: right - left, h: bottom - top, bounds, rings: outline(parts, deltas),
      hasBorders: borders.size > 0, fill: color(id, borders, paint),
    };
  });
  const oceans = [
    ['Pacific', -142, -5], ['Atlantic', -38, 24], ['Indian', 81, -20], ['Pacific', 162, 15],
  ] as const;
  const water = oceans.map(([name, lon, lat]) => {
    const [x, y] = projection([lon, lat])!;
    return { name, x, y };
  });
  const grid = path(geoGraticule().step([15, 15])())!;
  return { header: { width, height, units, shapes, grid, water, flags }, deltas };
}
