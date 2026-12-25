import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Earth, Expand, LocateFixed, Maximize, Minimize, Minus, Mouse, Move, Plus, Tags } from 'lucide-react';
import type { RoundView } from '../game/engine';
import { countryName, type Language } from '../i18n';
import { copy } from '../i18n/ui';
import { byId, grid, shapes, units, water, width } from '../map/world';
import { focus, origin, type Point } from '../map/camera';
import { captions, layoutLabels, overlaps, type Box, type Label } from '../map/labels';
import { useCamera } from '../map/useCamera';
import { CountryFlag } from './CountryFlag';

interface Props {
  lang: Language;
  round: RoundView;
  snap: number;
  labels: boolean;
  reset: boolean;
  region: string;
  locate: number;
  onConfirm: () => void;
  onNext: () => void;
  onPick: (id: string) => void;
  onLabels: () => void;
  onFilters?: () => void;
}

const land = shapes.map(shape => ({
  bounds: shape.bounds,
  path: <path key={shape.id} d={shape.d} fill={shape.fill} data-id={shape.id}/>,
}));

const Land = memo(function Land({ left, right, top, bottom }: {
  left: number; right: number; top: number; bottom: number;
}) {
  return land.map(({ bounds: [west, north, east, south], path }) =>
    east >= left && west <= right && north <= bottom && south >= top ? path : null);
});

const tile = 64;
const lower = (n: number) => Math.floor(n / tile) * tile;
const upper = (n: number) => Math.ceil(n / tile) * tile;

const Water = memo(function Water({ lang }: { lang: Language }) {
  return <g className="water">
    {water.map(({ name, x, y }) =>
      <text key={x} x={x} y={y}>{copy[lang][name].split(' ').map((line, i) =>
        <tspan key={i} x={x} dy={i ? 14 : 0}>{line}</tspan>)}</text>)}
  </g>;
});

const Caption = memo(function Caption({ lines }: { lines: string[] }) {
  return <text y={-(lines.length - 1) * 7}>
    {lines.map((line, i) => <tspan key={i} x={0} dy={i ? 14 : 0}>{i ? ' ' + line : line}</tspan>)}
  </text>;
});

const MapLabel = memo(function MapLabel({ id, x, y, lines, markerX, markerY, hidden }: {
  id: string; x: number; y: number; lines: string[];
  markerX?: number; markerY?: number; hidden: boolean;
}) {
  return <g data-country={id} transform={`translate(${x} ${y})`} visibility={hidden ? 'hidden' : undefined}>
    {markerX !== undefined && <circle cx={markerX} cy={markerY} r={2.6}/>}
    <Caption lines={lines}/>
  </g>;
});

const roundPixel = (n: number) => Math.round(n * 1000) / 1000;

const labelFont = '800 12px "Manrope Variable", sans-serif';
const measured = new Map<Language, ReturnType<typeof captions>>();

function useCaptions(lang: Language) {
  const [ready, setReady] = useState<Language | null>(null);
  useEffect(() => {
    if (measured.has(lang)) return;
    let current = true;
    document.fonts.ready.then(() => { if (current) setReady(lang); });
    return () => { current = false; };
  }, [lang]);
  return useMemo(() => {
    const cached = measured.get(lang);
    if (cached) return cached;
    const loaded = ready === lang || document.fonts.check(labelFont, lang === 'ru' ? 'Я' : 'A');
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = loaded ? labelFont : '800 12px sans-serif';
    const names = captions(lang, text => ctx.measureText(text).width);
    if (loaded) measured.set(lang, names);
    return names;
  }, [lang, ready]);
}

function Names({ lang, scale, priority, hover, camera, size, offsets, hasAction }: {
  hover: string | null;
  hasAction: boolean;
  lang: Language; scale: number; priority: string | null;
  camera: Point; size: { w: number; h: number }; offsets: number[];
}) {
  const layer = useRef<SVGGElement>(null);
  const [obstacles, setObstacles] = useState<Box[] | null>(null);
  useLayoutEffect(() => {
    const svg = layer.current!.ownerSVGElement!;
    const controls = Array.from(svg.parentElement!.children).filter(node => node !== svg);
    const measure = () => {
      const bounds = svg.getBoundingClientRect();
      const boxes = controls.flatMap(node => {
        const { left, top, width, height } = node.getBoundingClientRect();
        if (!width || !height) return [];
        return [{
          x: left - bounds.left + width / 2, y: top - bounds.top + height / 2,
          halfWidth: width / 2 + 3, halfHeight: height / 2 + 3,
        }];
      });
      setObstacles(old => old && old.length === boxes.length && old.every((box, i) =>
        box.x === boxes[i].x && box.y === boxes[i].y && box.halfWidth === boxes[i].halfWidth &&
        box.halfHeight === boxes[i].halfHeight) ? old : boxes);
    };
    measure();
    const observer = new ResizeObserver(measure);
    controls.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [size, hasAction]);
  const names = useCaptions(lang);
  const layout = useMemo(() => obstacles && layoutLabels(names, { center: camera, scale, size, offsets, obstacles }, priority),
    [names, camera, scale, size, offsets, obstacles, priority]);
  if (!layout) return <g ref={layer}/>;
  const extra = layout.hoverLabel(hover);
  const dx = size.w / 2 - camera.x * scale;
  const dy = size.h / 2 - camera.y * scale;
  function render(label: Label) {
    const { id, x, y, lines, marker } = label;
    return <MapLabel key={id} id={id} lines={lines} x={roundPixel(x - dx)} y={roundPixel(y - dy)}
      markerX={marker ? roundPixel(marker.x - x) : undefined} markerY={marker ? roundPixel(marker.y - y) : undefined}
      hidden={!!extra && label !== extra && overlaps(label, extra)}/>;
  }
  return <g ref={layer} className="names" fontSize={12} strokeWidth={3} transform={`translate(${dx} ${dy})`}>
    {layout.placed.map(render)}
    {extra && render(extra)}
  </g>;
}

function Compass() {
  return <svg className="compass" viewBox="-50 -50 100 100" aria-hidden="true">
    <circle r="30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1 3.71"/>
    <circle r="24" fill="none" stroke="currentColor" strokeWidth=".8"/>
    {[0, 90, 180, 270].map(angle => <g key={angle} transform={`rotate(${angle})`}>
      <path d="M0 -34 6 0H0Z M0 0 16 -16 8 -2Z" fill="currentColor"/>
      <path d="M0 -34 -6 0H0Z" fill="#f7fcff" stroke="currentColor" strokeWidth=".8"/>
    </g>)}
    <circle r="4" fill="white" stroke="currentColor" strokeWidth="2"/>
    <text y="-38" textAnchor="middle" fill="currentColor" fontWeight="800" fontSize="12">N</text>
  </svg>;
}

export function WorldMap(props: Props) {
  const { round, lang, snap, reset, labels, locate, onPick } = props;
  const t = copy[lang];
  const [expanded, setExpanded] = useState(false);
  const { svg, camera, scale, size, hover, fly, zoom, events } = useCamera(snap, onPick, expanded);
  const last = useRef({ locate, number: round.number });
  const result = round.result;
  useLayoutEffect(() => {
    if (last.current.locate !== locate && result) fly(focus(byId.get(result.targetId)!), 600);
    else if (last.current.number !== round.number && reset) fly(origin);
    last.current = { locate, number: round.number };
  });
  useEffect(() => {
    function handleShortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') setExpanded(false);
      if (e.code !== 'KeyF') return;
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input, select, textarea'))) return;
      e.preventDefault();
      setExpanded(current => !current);
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);
  const marks = new Map<string, string>();
  if (hover && !result) marks.set(hover, 'hovered');
  round.wrong.forEach(id => marks.set(id, 'incorrect'));
  if (round.selection) marks.set(round.selection, result ? result.correct ? 'correct' : 'incorrect' : 'selected');
  if (result) marks.set(result.targetId, 'correct');
  const offsets = useMemo(() => {
    if (!size.w) return [];
    const visible = size.w / (2 * scale);
    if (camera.x - visible < -0.5 && camera.x < width / 2 - 0.1) return [-width, 0];
    if (camera.x + visible > width + 0.5 && camera.x > width / 2 + 0.1) return [0, width];
    return [0];
  }, [camera.x, scale, size.w]);
  const halfWidth = (size.w / 2 + 1) / scale;
  const halfHeight = (size.h / 2 + 1) / scale;
  return <section className={'atlas' + (expanded ? ' expanded' : '')} aria-label={t.map}>
    <svg ref={svg} className={'world' + (hover && !result ? ' pointing' : '')} {...events}>
      <g transform={`translate(${size.w / 2} ${size.h / 2}) scale(${scale}) translate(${-camera.x} ${-camera.y})`}>
        {offsets.map(offset => <g key={offset} transform={`translate(${offset} 0)`}>
          <path className="grid" d={grid} vectorEffect="non-scaling-stroke"/>
          <g className="land" transform={`scale(${1 / units})`} strokeWidth={0.85 * units / scale}>
            <Land left={lower(camera.x - offset - halfWidth)} right={upper(camera.x - offset + halfWidth)}
              top={lower(camera.y - halfHeight)} bottom={upper(camera.y + halfHeight)}/>
          </g>
          {camera.zoom < 2 && (!labels || scale < 1.5) && <Water lang={lang}/>}
          {[...marks].map(([id, state]) => {
            const shape = byId.get(id)!;
            return <g key={id} className={'mark ' + state}>
              <path d={shape.d} transform={`scale(${1 / units})`} vectorEffect="non-scaling-stroke"/>
              {Math.max(shape.w, shape.h) * scale < 18 &&
                <circle cx={shape.x} cy={shape.y} r={7 / scale} vectorEffect="non-scaling-stroke"/>}
            </g>;
          })}
        </g>)}
      </g>
      {labels && size.w > 0 && <Names lang={lang} scale={scale} hover={hover} priority={result?.targetId ?? round.selection}
        camera={camera} size={size} offsets={offsets} hasAction={expanded && !!(result || round.selection)}/>}
    </svg>
    <MapControls {...props} expanded={expanded} setExpanded={setExpanded} zoom={zoom} fly={fly}/>
  </section>;
}

const MapControls = memo(function MapControls({ lang, round, labels, region, expanded, setExpanded, zoom, fly,
  onConfirm, onNext, onLabels, onFilters }: Props & Pick<ReturnType<typeof useCamera>, 'zoom' | 'fly'> & {
    expanded: boolean; setExpanded: (expanded: boolean) => void;
  }) {
  const t = copy[lang];
  const result = round.result;
  const expandLabel = expanded ? t.shrink : t.expand;
  const regionButton = onFilters && <button className="tool region" onClick={onFilters} title={t.filters} aria-label={region}>
    <Earth size={18}/><span>{region}</span><ChevronDown size={16}/>
  </button>;

  return <>
    {expanded ? <button className="tool map-flag" disabled={!result} onClick={() => result && fly(focus(byId.get(result.targetId)!), 600)}
      aria-label={result ? t.locate : t.flag} title={result ? t.locate : undefined}>
      <CountryFlag code={round.flag} label={t.flag}/>
    </button> : regionButton}
    <div className="corner">
      {expanded && regionButton}
      <button className="tool" aria-pressed={labels} aria-label={t.labels} title={t.labels} onClick={onLabels}><Tags/></button>
      <button className="tool" aria-label={expandLabel} aria-keyshortcuts="F" title={expandLabel + ' (F)'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <Minimize/> : <Maximize/>}
      </button>
    </div>
    <div className="zoom">
      <div className="tool">
        <button aria-label={t.zoomIn} title={t.zoomIn} onClick={() => zoom(1.7)}><Plus/></button>
        <button aria-label={t.zoomOut} title={t.zoomOut} onClick={() => zoom(1/1.7)}><Minus/></button>
      </div>
      <button className="tool" aria-label={t.resetView} title={t.resetView} onClick={() => fly(origin)}><LocateFixed/></button>
    </div>
    <Compass/>
    <div className="gestures"><Move size={15}/>{t.drag}<i/><Mouse size={15}/>{t.scroll}</div>
    <div className="pinch"><Expand size={14}/>{t.pinch}</div>
    {expanded && (result || round.selection) && <div className="tool mini">
      {result && <span className={result.correct ? 'good' : 'bad'}>{countryName(result.targetId, lang)}</span>}
      {result ? <button className="primary" onClick={onNext}>{t.next}</button> :
        <button className="primary" onClick={onConfirm}>{t.confirm}</button>}
    </div>}
  </>;
});
