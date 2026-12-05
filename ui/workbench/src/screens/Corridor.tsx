import {useEffect, useMemo, useRef, useState, type PointerEvent} from 'react';
import {CorridorLive} from './CorridorLive';
import {CORRIDOR_URL, parseCorridor, type LiveCorridor} from '../corridor/liveCorridor';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {Slider} from '@astryxdesign/core/Slider';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChip, SampleLabel} from '../evidence/EvidenceChip';
import {SEVERITY_VARIANT} from '../evidence/severity';
import {hrefFor} from '../routes';
import {CORRIDOR_LENGTH_KM, SAMPLE_FINDING_MARKS, SAMPLE_TRACKS, faultBands, formatKm, segmentAt} from '../corridor/sampleCorridor';

/**
 * Corridor read-only v1 (UI-PLAN build-order step 6, slice 6).
 * STATIC PLACEHOLDER DATA ONLY, labelled Sample / UNVERIFIED. Fault bands come from a
 * PROPOSED (not approved) TCS-schedule comparison computed in the browser.
 */
const pct = (km: number) => `${(km / CORRIDOR_LENGTH_KM) * 100}%`;

export function Corridor({projectId}: {projectId: string}) {
  const live = useLiveCorridor();
  if (live) return <CorridorLive data={live} />;
  return <SampleCorridor projectId={projectId} />;
}

/** Real corridor when public/data/corridor.json exists (see scripts/extract_corridor.py); otherwise the labelled sample. */
function useLiveCorridor(): LiveCorridor | null {
  const [c, setC] = useState<LiveCorridor | null>(null);
  useEffect(() => {
    let on = true;
    fetch(CORRIDOR_URL, {cache: 'no-store'}).then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => on && setC(parseCorridor(j)));
    return () => { on = false; };
  }, []);
  return c;
}

function SampleCorridor({projectId}: {projectId: string}) {
  const [km, setKm] = useState(9.1);
  const faults = useMemo(() => faultBands(SAMPLE_TRACKS), []);
  const lanesRef = useRef<HTMLDivElement>(null);
  const deskHref = hrefFor({kind: 'project', projectId, screen: 'review-desk'});
  const inFault = faults.filter(f => km >= f.from && km < f.to);

  // Click or drag on the tracks moves the km cursor.
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = lanesRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    setKm(Math.round((x / r.width) * CORRIDOR_LENGTH_KM * 10) / 10);
  };

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Corridor</Heading>
        <SampleLabel what="Every chainage, track and fault on this screen" />
      </HStack>
      <Banner
        status="warning"
        title="Sample / UNVERIFIED corridor"
        description="Abstract sample chainage Km 0-20, not a real highway. Fault bands come from a proposed TCS-schedule comparison (not an approved check)."
        collapsible={false}
      />

      <Card padding={3}>
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center">
            <Text weight="semibold">Minimap</Text>
            <Text type="supporting" color="secondary" hasTabularNumbers>{formatKm(km)} (sample)</Text>
          </HStack>
          <div className="hy-minimap" aria-hidden="true">
            {faults.map((f, i) => <span key={i} className="hy-band" style={{left: pct(f.from), width: pct(f.to - f.from)}} />)}
            {SAMPLE_FINDING_MARKS.map(m => <i key={m.id} data-s={m.severity} style={{left: pct(m.km)}} />)}
            <b style={{left: pct(km)}} />
          </div>
          <Slider label="Km cursor (sample chainage)" isLabelHidden min={0} max={CORRIDOR_LENGTH_KM} step={0.1} value={km} onChange={(v: number) => setKm(v)} formatValue={formatKm} />
        </VStack>
      </Card>

      <Card padding={3}>
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
            <Text weight="semibold">Chainage tracks</Text>
            <HStack gap={2} vAlign="center">
              <span className="hy-legend hy-legend--band" /> <Text type="supporting" color="secondary">Disagreement with TCS (proposed check)</Text>
            </HStack>
          </HStack>
          <div className="hy-tracks">
            <div className="hy-track-labels">
              {SAMPLE_TRACKS.map(t => <div key={t.id}>{t.label}</div>)}
              <div>Findings</div>
            </div>
            <div className="hy-lanes" ref={lanesRef} onPointerDown={scrub} onPointerMove={scrub} role="presentation">
              {faults.map((f, i) => <span key={i} className="hy-band" title={`${formatKm(f.from)} to ${formatKm(f.to)}: ${f.track} missing (sample, proposed check)`} style={{left: pct(f.from), width: pct(f.to - f.from)}} />)}
              {SAMPLE_TRACKS.map(t => (
                <div key={t.id} className="hy-lane">
                  {t.segments.map((s, i) => (
                    <span key={i} className="hy-seg" data-track={t.id} style={{left: pct(s.from), width: pct(Math.max(s.to - s.from, 0.15))}} title={`${s.label} · ${formatKm(s.from)} to ${formatKm(s.to)}`}>
                      {s.to - s.from > 2.5 ? s.label : ''}
                    </span>
                  ))}
                </div>
              ))}
              <div className="hy-lane">
                {SAMPLE_FINDING_MARKS.map(m => <i key={m.id} className="hy-mark" data-s={m.severity} style={{left: pct(m.km)}} title={`${m.id} ${m.severity} at ${formatKm(m.km)} (sample)`} />)}
              </div>
              <b className="hy-cursor" style={{left: pct(km)}} />
            </div>
          </div>
          <div className="hy-axis">
            {[0, 5, 10, 15, 20].map(k => <span key={k} style={{left: pct(k)}}>{k}</span>)}
          </div>
        </VStack>
      </Card>

      <Card padding={3}>
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center" wrap="wrap">
            <Text weight="semibold">What each document says at {formatKm(km)}</Text>
            {inFault.length ? <Badge label={`Disagreement: ${inFault.map(f => f.track).join(', ')} (proposed check)`} variant="warning" /> : <Badge label="No disagreement (sample)" variant="neutral" />}
          </HStack>
          <table className="hy-matrix">
            <thead>
              <tr><th scope="col">Track</th><th scope="col">Document</th><th scope="col">Says</th><th scope="col">Source</th><th scope="col" /></tr>
            </thead>
            <tbody>
              {SAMPLE_TRACKS.map(t => {
                const s = segmentAt(t, km);
                return (
                  <tr key={t.id}>
                    <th scope="row">{t.label}</th>
                    <td>{t.doc}</td>
                    <td>{s ? <Badge label={`Present · ${s.label}`} variant="success" /> : t.id === 'structures' ? <Badge label="None at this km" variant="neutral" /> : <Badge label="Missing" variant="error" />}</td>
                    <td>{s ? <EvidenceChip source={{doc: t.doc, page: s.page, isSample: true}} /> : <Text type="supporting" color="secondary">—</Text>}</td>
                    <td>{s ? <Link href={deskHref}>Open page</Link> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {SAMPLE_FINDING_MARKS.filter(m => Math.abs(m.km - km) < 0.5).map(m => (
            <HStack key={m.id} gap={2} vAlign="center">
              <Badge label={m.severity} variant={SEVERITY_VARIANT[m.severity]} />
              <Text type="supporting">Sample finding {m.id} near {formatKm(m.km)}</Text>
              <Link href={deskHref}>Review</Link>
            </HStack>
          ))}
        </VStack>
      </Card>
    </VStack>
  );
}
