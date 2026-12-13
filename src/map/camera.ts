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

export function hitTest(id: string | undefined, point: Point, scale: number, snap: number) {
  if (id && !byId.has(id)) return null;
  let best = id ?? null;
  let radius = id ? 0 : snap;
  let micro = 10 / scale;
  let assisted = false;
  for (const shape of playable) {
    const dx = Math.abs(point.x - shape.x);
    const dist = Math.hypot(Math.min(dx, width - dx), point.y - shape.y);
    if (shape.area < 3000 && Math.max(shape.w, shape.h) * scale < 14 && dist < micro) {
      best = shape.id;
      micro = dist;
      assisted = true;
    } else if (!assisted && dist < radius) {
      best = shape.id;
      radius = dist;
    }
  }
  return best;
}
