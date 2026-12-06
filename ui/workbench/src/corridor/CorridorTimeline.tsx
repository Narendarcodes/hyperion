/**
 * Corridor timeline, video-editor style (owner idea, 6 Dec 10:17 IST): chainage is the timecode, each
 * document is a track, the Km cursor is the playhead. Ctrl/Cmd + wheel (or pinch) zooms toward the pointer,
 * drag on the tracks pans, the ruler scrubs the playhead, and the overview bar on top shows the whole corridor
 * with a draggable window. Keyboard: arrows move the playhead (Shift = 1 km), + / - zoom, 0 fits, Home / End.
 * Used full size on the Corridor screen (W8) and compact in the corridor drawer under W4.
 */
import {useEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import type {LiveCorridor} from './liveCorridor';
import {fmt, statusWord, type Placed} from './brief';
import {centreOn, clampView, fit, follow, fracOf, kmAt, panBy, spanLabel, ticks, zoomAt, type Bounds, type View} from './timeline';
import {Icon} from '../review/StatusMark';

type Props = {
  corridor: LiveCorridor | null;
  placed: Placed[];
  bounds: Bounds;
  km: number;
  onKm: (km: number) => void;
  onOpen: (findingId: string) => void;
  selectedId?: string | null;
  compact?: boolean;
  /** Initial window width in km; the whole corridor when omitted. */
  initialSpan?: number;
};

const ZOOM_STEP = 1.6;

export function CorridorTimeline({corridor, placed, bounds, km, onKm, onOpen, selectedId, compact, initialSpan}: Props) {
  const [view, setView] = useState<View>(() => (initialSpan ? centreOn(km, initialSpan, bounds) : fit(bounds)));
  const lanes = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{x: number; view: View; moved: boolean; mode: 'pan' | 'scrub' | 'mini'} | null>(null);

  useEffect(() => setView(v => follow(clampView(v, bounds), km, bounds)), [km, bounds.a, bounds.b]); // eslint-disable-line react-hooks/exhaustive-deps

  const fracAt = (clientX: number) => {
    const r = lanes.current?.getBoundingClientRect();
    return r && r.width ? (clientX - r.left) / r.width : 0;
  };

  // Wheel must be non-passive to stop the page zooming/scrolling while the timeline zooms or pans.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setView(v => zoomAt(v, Math.exp(-e.deltaY * 0.002), kmAt(v, fracAt(e.clientX)), bounds));
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const d = e.shiftKey ? e.deltaY : e.deltaX;
        setView(v => panBy(v, (d / (lanes.current?.clientWidth || 800)) * (v.hi - v.lo), bounds));
      }
    };
    el.addEventListener('wheel', onWheel, {passive: false});
    return () => el.removeEventListener('wheel', onWheel);
  }, [bounds.a, bounds.b]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (mode: 'pan' | 'scrub') => (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = {x: e.clientX, view, moved: false, mode};
    if (mode === 'scrub') onKm(kmAt(view, fracAt(e.clientX)));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    if (d.mode === 'scrub') onKm(kmAt(d.view, fracAt(e.clientX)));
    else if (d.mode === 'pan' && d.moved) {
      const w = lanes.current?.clientWidth || 800;
      setView(panBy(d.view, -((e.clientX - d.x) / w) * (d.view.hi - d.view.lo), bounds));
    }
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d && d.mode === 'pan' && !d.moved) onKm(kmAt(view, fracAt(e.clientX)));
  };

  // Overview bar: drag the window, or click to centre it.
  const mini = useRef<HTMLDivElement>(null);
  const miniKm = (clientX: number) => {
    const r = mini.current?.getBoundingClientRect();
    return r && r.width ? bounds.a + Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (bounds.b - bounds.a) : bounds.a;
  };
  const miniDown = (e: PointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = {x: e.clientX, view, moved: false, mode: 'mini'};
    setView(v => centreOn(miniKm(e.clientX), v.hi - v.lo, bounds));
  };
  const miniMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.mode === 'mini') setView(v => centreOn(miniKm(e.clientX), v.hi - v.lo, bounds));
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 1 : 0.1;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); onKm(Math.max(bounds.a, Math.min(bounds.b, +(km + (k === 'ArrowRight' ? step : -step)).toFixed(3)))); }
    else if (k === '+' || k === '=') { e.preventDefault(); setView(v => zoomAt(v, ZOOM_STEP, km, bounds)); }
    else if (k === '-' || k === '_') { e.preventDefault(); setView(v => zoomAt(v, 1 / ZOOM_STEP, km, bounds)); }
    else if (k === '0') { e.preventDefault(); setView(fit(bounds)); }
    else if (k === 'Home') { e.preventDefault(); onKm(bounds.a); }
    else if (k === 'End') { e.preventDefault(); onKm(bounds.b); }
  };

  const pct = (x: number) => Math.max(0, Math.min(100, fracOf(view, x) * 100));
  const vis = (x: number, y: number) => y >= view.lo && x <= view.hi;
  const band = (x: number, y: number) => ({left: `${pct(x)}%`, width: `max(8px, ${pct(y) - pct(x)}%)`});
  const rows = packBands(placed.filter(p => vis(p.from, p.to)), view);
  const nRows = Math.max(1, ...rows.map(r => r.row + 1));
  const tcs = corridor?.tracks.find(t => t.id === 'tcs')?.segments ?? [];
  const pav = corridor?.tracks.find(t => t.id === 'pavement')?.segments ?? [];
  const pts = corridor?.points ?? [];
  const cited = new Set(placed.map(p => tcsIdOf(p)).filter(Boolean));
  const miniPct = (x: number) => ((x - bounds.a) / (bounds.b - bounds.a)) * 100;
  const playheadIn = km >= view.lo && km <= view.hi;

  return (
    <div className="hy-tl" data-compact={compact ? 'true' : undefined}>
      <div className="hy-tl__bar">
        <div className="hy-tl__tools" role="group" aria-label="Timeline zoom">
          <button type="button" onClick={() => setView(v => zoomAt(v, 1 / ZOOM_STEP, km, bounds))} aria-label="Zoom out" title="Zoom out (−)">−</button>
          <button type="button" onClick={() => setView(v => zoomAt(v, ZOOM_STEP, km, bounds))} aria-label="Zoom in" title="Zoom in (+)">+</button>
          <button type="button" onClick={() => setView(fit(bounds))} title="Fit the whole corridor (0)">Fit</button>
          <button type="button" onClick={() => setView(centreOn(km, 3, bounds))} title="3 km around the playhead">3 km</button>
        </div>
        <span className="hy-tl__span" aria-live="polite">Showing {fmt(view.lo)} to {fmt(view.hi)} · {spanLabel(view)}</span>
        {!compact ? <span className="hy-tl__help">Ctrl + scroll to zoom · drag tracks to pan · drag the blue handle or the ruler to move the playhead</span> : null}
      </div>

      <div className="hy-tl__mini" ref={mini} onPointerDown={miniDown} onPointerMove={miniMove} onPointerUp={() => { drag.current = null; }}
        role="scrollbar" aria-orientation="horizontal" aria-label="Corridor overview" aria-controls="hy-tl-lanes"
        aria-valuemin={bounds.a} aria-valuemax={bounds.b} aria-valuenow={(view.lo + view.hi) / 2}>
        {placed.map(p => <i key={p.finding.id} className="hy-tl__mtick" data-k={statusWord(p.finding.state).kind} style={{left: `${miniPct(p.from)}%`, width: `max(2px, ${miniPct(p.to) - miniPct(p.from)}%)`}} />)}
        <i className="hy-tl__mhead" style={{left: `${miniPct(km)}%`}} />
        <span className="hy-tl__win" style={{left: `${miniPct(view.lo)}%`, width: `${miniPct(view.hi) - miniPct(view.lo)}%`}} />
      </div>

      <div className="hy-tl__body" ref={body} id="hy-tl-lanes" role="slider" tabIndex={0} aria-label="Chainage playhead"
        aria-valuemin={bounds.a} aria-valuemax={bounds.b} aria-valuenow={km} aria-valuetext={`Km ${fmt(km)}`} onKeyDown={keys}>
        <div className="hy-tl__row hy-tl__row--ruler" onPointerDown={down('scrub')} onPointerMove={move} onPointerUp={up}>
          <span className="hy-tl__lab">Km</span>
          <div className="hy-tl__lane" ref={lanes}>{ticks(view).filter(t => pct(t) > 2.5 && pct(t) < 97.5).map(t => <span key={t} className="hy-tl__tick" style={{left: `${pct(t)}%`}}>{fmt(t)}</span>)}</div>
        </div>
        <div className="hy-tl__tracks" onPointerDown={down('pan')} onPointerMove={move} onPointerUp={up}>
          <div className="hy-tl__row" style={{height: 10 + nRows * 30}}>
            <span className="hy-tl__lab">Findings</span>
            <div className="hy-tl__lane">
              {rows.map(({p, row}) => {
                const s = statusWord(p.finding.state);
                const label = `${s.word} · ${p.finding.rule_id}${tcsIdOf(p) ? ` · ${tcsIdOf(p)}` : ''}`;
                return (
                  <button key={p.finding.id} type="button" className="hy-w8__band" data-k={s.kind} data-sel={selectedId === p.finding.id ? 'true' : undefined}
                    style={{...band(p.from, p.to), top: 5 + row * 30}} aria-label={`${label} at Km ${fmt(p.from)}${p.to > p.from ? ` to ${fmt(p.to)}` : ''}. Open finding.`}
                    title={`${label} · Km ${fmt(p.from)}${p.to > p.from ? `–${fmt(p.to)}` : ''}`} onClick={() => onOpen(p.finding.id)}>
                    <Icon name={s.kind} /><span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="hy-tl__row">
            <span className="hy-tl__lab">Cross-sections</span>
            <div className="hy-tl__lane">
              {corridor ? tcs.filter(s => vis(s.from, s.to)).map(s => (
                <span key={s.from} className="hy-w8__seg" data-hl={cited.has(s.label) ? 'true' : undefined} style={band(s.from, s.to)} title={`${s.label} · ${fmt(s.from)}–${fmt(s.to)} · p.${s.page}`}>
                  {pct(s.to) - pct(s.from) > 6 ? s.label : ''}
                </span>
              )) : <span className="hy-w8__ph">Placeholder: TCS track needs corridor.json</span>}
            </div>
          </div>
          {!compact ? (
            <div className="hy-tl__row">
              <span className="hy-tl__lab">Pavement rebuilt</span>
              <div className="hy-tl__lane">
                {corridor ? pav.filter(s => vis(s.from, s.to)).map(s => (
                  <span key={s.from} className="hy-w8__seg hy-w8__seg--pav" data-rigid={s.label.startsWith('Rigid') ? 'true' : undefined} style={band(s.from, s.to)} title={`${s.label} · ${fmt(s.from)}–${fmt(s.to)} · p.${s.page}`}>
                    {pct(s.to) - pct(s.from) > 8 ? s.label.split(' ')[0] : ''}
                  </span>
                )) : <span className="hy-w8__ph">Placeholder</span>}
              </div>
            </div>
          ) : null}
          <div className="hy-tl__row">
            <span className="hy-tl__lab">Structures</span>
            <div className="hy-tl__lane">{pts.filter(p => p.track === 'structures' && vis(p.km, p.km)).map(p => <i key={`s${p.km}${p.label}`} className="hy-w8__pt" style={{left: `${pct(p.km)}%`}} title={`${p.label} · ${fmt(p.km)} · p.${p.page}`} />)}</div>
          </div>
          {!compact ? (
            <div className="hy-tl__row">
              <span className="hy-tl__lab">Junctions</span>
              <div className="hy-tl__lane">{pts.filter(p => p.track === 'junctions' && vis(p.km, p.km)).map(p => <i key={`j${p.km}${p.label}`} className="hy-w8__pt hy-w8__pt--j" style={{left: `${pct(p.km)}%`}} title={`${p.label} · ${fmt(p.km)} · p.${p.page}`} />)}</div>
            </div>
          ) : null}
        </div>
        {playheadIn ? (
          <div className="hy-tl__head" style={{left: `calc(var(--tl-lab) + (100% - var(--tl-lab) - 16px) * ${pct(km) / 100})`}}>
            <span className="hy-tl__knob" title="Drag the playhead" aria-hidden="true"
              onPointerDown={e => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = {x: e.clientX, view, moved: false, mode: 'scrub'}; }}
              onPointerMove={move} onPointerUp={() => { drag.current = null; }} />
            <span className="hy-tl__flag" aria-hidden="true">Km {fmt(km)}</span>
          </div>
        ) : (
          <button type="button" className="hy-tl__off" data-side={km < view.lo ? 'left' : 'right'} onClick={() => setView(v => centreOn(km, v.hi - v.lo, bounds))}
            title="Bring the playhead into view">{km < view.lo ? '◀ ' : ''}Playhead at Km {fmt(km)}{km > view.hi ? ' ▶' : ''}</button>
        )}
      </div>
    </div>
  );
}

function tcsIdOf(p: Placed): string | null {
  try {
    const j = JSON.parse(p.basis.evidence.raw_value ?? '');
    return typeof j?.tcs_id === 'string' ? j.tcs_id : null;
  } catch {
    return null;
  }
}

/** Rows for bands so overlaps never hide each other; a band's minimum on-screen width counts as its extent. */
function packBands(placed: Placed[], v: View): {p: Placed; row: number}[] {
  const minKm = (v.hi - v.lo) * 0.12;
  const ends: number[] = [];
  return placed.map(p => {
    const to = Math.max(p.to, p.from + minKm);
    let row = ends.findIndex(e => e <= p.from);
    if (row < 0) { row = ends.length; ends.push(to); } else ends[row] = to;
    return {p, row};
  });
}
