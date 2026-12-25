import atlas from 'virtual:atlas';
import { countryById } from '../data/countries';
import { nonGuessableTwins } from '../game/flagTwins';

type Header = ReturnType<typeof import('./project').projectWorld>['header'];

async function unpack(url: string) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error('Unable to load the atlas');
  const body = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(body).arrayBuffer());
  const end = bytes.indexOf(10);
  const header: Header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  const count = (bytes.length - end - 1) / 2;
  const high = new Int8Array(bytes.buffer, end + 1, count);
  const low = bytes.subarray(end + 1 + count);
  const deltas = new Int16Array(count);
  for (let i = 0; i < count; i++) deltas[i] = high[i] << 8 | low[i];
  let offset = 0;
  const shapes = header.shapes.map(({ rings, ...shape }) => {
    const d = rings.map(([x, y, length]) => {
      const start = offset;
      offset += length;
      return `M${x} ${y}l${deltas.subarray(start, offset).join(' ')}Z`;
    }).join('');
    const meta = countryById.get(shape.id);
    return { ...shape, d, area: meta?.area ?? 0, playable: !!meta && !nonGuessableTwins.has(shape.id) };
  });
  if (offset !== count) throw new Error('Invalid map geometry');
  return { ...header, shapes };
}

export const { width, height, grid, water, units, flags, shapes } = await unpack(atlas);

export type Shape = typeof shapes[number];
export const playable = shapes.filter(s => s.playable);
export const mapIds = new Set(playable.map(s => s.id));
export const byId = new Map(playable.map(s => [s.id, s]));
