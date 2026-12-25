import { byId, height, playable, width, type Shape } from './world';

export interface Point { x: number; y: number }
export interface Camera extends Point { zoom: number }
export const origin = { x: width / 2, y: height / 2, zoom: 1 };
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const wrap = (x: number) => ((x % width) + width) % width;

export function constrain({ x, y, zoom }: Camera): Camera {
  return { x: wrap(x), y: clamp(y, 0, height), zoom: clamp(zoom, 1, 120) };
}

export function zoomAt(view: Camera, point: Point, factor: number) {
  const zoom = clamp(view.zoom * factor, 1, 120);
  const shift = 1 / view.zoom - 1 / zoom;
  return constrain({ zoom, x: view.x + point.x * shift, y: view.y + point.y * shift });
}

export function focus(shape: Shape) {
  return constrain({ x: shape.x, y: shape.y, zoom: 0.6 * Math.min(width / shape.w, height / shape.h) });
}

const columns = 16;
const cell = width / columns;
const rows = Math.ceil(height / cell);
const buckets = Array.from({ length: rows * columns }, () => [] as Shape[]);
for (const shape of playable) {
  const x = Math.floor(shape.x / cell);
  const y = Math.floor(shape.y / cell);
  for (let row = Math.max(0, y - 1); row <= Math.min(rows - 1, y + 1); row++) {
    for (let col = x - 1; col <= x + 1; col++) {
      buckets[row * columns + (col + columns) % columns].push(shape);
    }
  }
}

export function hitTest(id: string | undefined, point: Point, scale: number, snap: number) {
  if (id && !byId.has(id)) return null;
  let best = id ?? null;
  let radius = id ? 0 : snap;
  let micro = 10 / scale;
  const x = point.x >= 0 && point.x < width ? point.x : wrap(point.x);
  const col = Math.floor(x / cell);
  const row = clamp(Math.floor(point.y / cell), 0, rows - 1);
  const candidates = Math.max(radius, micro) > cell ? playable : buckets[row * columns + col];
  for (const shape of candidates) {
    const dy = Math.abs(point.y - shape.y);
    if (dy >= micro && dy >= radius) continue;
    const dx = Math.abs(x - shape.x);
    const horizontal = Math.min(dx, width - dx);
    if (horizontal >= micro && horizontal >= radius) continue;
    const dist = Math.hypot(horizontal, dy);
    if (shape.area < 3000 && Math.max(shape.w, shape.h) * scale < 14 && dist < micro) {
      best = shape.id;
      micro = dist;
      radius = 0;
    } else if (dist < radius) {
      best = shape.id;
      radius = dist;
    }
  }
  return best;
}
