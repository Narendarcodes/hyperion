/**
 * W8 Corridor brief for the reviewing officer (wireframes/doc.md W8; owner 6 Dec 09:45 IST: required).
 * Chainage is the shared index: findings from hyperion-workbench.json are plotted at the chainage their own
 * evidence states (src/corridor/brief.ts), over the Schedule B tracks from corridor.json. A Km cursor drives
 * "At Km X, what each document says". Clicking a finding opens W4 (FindingDecision). Every value carries an
 * evidence chip that opens its PDF page. Status is icon + word. Missing inputs are labelled placeholders.
 */
import {useMemo, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {EvidenceChip} from '../evidence/EvidenceChip';
import type {Snapshot, SnapshotFinding} from '../data/lineage';
import type {LiveCorridor} from '../corridor/liveCorridor';
import {chipsFor, corridorDocId, defaultKm, extent, fmt, packRows, placeFindings, shortDoc, statusWord, tally, whatDocsSay, type Placed} from '../corridor/brief';
import {useReviewLog} from '../review/useReviewLog';
import {currentState, decisionLabel} from '../review/decisions';
import {Icon} from '../review/StatusMark';
import {FindingDecision} from './FindingDecision';
import '../review/w8.css';

const ZOOMS = [{id: 'all', km: 0, label: 'Whole'}, {id: '10', km: 10, label: '10 km'}, {id: '3', km: 3, label: '3 km'}] as const;
type Zoom = (typeof ZOOMS)[number]['id'];

export function Status({state}: {state: string}) {
  const s = statusWord(state);
  return <span className="hy-w8-st" data-k={s.kind}><Icon name={s.kind} />{s.word}</span>;
}

function Chips({sources}: {sources: ReturnType<typeof chipsFor>}) {
  if (!sources.length) return <span className="hy-w8__none">No source page</span>;
  return <span className="hy-w8__chips">{sources.map((s, i) => <EvidenceChip key={`${s.doc}-${s.page}-${i}`} source={s} />)}</span>;
}

export function CorridorW8({snapshot, corridor}: {snapshot: Snapshot | null; corridor: LiveCorridor | null}) {
  const {placed, unplaced} = useMemo(() => placeFindings(snapshot), [snapshot]);
  const ext = extent(corridor, placed);
  const [km, setKm] = useState(() => defaultKm(corridor, placed));
  const [zoom, setZoom] = useState<Zoom>('all');
  const [open, setOpen] = useState<string | null>(null);
  const review = useReviewLog(snapshot?.project ?? null);
  const lane = useRef<HTMLDivElement>(null);
  const doc = corridor ? corridorDocId(corridor, snapshot) : {docId: null, stale: false};

  const sel = open && snapshot ? snapshot.findings.find(f => f.id === open) ?? null : null;
  if (sel && snapshot) {
    return <FindingDecision findings={snapshot.findings} finding={sel} entries={review.log.get(sel.id)} status={review.status}
      reviewer={review.reviewer} save={review.save} onBack={() => setOpen(null)} />;
  }

  if (!ext) {
    return (
      <section className="hy-w8">
        <h1>Corridor brief</h1>
        <p className="hy-w8__placeholder"><b>Placeholder.</b> No corridor data and no finding with a chainage on this machine. Load <code>public/data/corridor.json</code> (scripts/extract_corridor.py over Schedule B) and <code>public/data/hyperion-workbench.json</code>.</p>
      </section>
    );
  }

  const {a: A, b: B} = ext;
  const w = ZOOMS.find(z => z.id === zoom)!.km || B - A;
  const lo = Math.max(A, Math.min(B - w, km - w / 2)), hi = Math.min(B, lo + w);
  const pct = (k: number) => ((Math.max(lo, Math.min(hi, k)) - lo) / (hi - lo)) * 100;
  const vis = (x: number, y: number) => y >= lo && x <= hi;
  const t = tally(placed);
  const rows = packRows(placed, (B - A) / 60);
  const lanes = Math.max(1, ...rows.map(r => r + 1));
  const {rows: says, here} = whatDocsSay(corridor, placed, km, doc.docId);
  const step = [0.5, 1, 2, 5, 10, 20].find(s => w / s <= 8) ?? 20;
  const ticks: number[] = [];
  for (let k = Math.ceil(lo / step) * step; k <= hi + 1e-9; k += step) ticks.push(+k.toFixed(3));
  const tcs = corridor?.tracks.find(x => x.id === 'tcs')?.segments ?? [];
  const pav = corridor?.tracks.find(x => x.id === 'pavement')?.segments ?? [];
  const pts = corridor?.points ?? [];
  const cited = new Set(placed.map(tcsId).filter((x): x is string => !!x));
  const failedElsewhere = unplaced.filter(f => statusWord(f.state).kind !== 'pass');
  const passedElsewhere = unplaced.length - failedElsewhere.length;

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = lane.current?.getBoundingClientRect();
    if (!r) return;
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    setKm(Math.round((lo + f * (hi - lo)) * 1000) / 1000);
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.shiftKey ? 1 : 0.1;
    if (e.key === 'ArrowRight') { e.preventDefault(); setKm(k => Math.min(B, +(k + d).toFixed(3))); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setKm(k => Math.max(A, +(k - d).toFixed(3))); }
  };
  const go = (p: Placed) => { setKm(p.from); if (zoom === 'all') setZoom('3'); };
  const band = (x: number, y: number) => ({left: `${pct(x)}%`, width: `max(8px, ${pct(y) - pct(x)}%)`});

  return (
    <section className="hy-w8" aria-labelledby="hy-w8-title">
      <header className="hy-w8__head">
        <div>
          <h1 id="hy-w8-title">Corridor brief</h1>
          <p className="hy-w8__sub">
            {corridor?.project ?? snapshot?.project ?? 'Project'} · Km {fmt(A)} to {fmt(B)} ({(B - A).toFixed(3)} km)
            {corridor ? <> · tracks read from {corridor.doc}</> : <> · extent from the findings only (placeholder: corridor.json not loaded)</>}
          </p>
          <p className="hy-w8__sub">For the reviewing officer. Machine-generated, pending officer review. Findings sit at the chainage their own source rows state; none is placed by inference.</p>
        </div>
        <div className="hy-w8__zoom" role="group" aria-label="Zoom">
          {ZOOMS.map(z => <button key={z.id} type="button" aria-pressed={zoom === z.id} onClick={() => setZoom(z.id)}>{z.label}</button>)}
        </div>
      </header>

      {doc.stale ? <p className="hy-w8__placeholder" role="note"><b>Check the corridor file.</b> corridor.json was extracted from a different Schedule B revision than the findings; regenerate it with scripts/extract_corridor.py and the current --doc-id.</p> : null}

      <p className="hy-w8__tally">
        <b>{placed.length}</b> findings on the corridor:
        <span className="hy-w8-st" data-k="fail"><Icon name="fail" />{t.fail} Failed</span>
        <span className="hy-w8-st" data-k="review"><Icon name="review" />{t.review} Needs review</span>
        <span className="hy-w8-st" data-k="pass"><Icon name="pass" />{t.pass} Passed</span>
        <span className="hy-w8__muted">· {unplaced.length} more are project-wide (no chainage in their source)</span>
      </p>

      <div className="hy-w8__strip" role="slider" tabIndex={0} aria-label="Chainage cursor" aria-valuemin={A} aria-valuemax={B} aria-valuenow={km}
        aria-valuetext={`Km ${fmt(km)}`} onKeyDown={keys} onPointerDown={scrub} onPointerMove={scrub}>
        <div className="hy-w8__row hy-w8__row--axis"><span className="hy-w8__lab">Km</span>
          <div className="hy-w8__lane" ref={lane}>{ticks.map(k => <span key={k} className="hy-w8__tick" style={{left: `${pct(k)}%`}}>{fmt(k)}</span>)}</div>
        </div>
        <div className="hy-w8__row hy-w8__row--findings" style={{height: 14 + lanes * 30}}><span className="hy-w8__lab">Findings</span>
          <div className="hy-w8__lane">
            {placed.map((p, i) => vis(p.from, p.to) ? (
              <button key={p.finding.id} type="button" className="hy-w8__band" data-k={statusWord(p.finding.state).kind} style={{...band(p.from, p.to), top: 7 + rows[i] * 30}}
                aria-label={`${statusWord(p.finding.state).word}: ${p.finding.rule_id} at Km ${fmt(p.from)}${p.to > p.from ? ` to ${fmt(p.to)}` : ''}. Open finding.`}
                title={`${p.finding.rule_id} · Km ${fmt(p.from)}${p.to > p.from ? `–${fmt(p.to)}` : ''} · ${p.basis.text}`}
                onClick={() => setOpen(p.finding.id)}>
                <Icon name={statusWord(p.finding.state).kind} /><span>{statusWord(p.finding.state).word} · {tcsLabel(p) ?? p.finding.rule_id}</span>
              </button>
            ) : null)}
          </div>
        </div>
        <div className="hy-w8__row"><span className="hy-w8__lab">Cross-sections</span>
          <div className="hy-w8__lane">
            {corridor ? tcs.filter(s => vis(s.from, s.to)).map(s => (
              <span key={s.from} className="hy-w8__seg" data-hl={cited.has(s.label) ? 'true' : undefined} style={band(s.from, s.to)} title={`${s.label} · ${fmt(s.from)}–${fmt(s.to)} · p.${s.page}`}>
                {(pct(s.to) - pct(s.from)) > 6 ? s.label : ''}
              </span>
            )) : <span className="hy-w8__ph">Placeholder: TCS track needs corridor.json</span>}
          </div>
        </div>
        <div className="hy-w8__row"><span className="hy-w8__lab">Pavement rebuilt</span>
          <div className="hy-w8__lane">
            {corridor ? pav.filter(s => vis(s.from, s.to)).map(s => (
              <span key={s.from} className="hy-w8__seg hy-w8__seg--pav" data-rigid={s.label.startsWith('Rigid') ? 'true' : undefined} style={band(s.from, s.to)} title={`${s.label} · ${fmt(s.from)}–${fmt(s.to)} · p.${s.page}`}>
                {(pct(s.to) - pct(s.from)) > 8 ? s.label.split(' ')[0] : ''}
              </span>
            )) : <span className="hy-w8__ph">Placeholder</span>}
          </div>
        </div>
        <div className="hy-w8__row"><span className="hy-w8__lab">Structures</span>
          <div className="hy-w8__lane">{pts.filter(p => p.track === 'structures' && vis(p.km, p.km)).map(p => <i key={`s${p.km}${p.label}`} className="hy-w8__pt" style={{left: `${pct(p.km)}%`}} title={`${p.label} · ${fmt(p.km)} · p.${p.page}`} />)}</div>
        </div>
        <div className="hy-w8__row"><span className="hy-w8__lab">Junctions</span>
          <div className="hy-w8__lane">{pts.filter(p => p.track === 'junctions' && vis(p.km, p.km)).map(p => <i key={`j${p.km}${p.label}`} className="hy-w8__pt hy-w8__pt--j" style={{left: `${pct(p.km)}%`}} title={`${p.label} · ${fmt(p.km)} · p.${p.page}`} />)}</div>
        </div>
        <div className="hy-w8__cursor" style={{left: `calc(150px + (100% - 166px) * ${pct(km) / 100})`}} aria-hidden="true"><span>Km {fmt(km)}</span></div>
      </div>
      <p className="hy-w8__hint">Drag or use the arrow keys to move the cursor (Shift moves 1 km). Click a finding to open it.</p>

      <div className="hy-w8__grid">
        <section className="hy-w8__card" aria-labelledby="hy-w8-at">
          <h2 id="hy-w8-at">At Km {fmt(km)}, what each document says</h2>
          <table className="hy-w8__table">
            <tbody>
              {says.map(r => (
                <tr key={r.what} data-ph={r.placeholder ? 'true' : undefined}><th scope="row">{r.what}</th><td>{r.says}</td><td><Chips sources={r.sources} /></td></tr>
              ))}
              {here.map(p => (
                <tr key={p.finding.id} className="hy-w8__finding-row">
                  <th scope="row"><Status state={p.finding.state} /> {p.finding.rule_id}</th>
                  <td>{p.finding.message}<br /><button type="button" className="hy-w8__open" onClick={() => setOpen(p.finding.id)}>Open finding</button></td>
                  <td><Chips sources={chipsFor(p.finding)} /></td>
                </tr>
              ))}
              {!here.length ? <tr><th scope="row">Findings</th><td>No finding at this chainage</td><td /></tr> : null}
            </tbody>
          </table>
        </section>

        <section className="hy-w8__card" aria-labelledby="hy-w8-list">
          <h2 id="hy-w8-list">Findings along the corridor</h2>
          <ol className="hy-w8__list">
            {placed.map(p => <FindingItem key={p.finding.id} p={p} decided={decisionText(review.log.get(p.finding.id))} onGo={() => go(p)} onOpen={() => setOpen(p.finding.id)} />)}
            {!placed.length ? <li className="hy-w8__placeholder">Placeholder: no finding in this export states a chainage.</li> : null}
          </ol>
        </section>
      </div>

      <section className="hy-w8__card" aria-labelledby="hy-w8-wide">
        <h2 id="hy-w8-wide">Project-wide findings (no chainage in their source)</h2>
        <p className="hy-w8__muted">These compare whole-report values (traffic, pavement, structure totals), so they are not drawn on the strip. {passedElsewhere} passed checks are counted, not listed.</p>
        <ul className="hy-w8__wide">
          {failedElsewhere.map(f => (
            <li key={f.id}>
              <button type="button" className="hy-w8__open" onClick={() => setOpen(f.id)}><Status state={f.state} /> {f.rule_id}</button>
              <span>{f.message}</span>
              <Chips sources={chipsFor(f).slice(0, 3)} />
            </li>
          ))}
        </ul>
      </section>
      <p className="hy-w8__muted">Map view (OSM with Km anchors): placeholder, planned after W1 to W6. Reviewer: {review.reviewer ?? 'Reviewing officer (demo)'} · decisions {review.status === 'online' ? 'saved to the local engine' : 'not saved: engine offline'}.</p>
    </section>
  );
}

function FindingItem({p, decided, onGo, onOpen}: {p: Placed; decided: string | null; onGo: () => void; onOpen: () => void}) {
  const f: SnapshotFinding = p.finding;
  return (
    <li className="hy-w8__item">
      <div className="hy-w8__item-head">
        <Status state={f.state} />
        <b>{f.rule_id}</b>
        <button type="button" className="hy-w8__km" onClick={onGo} aria-label={`Move cursor to Km ${fmt(p.from)}`}>Km {fmt(p.from)}{p.to > p.from ? ` to ${fmt(p.to)}` : ''}</button>
        {decided ? <span className="hy-w8__decided">{decided}</span> : null}
      </div>
      <p>{f.message}</p>
      <p className="hy-w8__muted">Chainage from {shortDoc(p.basis.evidence.document)} p.{p.basis.evidence.pdf_page_index + 1}: {p.basis.text}.</p>
      <div className="hy-w8__item-foot"><Chips sources={chipsFor(f)} /><button type="button" className="hy-w8__open" onClick={onOpen}>Open finding</button></div>
    </li>
  );
}

function tcsId(p: Placed): string | null {
  try {
    const j = JSON.parse(p.basis.evidence.raw_value ?? '');
    return typeof j?.tcs_id === 'string' ? j.tcs_id : null;
  } catch {
    return null;
  }
}

function tcsLabel(p: Placed): string | null {
  const id = tcsId(p);
  return id ? `${p.finding.rule_id} · ${id}` : null;
}

function decisionText(entries: Parameters<typeof currentState>[0]): string | null {
  const s = currentState(entries);
  return s.decision ? `Officer: ${decisionLabel(s.decision)}` : null;
}
