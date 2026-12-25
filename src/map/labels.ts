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
  return Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight &&
    Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth;
}

interface View {
  center: Point;
  scale: number;
  size: { w: number; h: number };
  offsets: number[];
  obstacles: Box[];
}

function projectLabel(shape: Shape, names: Map<string, Caption>, { center, scale, size, offsets }: View): Label | null {
  const y = size.h / 2 + (shape.y - center.y) * scale;
  if (y < 0 || y > size.h) return null;
  for (const offset of offsets) {
    const x = size.w / 2 + (shape.x + offset - center.x) * scale;
    if (x < 0 || x > size.w) continue;
    const small = Math.max(shape.w, shape.h) * scale < 24;
    const marker = small ? { x, y, halfWidth: 5, halfHeight: 5 } : null;
    const { lines, halfWidth, halfHeight } = names.get(shape.id)!;
    return { id: shape.id, x, y, marker, lines, halfWidth, halfHeight };
  }
  return null;
}

function blocked(box: Box, boxes: Box[]) {
  for (const other of boxes) if (intersects(box, other)) return true;
  return false;
}

const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;

function position(anchor: Label, { size, obstacles }: View, occupied: Box[], pins: Box[] | null) {
  const { x, y, marker, halfWidth: dx, halfHeight: dy } = anchor;
  if (!marker) {
    anchor.x = clamp(x, dx, size.w - dx);
    anchor.y = clamp(y, dy, size.h - dy);
    if (blocked(anchor, obstacles) || (pins && blocked(anchor, occupied))) return null;
    return anchor;
  }
  if (blocked(marker, obstacles)) return null;
  const covered = blocked(marker, occupied);
  if (covered && pins) return null;
  let fallback: Label | null = null;
  for (const [horizontal, vertical] of directions) {
    const box = {
      ...anchor,
      x: clamp(x + horizontal * (dx + 6), dx, size.w - dx),
      y: clamp(y + vertical * (dy + 6), dy, size.h - dy),
    };
    if (intersects(box, marker) || blocked(box, obstacles)) continue;
    if (covered || blocked(box, occupied)) {
      if (!pins) fallback ??= box;
      continue;
    }
    if (!pins || !blocked(box, pins)) return box;
    fallback ??= box;
  }
  return fallback;
}

export function overlaps(a: Label, b: Label) {
  return intersects(a, b) || !!(a.marker && intersects(a.marker, b)) ||
    !!(b.marker && intersects(a, b.marker)) || !!(a.marker && b.marker && intersects(a.marker, b.marker));
}

const candidates = playable.map(shape => ({
  shape, minScale: Math.min(24 / Math.max(shape.w, shape.h), shape.hasBorders ? 6 : shape.area > 10000 ? 1.5 : 2),
}));

export function layoutLabels(names: Map<string, Caption>, view: View, priority: string | null) {
  const placed: Label[] = [];
  const anchors: Label[] = [];
  const pins: Box[] = [];
  const occupied: Box[] = [];

  for (const { shape, minScale } of candidates) {
    if (view.scale < minScale && shape.id !== priority) continue;
    const anchor = projectLabel(shape, names, view);
    if (!anchor) continue;
    if (anchor.marker) pins.push(anchor.marker);
    if (shape.id === priority) anchors.unshift(anchor);
    else anchors.push(anchor);
  }

  for (const anchor of anchors) {
    const label = position(anchor, view, occupied, pins);
    if (!label) continue;
    placed.push(label);
    occupied.push(label);
    if (label.marker) occupied.push(label.marker);
  }

  function hoverLabel(id: string | null) {
    if (!id || placed.some(label => label.id === id)) return null;
    const shape = byId.get(id);
    if (!shape) return null;
    const anchor = projectLabel(shape, names, view);
    return anchor && position(anchor, view, occupied, null);
  }

  return { placed, hoverLabel };
}
