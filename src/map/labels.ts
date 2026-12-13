import { byId, playable, type Shape } from './world';
import { clamp, type Point } from './camera';
import { countryName, type Language } from '../i18n';

export interface Box extends Point {
  halfWidth: number;
  halfHeight: number;
}

interface Caption {
  lines: string[];
  halfWidth: number;
  halfHeight: number;
}

export interface Label extends Caption, Point {
  id: string;
  marker: Box | null;
}

export function captions(lang: Language, measure: (text: string) => number) {
  const labels = new Map<string, Caption>();
  for (const { id } of playable) {
    const name = countryName(id, lang);
    let lines = [name];
    let longest = measure(name);
    if (longest > 112) {
      for (const split of name.matchAll(/ /g)) {
        const pair = [name.slice(0, split.index), name.slice(split.index + 1)];
        const length = Math.max(...pair.map(measure));
        if (length < longest) {
          lines = pair;
          longest = length;
        }
      }
    }
    labels.set(id, { lines, halfWidth: longest / 2 + 5, halfHeight: lines.length * 7 + 3 });
  }
  return labels;
}

function intersects(a: Box, b: Box) {
  return Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
    Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight;
}

interface View {
  center: Point;
  scale: number;
  size: { w: number; h: number };
  offsets: number[];
  obstacles: Box[];
}

function projectLabel(shape: Shape, caption: Caption, { center, scale, size, offsets }: View): Label | null {
  const y = size.h / 2 + (shape.y - center.y) * scale;
  if (y < 0 || y > size.h) return null;
  for (const offset of offsets) {
    const x = size.w / 2 + (shape.x + offset - center.x) * scale;
    if (x < 0 || x > size.w) continue;
    const small = Math.max(shape.w, shape.h) * scale < 24;
    const marker = small ? { x, y, halfWidth: 5, halfHeight: 5 } : null;
    return { id: shape.id, x, y, marker, ...caption };
  }
  return null;
}

function positions(anchor: Label, { size, obstacles }: View) {
  const { x, y, marker, halfWidth: dx, halfHeight: dy } = anchor;
  if (marker && obstacles.some(box => intersects(box, marker))) return [];
  const options = marker ? [
    { x, y: y + dy + 6 }, { x, y: y - dy - 6 },
    { x: x + dx + 6, y }, { x: x - dx - 6, y },
  ] : [{ x, y }];
  return options.map(pos => ({
    ...anchor, x: clamp(pos.x, dx, size.w - dx), y: clamp(pos.y, dy, size.h - dy),
  })).filter(box => !(marker && intersects(box, marker)) && !obstacles.some(other => intersects(box, other)));
}

export function overlaps(a: Label, b: Label) {
  return intersects(a, b) || !!(a.marker && intersects(a.marker, b)) ||
    !!(b.marker && intersects(a, b.marker)) || !!(a.marker && b.marker && intersects(a.marker, b.marker));
}

export function layoutLabels(names: Map<string, Caption>, view: View, priority: string | null) {
  const placed: Label[] = [];
  const anchors: Label[] = [];
  const pins: Box[] = [];

  for (const shape of playable) {
    const anchor = projectLabel(shape, names.get(shape.id)!, view);
    if (!anchor) continue;
    const minScale = shape.borders.size ? 6 : shape.area > 10000 ? 1.5 : 2;
    if (anchor.marker && shape.id !== priority && view.scale < minScale) continue;
    if (anchor.marker) pins.push(anchor.marker);
    if (shape.id === priority) anchors.unshift(anchor);
    else anchors.push(anchor);
  }

  for (const anchor of anchors) {
    const candidates = positions(anchor, view).filter(box => !placed.some(other => overlaps(box, other)));
    const label = candidates.find(box => !pins.some(pin => intersects(box, pin))) ?? candidates[0];
    if (label) placed.push(label);
  }

  function hoverLabel(id: string | null) {
    if (!id || placed.some(label => label.id === id)) return null;
    const shape = byId.get(id);
    if (!shape) return null;
    const anchor = projectLabel(shape, names.get(id)!, view);
    if (!anchor) return null;
    const candidates = positions(anchor, view);
    return candidates.find(box => !placed.some(other => overlaps(box, other))) ?? candidates[0] ?? null;
  }

  return { placed, hoverLabel };
}
