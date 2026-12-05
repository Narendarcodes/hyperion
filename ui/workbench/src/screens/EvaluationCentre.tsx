import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {Step, Stepper} from '@astryxdesign/core/Stepper';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChips, SampleLabel} from '../evidence/EvidenceChip';
import {SEVERITY_VARIANT} from '../evidence/severity';
import {hrefFor} from '../routes';
import {useSnapshot} from '../data/useSnapshot';
import {AreaReview, useCorridor} from './AreaReview';
import {
  SAMPLE_CHECKS,
  SAMPLE_DOCS,
  SEVERITIES,
  countable,
  findSampleProject,
  sampleFindingsFor,
  type SampleFinding,
} from '../sample';

/**
 * Evaluation Centre (UI-PLAN build-order step 3, slice 3).
 * STATIC PLACEHOLDER DATA ONLY, labelled Sample / UNVERIFIED. Unsourced findings are shown
 * with an UNVERIFIED chip but excluded from every count (owner requirement 2).
 */
function ReadinessRing({value}: {value: number}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg className="hy-ring" width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`Readiness ${v}% (sample)`}>
      <circle cx="56" cy="56" r={r} className="hy-ring-track" />
      <circle cx="56" cy="56" r={r} className="hy-ring-value" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 56 56)" />
      <text x="56" y="62" textAnchor="middle" className="hy-ring-text">{v}%</text>
    </svg>
  );
}

type CellState = 'Finding' | 'Note' | 'Pass' | 'Not run';
const CELL_VARIANT: Record<CellState, 'error' | 'info' | 'success' | 'neutral'> = {
  Finding: 'error',
  Note: 'info',
  Pass: 'success',
  'Not run': 'neutral',
};

function cellState(findings: SampleFinding[], doc: string, check: string, i: number): CellState {
  const hits = findings.filter(f => f.doc === doc && f.check === check);
  if (hits.some(f => f.severity === 'Critical' || f.severity === 'Major')) return 'Finding';
  if (hits.length) return 'Note';
  // Deterministic sample pattern for cells with no finding.
  return i % 4 === 3 ? 'Not run' : 'Pass';
}

export function EvaluationCentre({projectId}: {projectId: string}) {
  // Real local data (findings snapshot and/or corridor checks) replaces the sample layout.
  const {snapshot} = useSnapshot();
  const corridor = useCorridor();
  if (snapshot || corridor) return <AreaReview snapshot={snapshot} corridorOverride={corridor} />;
  return <SampleEvaluationCentre projectId={projectId} />;
}

function SampleEvaluationCentre({projectId}: {projectId: string}) {
  const project = findSampleProject(projectId);
  const all = sampleFindingsFor(projectId);
  const counted = countable(all);
  const unsourced = all.length - counted.length;
  const pending = all.filter(f => f.status === 'Pending review');
  const firstDecisions = [...pending].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const registerHref = hrefFor({kind: 'project', projectId, screen: 'register'});
  const deskHref = hrefFor({kind: 'project', projectId, screen: 'review-desk'});

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Evaluation Centre</Heading>
        <SampleLabel what="Every number, chip and finding on this screen" />
      </HStack>
      <Banner
        status="warning"
        title="Sample / UNVERIFIED placeholder data"
        description={`Layout only. No document, check, finding or score here is real. ${unsourced} unsourced item(s) are shown as UNVERIFIED and not counted.`}
        collapsible={false}
      />

      <Grid columns={5} gap={3}>
        <Card padding={3}>
          <VStack gap={1} hAlign="center">
            <Text type="supporting" color="secondary">Readiness</Text>
            <ReadinessRing value={project?.readiness ?? 0} />
            <SampleLabel what="Sample readiness" />
          </VStack>
        </Card>
        {SEVERITIES.map(sev => (
          <Card key={sev} padding={3}>
            <VStack gap={1}>
              <HStack gap={2} vAlign="center">
                <Badge label={sev} variant={SEVERITY_VARIANT[sev]} />
              </HStack>
              <Text size="2xl" weight="semibold" hasTabularNumbers>{counted.filter(f => f.severity === sev).length}</Text>
              <Text type="supporting" color="secondary">sourced findings</Text>
              <SampleLabel what={`Sample ${sev} count`} />
            </VStack>
          </Card>
        ))}
      </Grid>

      <Card padding={3}>
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center">
            <Text weight="semibold">Review pipeline</Text>
            <SampleLabel what="Sample pipeline state" />
          </HStack>
          <Stepper activeStep={2} label="Review pipeline (sample)">
            <Step step={0} label="Ingest" description="Sample: 4 documents" />
            <Step step={1} label="Extract" description="Sample: tables and values" />
            <Step step={2} label="Validate" description="Sample: rules running" />
            <Step step={3} label="Cross-check" description="Sample: not started" />
          </Stepper>
        </VStack>
      </Card>

      <div style={{display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 16, alignItems: 'start'}}>
        <Card padding={3}>
          <VStack gap={2}>
            <HStack hAlign="between" vAlign="center">
              <Text weight="semibold">Coverage matrix</Text>
              <SampleLabel what="Sample coverage" />
            </HStack>
            <div className="hy-matrix-wrap">
              <table className="hy-matrix">
                <caption className="hy-visually-hidden">Documents by checks, sample status per cell</caption>
                <thead>
                  <tr>
                    <th scope="col">Document</th>
                    {SAMPLE_CHECKS.map(c => <th key={c} scope="col" title={c}>{c.replace('Sample check ', 'Check ')}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {SAMPLE_DOCS.map((d, di) => (
                    <tr key={d}>
                      <th scope="row">{d}</th>
                      {SAMPLE_CHECKS.map((c, ci) => {
                        const s = cellState(counted, d, c, di + ci);
                        return <td key={c}><Badge label={s} variant={CELL_VARIANT[s]} /></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Text type="supporting" color="secondary">Columns are sample checks. Finding = Critical/Major, Note = Minor/Advisory. Only sourced findings fill a cell.</Text>
          </VStack>
        </Card>

        <Card padding={3}>
          <VStack gap={2}>
            <HStack hAlign="between" vAlign="center">
              <Text weight="semibold">Needs your decision first</Text>
              <Link href={registerHref}>Open register</Link>
            </HStack>
            {firstDecisions.length === 0 ? <Text type="supporting" color="secondary">Nothing pending (sample).</Text> : null}
            {firstDecisions.map(f => (
              <div key={f.id} className={f.sources.length ? 'hy-decision' : 'hy-decision hy-unverified-block'}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Badge label={f.severity} variant={SEVERITY_VARIANT[f.severity]} />
                  <Text type="supporting" color="secondary">{f.id} · {f.check}</Text>
                </HStack>
                <Text><span className="hy-claim">{f.claim}</span></Text>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <EvidenceChips sources={f.sources} />
                  <Link href={deskHref}>Review</Link>
                </HStack>
              </div>
            ))}
          </VStack>
        </Card>
      </div>
    </VStack>
  );
}
