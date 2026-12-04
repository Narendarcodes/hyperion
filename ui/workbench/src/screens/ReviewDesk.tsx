import {useEffect, useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {TextArea} from '@astryxdesign/core/TextArea';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChips, SampleLabel, type EvidenceSource} from '../evidence/EvidenceChip';
import {LiveFindings} from '../data/LiveFindings';
import {useSnapshot} from '../data/useSnapshot';

/**
 * Review Desk skeleton (UI-PLAN build-order step 2, slice 2).
 * STATIC PLACEHOLDER DATA ONLY, labelled Sample / UNVERIFIED. No engine call, no persistence:
 * the officer decision lives in component state and is lost on reload.
 */
type Check = {id: string; label: string; state: 'open' | 'done'};
type Observation = {
  severity: 'Critical' | 'Major' | 'Minor';
  claim: string;
  sources: EvidenceSource[];
  rule: string;
  confidence: string;
};
type TrailStep = {kind: 'Extracted' | 'Rule' | 'Result' | 'Officer'; text: string; source?: EvidenceSource};

const S = (doc: string, page: number, cell?: string): EvidenceSource => ({doc, page, cell, isSample: true});

const CHECKS: Check[] = [
  {id: 'c1', label: 'Sample check 1', state: 'open'},
  {id: 'c2', label: 'Sample check 2', state: 'open'},
  {id: 'c3', label: 'Sample check 3', state: 'done'},
];
const DOCS = ['Sample volume A.pdf', 'Sample volume B.pdf', 'Sample drawings.pdf'];
const OBS: Observation = {
  severity: 'Major',
  claim: 'Sample claim: value X in document A differs from value Y in document B.',
  sources: [S('Sample volume A.pdf', 1, 'T1 r1c1'), S('Sample volume B.pdf', 2, 'T2 r2c2')],
  rule: 'Sample rule R-0 (placeholder, not a real clause)',
  confidence: '— (no model connected)',
};
const TRAIL: TrailStep[] = [
  {kind: 'Extracted', text: 'Sample value X', source: S('Sample volume A.pdf', 1, 'T1 r1c1')},
  {kind: 'Extracted', text: 'Sample value Y', source: S('Sample volume B.pdf', 2, 'T2 r2c2')},
  {kind: 'Rule', text: 'Sample rule R-0: X must equal Y'},
  {kind: 'Result', text: 'Mismatch (sample)'},
];

type Decision = 'Accepted' | 'Modified' | 'Rejected' | null;

export function ReviewDesk() {
  const [selected, setSelected] = useState('c1');
  const [decision, setDecision] = useState<Decision>(null);
  const [note, setNote] = useState('');
  const {snapshot} = useSnapshot();

  // Keyboard: A / M / R, ignored while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'a') setDecision('Accepted');
      else if (k === 'm') setDecision('Modified');
      else if (k === 'r') setDecision('Rejected');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Review Desk</Heading>
        <SampleLabel what="Every check, page and observation on this screen" />
      </HStack>
      {snapshot ? <LiveFindings snapshot={snapshot} /> : null}
      <Banner
        status="warning"
        title="Skeleton with Sample / UNVERIFIED placeholder data"
        description="Layout only. No document, rule, finding or decision here is real, and nothing is saved."
        collapsible={false}
      />
      <div style={{display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr) 340px', gap: 16, alignItems: 'start'}}>
        {/* Checklist + doc tree */}
        <Card padding={3}>
          <VStack gap={2}>
            <Text weight="semibold">Checklist</Text>
            {CHECKS.map(c => (
              <Button
                key={c.id}
                label={`${c.label}${c.state === 'done' ? ' ✓' : ''}`}
                variant={selected === c.id ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setSelected(c.id)}
              />
            ))}
            <Text weight="semibold">Documents</Text>
            {DOCS.map(d => (
              <Text key={d} type="supporting" color="secondary">▤ {d}</Text>
            ))}
          </VStack>
        </Card>

        {/* Source page */}
        <Card padding={3}>
          <VStack gap={2}>
            <VStack gap={1}>
              <Text weight="semibold">Source page</Text>
              <EvidenceChips sources={[OBS.sources[0]]} />
            </VStack>
            <div className="hy-page" aria-label="Sample source page placeholder">
              {Array.from({length: 12}, (_, i) => (
                <div key={i} className="hy-page-row" data-hl={i === 4 || i === 5 ? 'true' : undefined}>
                  {i === 4 || i === 5 ? 'Sample highlighted row (cited cell)' : 'Sample text row'}
                </div>
              ))}
            </div>
            <Text type="supporting" color="secondary">PDF rendering (pdf.js with bbox highlights) comes in a later slice.</Text>
          </VStack>
        </Card>

        {/* Observation card + evidence trail */}
        <VStack gap={3}>
          <Card padding={3}>
            <VStack gap={2}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Badge label={OBS.severity} variant="warning" />
                <Text type="supporting" color="secondary">machine-generated · pending review</Text>
              </HStack>
              <Text>{OBS.claim}</Text>
              <EvidenceChips sources={OBS.sources} />
              <Text type="supporting" color="secondary">Rule: {OBS.rule}</Text>
              <Text type="supporting" color="secondary">Confidence: {OBS.confidence}</Text>
              <HStack gap={1}>
                <Button label="Accept (A)" size="sm" variant={decision === 'Accepted' ? 'primary' : 'secondary'} onClick={() => setDecision('Accepted')} />
                <Button label="Modify (M)" size="sm" variant={decision === 'Modified' ? 'primary' : 'secondary'} onClick={() => setDecision('Modified')} />
                <Button label="Reject (R)" size="sm" variant={decision === 'Rejected' ? 'primary' : 'secondary'} onClick={() => setDecision('Rejected')} />
              </HStack>
              <TextArea label="Officer note" value={note} onChange={setNote} placeholder="Reason for the decision" />
            </VStack>
          </Card>
          <Card padding={3}>
            <VStack gap={2}>
              <Text weight="semibold">Evidence trail</Text>
              <ol className="hy-trail">
                {TRAIL.map((s, i) => (
                  <li key={i}>
                    <Text type="supporting" weight="semibold">{s.kind}</Text> <Text type="supporting">{s.text}</Text>{' '}
                    {s.source ? <EvidenceChips sources={[s.source]} /> : null}
                  </li>
                ))}
                <li>
                  <Text type="supporting" weight="semibold">Officer</Text>{' '}
                  <Text type="supporting">{decision ? `${decision} (not saved)` : 'Decision required'}</Text>
                </li>
              </ol>
            </VStack>
          </Card>
        </VStack>
      </div>
    </VStack>
  );
}
