import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Earth, Expand, LocateFixed, Maximize, Minimize, Minus, Mouse, Move, Plus, Tags } from 'lucide-react';
import type { RoundView } from '../game/engine';
import { countryName, type Language } from '../i18n';
import { copy } from '../i18n/ui';
import { byId, color, grid, project, shapes, width } from '../map/world';
import { focus, origin, type Point } from '../map/camera';
import { captions, layoutLabels, overlaps, type Box, type Label } from '../map/labels';
import { useCamera } from '../map/useCamera';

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

const Land = memo(function Land() {
  return <g className="land">
    {shapes.map(shape => <path key={shape.id} d={shape.d} fill={color(shape.id)}
      data-id={shape.id} vectorEffect="non-scaling-stroke" />)}
  </g>;
});

const oceans = [
  ['Pacific', -142, -5], ['Atlantic', -38, 24], ['Indian', 81, -20], ['Pacific', 162, 15],
] as const;

function Water({ lang }: { lang: Language }) {
  return <g className="water">
    {oceans.map(([name, lon, lat]) => {
      const [x, y] = project(lon, lat);
      return <text key={lon} x={x} y={y}>{copy[lang][name].split(' ').map((line, i) =>
        <tspan key={i} x={x} dy={i ? 14 : 0}>{line}</tspan>)}</text>;
    })}
  </g>;
}

function MapLabel({ label, hidden }: { label: Label; hidden?: boolean }) {
  const { id, x, y, lines, marker } = label;
  return <g data-country={id} visibility={hidden ? 'hidden' : undefined}>
    {marker && <circle cx={marker.x} cy={marker.y} r={2.6}/>}
    <text x={x} y={y - (lines.length - 1) * 7}>
      {lines.map((line, i) => <tspan key={i} x={x} dy={i ? 14 : 0}>{i ? ' ' + line : line}</tspan>)}
    </text>
  </g>;
}

function Names({ lang, scale, priority, hover, camera, size, offsets, hasAction }: {
  hover: string | null;
  hasAction: boolean;
  lang: Language; scale: number; priority: string | null;
  camera: Point; size: { w: number; h: number }; offsets: number[];
}) {
  const layer = useRef<SVGGElement>(null);
  const [obstacles, setObstacles] = useState<Box[]>([]);
  useLayoutEffect(() => {
    const svg = layer.current!.ownerSVGElement!;
    const controls = Array.from(svg.parentElement!.children).filter(node => node !== svg);
    const measure = () => {
      const bounds = svg.getBoundingClientRect();
      setObstacles(controls.flatMap(node => {
        const { left, top, width, height } = node.getBoundingClientRect();
        if (!width || !height) return [];
        return [{
          x: left - bounds.left + width / 2, y: top - bounds.top + height / 2,
          halfWidth: width / 2 + 3, halfHeight: height / 2 + 3,
        }];
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    controls.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [size, hasAction]);
  const [fontReady, setFontReady] = useState<Language | null>(null);
  useEffect(() => {
    let current = true;
    document.fonts.ready.then(() => { if (current) setFontReady(lang); });
    return () => { current = false; };
  }, [lang]);
  const names = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = fontReady === lang ? '800 12px "Manrope Variable", sans-serif' : '800 12px sans-serif';
    return captions(lang, text => ctx.measureText(text).width);
  }, [lang, fontReady]);
  const layout = useMemo(() => layoutLabels(names, { center: camera, scale, size, offsets, obstacles }, priority),
    [names, camera, scale, size, offsets, obstacles, priority]);
  const extra = layout.hoverLabel(hover);
  return <g ref={layer} className="names" fontSize={12} strokeWidth={3}>
    {layout.placed.map(label => <MapLabel key={label.id} label={label} hidden={!!extra && overlaps(label, extra)}/>)}
    {extra && <MapLabel label={extra}/>}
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

export function WorldMap({ round, lang, snap, reset, labels, region, locate, onConfirm, onNext, onPick, onLabels, onFilters }: Props) {
  const t = copy[lang];
  const [expanded, setExpanded] = useState(false);
  const { svg, camera, scale, size, hover, fly, zoom, events } = useCamera(snap, onPick, expanded);
  const last = useRef({ locate, number: round.number });
  const result = round.result;
  function showAnswer() {
    if (result) fly(focus(byId.get(result.targetId)!), 600);
  }
  useLayoutEffect(() => {
    if (last.current.locate !== locate) showAnswer();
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
    const visible = size.w / (2 * scale);
    if (camera.x - visible < -0.5 && camera.x < width / 2 - 0.1) return [-width, 0];
    if (camera.x + visible > width + 0.5 && camera.x > width / 2 + 0.1) return [0, width];
    return [0];
  }, [camera.x, scale, size.w]);
  const expandLabel = expanded ? t.shrink : t.expand;
  const regionButton = onFilters && <button className="tool region" onClick={onFilters} title={t.filters} aria-label={region}>
    <Earth size={18}/><span>{region}</span><ChevronDown size={16}/>
  </button>;

  return <section className={'atlas' + (expanded ? ' expanded' : '')} aria-label={t.map}>
    <svg ref={svg} className={'world' + (hover && !result ? ' pointing' : '')} {...events}>
      <g transform={`translate(${size.w / 2} ${size.h / 2}) scale(${scale}) translate(${-camera.x} ${-camera.y})`}>
        {offsets.map(offset => <g key={offset} transform={`translate(${offset} 0)`}>
          <path className="grid" d={grid} vectorEffect="non-scaling-stroke"/>
          <Land />
          {camera.zoom < 2 && (!labels || scale < 1.5) && <Water lang={lang}/>}
          {[...marks].map(([id, state]) => {
            const shape = byId.get(id)!;
            return <g key={id} className={'mark ' + state}>
              <path d={shape.d} vectorEffect="non-scaling-stroke"/>
              {Math.max(shape.w, shape.h) * scale < 18 &&
                <circle cx={shape.x} cy={shape.y} r={7 / scale} vectorEffect="non-scaling-stroke"/>}
            </g>;
          })}
        </g>)}
      </g>
      {labels && <Names lang={lang} scale={scale} hover={hover} priority={result?.targetId ?? round.selection}
        camera={camera} size={size} offsets={offsets} hasAction={expanded && !!(result || round.selection)}/>}
    </svg>
    {expanded ? <button className="tool map-flag" disabled={!result} onClick={showAnswer}
      aria-label={result ? t.locate : t.flag} title={result ? t.locate : undefined}>
      <span className={'fi fi-' + round.flag.toLowerCase()} role="img" aria-label={t.flag}/>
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
  </section>;
}
