import {useMemo} from 'react';
import {useSnapshot} from '../data/useSnapshot';
import {StatusMark} from '../review/StatusMark';
import {recordedRun} from '../review/reviewRun';
import '../review/w4.css';
import '../review/w1.css';
import '../review/w7.css';

/** W7 Review run: the last exported run as a timeline with real counts. Not live (no sidecar event stream yet). */
export function ReviewRunW7({projectId}: {projectId: string}) {
  const {snapshot, loaded} = useSnapshot();
  const run = useMemo(() => (snapshot ? recordedRun(snapshot) : null), [snapshot]);
  if (loaded && !run) return <div className="hy-w4 hy-w1"><h2>Review run</h2><p className="hy-w1__muted">No review run is exported for this project yet.</p></div>;
  if (!run) return null;
  return (
    <div className="hy-w4 hy-w1 hy-w7">
      <header className="hy-w1__head">
        <div>
          <p className="hy-w1__eyebrow">{run.project || projectId} · DPR review</p>
          <h2>Review run</h2>
          <p className="hy-w1__muted">Recorded run from the last export. Live streaming and Stop are not built yet: the sidecar does not stream run events.</p>
        </div>
      </header>
      <ol className="hy-w7__line">
        <li>
          <span className="hy-w7__dot" aria-hidden="true" />
          <div>
            <p className="hy-w7__step">Extraction</p>
            <p className="hy-w1__muted">{run.extraction.length ? run.extraction.map(e => `${e.engine} (${e.mode}): ${e.n} pages, ${e.status}`).join('; ') : 'No extraction runs in the export.'}</p>
          </div>
        </li>
        {run.steps.map(s => (
          <li key={s.id}>
            <span className="hy-w7__dot" aria-hidden="true" />
            <div>
              <p className="hy-w7__step"><span className="hy-mono">{s.id}</span> {s.label}</p>
              <p className="hy-w7__counts">
                {Object.entries(s.counts).map(([st, n]) => <span key={st}><StatusMark state={st} /> <span className="hy-mono">{n}</span></span>)}
              </p>
              <p className="hy-w1__muted">{s.detail}: {s.docs.join(', ')}</p>
            </div>
          </li>
        ))}
        <li>
          <span className="hy-w7__dot" aria-hidden="true" />
          <div>
            <p className="hy-w7__step">Lineage check</p>
            <p className="hy-w1__muted">{run.lineageViolations === 0 ? 'Every finding links document, page, value and rule.' : `${run.lineageViolations} finding(s) with broken lineage.`}</p>
          </div>
        </li>
      </ol>
      <p className="hy-w7__total" role="status">
        Steps add up to <span className="hy-mono">{run.total}</span> checks{run.adds ? '' : ' (does not match the export summary)'}:
        {' '}{Object.entries(run.byState).map(([k, v]) => `${v} ${k}`).join(', ')}.
      </p>
    </div>
  );
}
