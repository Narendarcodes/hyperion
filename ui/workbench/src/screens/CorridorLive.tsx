import {useMemo, useRef, useState, type PointerEvent} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChip} from '../evidence/EvidenceChip';
import {checksAt, fmtKm, near, segAt, tcsFamily, type LiveCorridor, type LivePoint} from '../corridor/liveCorridor';

/**
 * Corridor v3 on real data (owner 5 Dec 2026: "it has to be real and working").
 * Reads public/data/corridor.json (scripts/extract_corridor.py over the project's Schedule B).
 * Tracks: TCS schedule, pavement reconstruction, structures, junctions, checks. Every item shows its page.
 * Checks are the PROPOSED TCS-schedule checks (TCS-C1..C6), computed deterministically, not approved rules.
 */
const WINDOWS = [{id: 'all', km: 0, label: 'Whole corridor'}, {id: '10', km: 10, label: '10 km'}, {id: '3', km: 3, label: '3 km'}] as const;
const STATE_WORD = {FAIL: 'Failed', REVIEW: 'Needs review', PASS: 'Passed'} as const;

export function CorridorLive({data}: {data: LiveCorridor}) {
  const {start_km: A, end_km: B} = data;
  const [km, setKm] = useState(() => data.checks.find(c => c.state !== 'PASS')?.km_from ?? A + (B - A) / 2);
  const [win, setWin] = useState<(typeof WINDOWS)[number]['id']>('all');
  const ref = useRef<HTMLDivElement>(null), ov = useRef<HTMLDivElement>(null);
  const w = WINDOWS.find(x => x.id === win)!.km || B - A;
  const lo = Math.max(A, Math.min(B - w, km - w / 2)), hi = lo + w;
  const x = (k: number) => `${((k - lo) / (hi - lo)) * 100}%`;
  const vis = (a: number, b: number) => b >= lo && a <= hi;
  const tcs = data.tracks.find(t => t.id === 'tcs')!, pav = data.tracks.find(t => t.id === 'pavement');
  const problems = data.checks.filter(c => c.state !== 'PASS');
  const doc = data.doc;
  const src = (page: number, cell?: string) => ({doc, page, cell, docId: data.doc_id ?? null});

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = ov.current?.getBoundingClientRect();
    if (!r) return;
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    setKm(Math.round((lo + f * (hi - lo)) * 1000) / 1000);
  };
  const ticks = useMemo(() => {
    // At most ~8 labels so chainages never run into each other (A29 UI fix).
    const step = [0.5, 1, 2, 5, 10, 20].find(st => w / st <= 8) ?? 20;
    const out: number[] = [];
    for (let k = Math.ceil(lo / step) * step; k <= hi; k += step) out.push(+k.toFixed(3));
    return out;
  }, [lo, hi, w]);

  const tcsHere = segAt(tcs.segments, km), pavHere = pav ? segAt(pav.segments, km) : undefined;
  const structHere = near(data.points, 'structures', km), juncHere = near(data.points, 'junctions', km);
  const checksHere = checksAt(data.checks, km);
  const dot = (p: LivePoint) => (
    <button key={`${p.track}-${p.km}-${p.label}`} type="button" className={`hy-cor__pt hy-cor__pt--${p.track}`} style={{left: x(p.km)}}
      title={`${p.label} · Km ${fmtKm(p.km)} · ${doc} p.${p.page}`} onClick={() => setKm(p.km)} />
  );

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <VStack gap={0.5}>
          <Heading level={1}>Corridor</Heading>
          <Text type="supporting" color="secondary">{data.project} · Km {fmtKm(A)} to {fmtKm(B)} ({(B - A).toFixed(3)} km) · read from {doc}</Text>
        </VStack>
        <SegmentedControl label="Zoom" size="sm" value={win} onChange={v => setWin(v as typeof win)}>
          {WINDOWS.map(o => <SegmentedControlItem key={o.id} value={o.id} label={o.label} />)}
        </SegmentedControl>
      </HStack>

      <div className="hy-cor__summary">
        <span><b>{data.counts.tcs_rows ?? tcs.segments.length}</b> cross-section rows</span>
        <span><b>{data.counts.structures ?? data.points.filter(p => p.track === 'structures').length}</b> structures</span>
        <span><b>{data.counts.junctions ?? data.points.filter(p => p.track === 'junctions').length}</b> junction rows</span>
        <span className={problems.length ? 'hy-cor__warn' : 'hy-cor__ok'}><b>{problems.length}</b> {problems.length === 1 ? 'thing' : 'things'} to review</span>
        {problems.map(c => (
          <button key={c.id + c.km_from} type="button" className="hy-cor__jump" onClick={() => { setKm(c.km_from); setWin('3'); }}>
            Go to Km {fmtKm(c.km_from)} · {c.title}
          </button>
        ))}
      </div>

      <Card padding={0}>
        <div className="hy-cor" ref={ref} onPointerDown={scrub} onPointerMove={scrub} role="slider" aria-label="Chainage cursor"
          aria-valuemin={A} aria-valuemax={B} aria-valuenow={km} aria-valuetext={`Km ${fmtKm(km)}`} tabIndex={0}
          onKeyDown={e => { if (e.key === 'ArrowRight') setKm(k => Math.min(B, +(k + 0.1).toFixed(3))); if (e.key === 'ArrowLeft') setKm(k => Math.max(A, +(k - 0.1).toFixed(3))); }}>
          <div className="hy-cor__axis">{ticks.map(t => <span key={t} style={{left: x(t)}}>{fmtKm(t)}</span>)}</div>
          <Row label="Cross-sections (TCS)">
            {tcs.segments.filter(s => vis(s.from, s.to)).map(s => (
              <span key={s.from} className="hy-cor__seg" data-f={tcsFamily(s.label)} style={{left: x(Math.max(s.from, lo)), width: `calc(${x(Math.min(s.to, hi))} - ${x(Math.max(s.from, lo))})`}}
                title={`${s.label} · ${fmtKm(s.from)}-${fmtKm(s.to)} · p.${s.page}`}>{(s.to - s.from) / (hi - lo) > 0.06 ? s.label : ''}</span>
            ))}
          </Row>
          {pav ? (
            <Row label="Pavement rebuilt">
              {pav.segments.filter(s => vis(s.from, s.to)).map(s => (
                <span key={s.from} className={`hy-cor__seg hy-cor__seg--pav${s.label.startsWith('Rigid') ? ' is-rigid' : ''}`} style={{left: x(Math.max(s.from, lo)), width: `calc(${x(Math.min(s.to, hi))} - ${x(Math.max(s.from, lo))})`}}
                  title={`${s.label} · ${fmtKm(s.from)}-${fmtKm(s.to)} · p.${s.page}`}>{(s.to - s.from) / (hi - lo) > 0.08 ? s.label.split(' ')[0] : ''}</span>
              ))}
            </Row>
          ) : null}
          <Row label="Structures">{data.points.filter(p => p.track === 'structures' && vis(p.km, p.km)).map(dot)}</Row>
          <Row label="Junctions">{data.points.filter(p => p.track === 'junctions' && vis(p.km, p.km)).map(dot)}</Row>
          <Row label="Checks">
            {data.checks.filter(c => c.id !== 'TCS-C5' && vis(c.km_from, c.km_to)).map(c => (
              <span key={c.id + c.km_from} className="hy-cor__chk" data-state={c.state} title={`${STATE_WORD[c.state]}: ${c.title}`}
                style={{left: x(Math.max(c.km_from, lo)), width: `max(6px, calc(${x(Math.min(c.km_to, hi))} - ${x(Math.max(c.km_from, lo))}))`}} />
            ))}
          </Row>
          <div className="hy-cor__ov" ref={ov}><div className="hy-cor__cursor" style={{left: x(km)}}><span>Km {fmtKm(km)}</span></div></div>
        </div>
      </Card>

      <Card padding={3}>
        <VStack gap={2}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text weight="semibold">At Km {fmtKm(km)}, what the schedule says</Text>
            {checksHere.map(c => <span key={c.id} className="hy-status" data-state={c.state}>{STATE_WORD[c.state]} · {c.title}</span>)}
          </HStack>
          <table className="hy-cor__table">
            <tbody>
              <tr><th>Cross-section</th><td>{tcsHere ? `${tcsHere.label} · ${fmtKm(tcsHere.from)} to ${fmtKm(tcsHere.to)}` : 'None listed here'}</td><td>{tcsHere ? <EvidenceChip source={src(tcsHere.page, 'TCS schedule')} /> : null}</td></tr>
              <tr><th>Pavement</th><td>{pavHere ? `${pavHere.label} reconstruction · ${fmtKm(pavHere.from)} to ${fmtKm(pavHere.to)}` : 'Not in the reconstruction list'}</td><td>{pavHere ? <EvidenceChip source={src(pavHere.page, '5.4')} /> : null}</td></tr>
              <tr><th>Structures ±150 m</th><td>{structHere.length ? structHere.slice(0, 3).map(s => `${s.label} at ${fmtKm(s.km)}`).join(' · ') : 'None'}</td><td>{structHere[0] ? <EvidenceChip source={src(structHere[0].page)} /> : null}</td></tr>
              <tr><th>Junctions ±150 m</th><td>{juncHere.length ? juncHere.slice(0, 2).map(j => `${j.label} at ${fmtKm(j.km)}`).join(' · ') : 'None'}</td><td>{juncHere[0] ? <EvidenceChip source={src(juncHere[0].page)} /> : null}</td></tr>
              {checksHere.map(c => (
                <tr key={c.id}><th>{c.id}</th><td>{c.message}</td><td><span style={{display: 'inline-flex', gap: 4, flexWrap: 'wrap'}}>{c.sources.map(s => <EvidenceChip key={s.page} source={src(s.page)} />)}</span></td></tr>
              ))}
            </tbody>
          </table>
          <Text type="supporting" color="secondary">Checks here are proposed TCS-schedule checks, computed from the schedule's own tables. Nothing is final until a reviewer signs off.</Text>
        </VStack>
      </Card>
    </VStack>
  );
}

function Row({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <div className="hy-cor__row">
      <div className="hy-cor__lab">{label}</div>
      <div className="hy-cor__lane">{children}</div>
    </div>
  );
}
