import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { type Camera, type Point, constrain, hitTest, origin, zoomAt } from './camera';
import { width, height } from './world';

const center = { x: 0, y: 0 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function useCamera(snap: number, pick: (id: string) => void, expanded: boolean) {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [camera, setCamera] = useState(origin);
  const [hover, setHover] = useState<string | null>(null);
  const live = useRef(origin);
  const destination = useRef(origin);
  const motion = useRef(0);
  const fingers = useRef(new Map<number, Point>());
  const tap = useRef<{ start: Point; id: string | null } | null>(null);
  const fit = Math.min(size.w / width, size.h / height) || 1;
  const scale = fit * camera.zoom;

  const move = useCallback((view: Camera) => {
    live.current = constrain(view);
    setCamera(live.current);
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(motion.current);
    destination.current = live.current;
    setHover(null);
  }, []);

  const fly = useCallback((to: Camera, duration = 300) => {
    stop();
    destination.current = to;
    const from = live.current;
    if (from.x === to.x && from.y === to.y && from.zoom === to.zoom) return;
    const start = performance.now();
    const dx = to.x - from.x - Math.round((to.x - from.x) / width) * width;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return move(to);
    const frame = (time: number) => {
      const t = 1 - (1 - Math.min(1, Math.max(0, time - start) / duration)) ** 3;
      const zoom = from.zoom * (to.zoom / from.zoom) ** t;
      const fraction = from.zoom === to.zoom ? t : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
      move({ x: from.x + dx * fraction, y: from.y + (to.y - from.y) * fraction, zoom });
      if (t < 1) motion.current = requestAnimationFrame(frame);
    };
    motion.current = requestAnimationFrame(frame);
  }, [move, stop]);

  const zoom = useCallback((factor: number, point = center) => {
    fly(zoomAt(destination.current, point, factor), 170);
  }, [fly]);

  useLayoutEffect(() => {
    const node = svg.current!;
    const measure = () => {
      const { width: w, height: h } = node.getBoundingClientRect();
      if (w && h) setSize(old => old.w === w && old.h === h ? old : { w, h });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [expanded]);

  const position = useCallback((e: {clientX: number; clientY: number}) => {
    const bounds = svg.current!.getBoundingClientRect();
    return {
      x: (e.clientX - bounds.left - bounds.width / 2) / fit,
      y: (e.clientY - bounds.top - bounds.height / 2) / fit,
    };
  }, [fit]);

  useEffect(() => {
    const element = svg.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode ? 16 : 1);
      zoom(Math.exp(-Math.max(-2, Math.min(2, delta * 0.0025))), position(event));
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(motion.current);
      element.removeEventListener('wheel', wheel);
    };
  }, [position, zoom]);

  function hit(event: PointerEvent, point: Point) {
    const id = (event.target as SVGElement).dataset.id;
    const view = live.current;
    return hitTest(id, {
      x: view.x + point.x / view.zoom,
      y: view.y + point.y / view.zoom,
    }, fit * view.zoom, snap);
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    stop();
    const start = position(event);
    fingers.current.set(event.pointerId, start);
    tap.current = fingers.current.size === 1 ? { start, id: hit(event, start) } : null;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent<SVGSVGElement>) {
    const point = position(event);
    const points = fingers.current;
    if (!points.has(event.pointerId)) {
      if (!points.size && event.pointerType === 'mouse') setHover(hit(event, point));
      return;
    }
    if (tap.current && distance(point, tap.current.start) * fit < 5) return;
    tap.current = null;
    const [a, b] = points.values();
    points.set(event.pointerId, point);
    const [c, d] = points.values();
    const before = b ? midpoint(a, b) : a;
    const after = d ? midpoint(c, d) : c;
    const view = live.current;
    const factor = b ? distance(c, d) / Math.max(distance(a, b), 0.01) : 1;
    const next = zoomAt(view, before, factor);
    move({ x: next.x + (before.x - after.x) / next.zoom, y: next.y + (before.y - after.y) / next.zoom, zoom: next.zoom });
    destination.current = live.current;
  }

  function release(event: PointerEvent<SVGSVGElement>) {
    if (!fingers.current.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && tap.current?.id && distance(position(event), tap.current.start) * fit < 5) {
      pick(tap.current.id);
    }
    tap.current = null;
  }

  return {
    svg, camera, scale, size, hover, fly, zoom,
    events: {
      onPointerDown: down, onPointerMove: drag, onPointerUp: release,
      onPointerCancel: release, onLostPointerCapture: release, onPointerLeave: () => setHover(null),
    },
  };
}
