import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChips} from '../evidence/EvidenceChip';
import {extractionLabel, lineageSteps, toSource, type Snapshot} from './lineage';

const BADGE = {error: 'error', warning: 'warning', info: 'neutral'} as const;

/** Findings from the local snapshot with the full lineage chain. Read-only: decisions go through dpr_review. */
export function LiveFindings({snapshot}: {snapshot: Snapshot}) {
  const [sel, setSel] = useState(snapshot.findings[0]?.id);
  const f = snapshot.findings.find(x => x.id === sel);
  return (
    <VStack gap={3}>
      <Banner
        status={snapshot.summary.lineage_violations ? 'error' : 'info'}
        title={`Local snapshot · project ${snapshot.project} · ${snapshot.summary.findings} findings`}
        description={`Lineage violations: ${snapshot.summary.lineage_violations}. Machine-generated, pending officer review. Mock/replay extraction makes no hardware claim.`}
        collapsible={false}
      />
      <div style={{display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 420px', gap: 16, alignItems: 'start'}}>
        <Card padding={3}>
          <VStack gap={1}>
            {snapshot.findings.map(x => (
              <Button
                key={x.id}
                size="sm"
                variant={x.id === sel ? 'primary' : 'ghost'}
                label={`${x.rule_id} · ${x.state}${x.lineage_problem ? ' · UNVERIFIED' : ''}`}
                onClick={() => setSel(x.id)}
              />
            ))}
          </VStack>
        </Card>
        {f ? (
          <Card padding={3}>
            <VStack gap={2}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Badge label={f.state} variant={BADGE[f.severity]} />
                <Text type="supporting" color="secondary">{extractionLabel(f)} · review {f.review_status}</Text>
              </HStack>
              <Text>{f.message}</Text>
              <EvidenceChips sources={f.lineage_problem ? [] : f.evidence.map(toSource)} />
              <Text weight="semibold">Lineage</Text>
              <ol className="hy-trail" aria-label="Finding lineage">
                {lineageSteps(f).map((s, i) => (
                  <li key={i}>
                    <Text type="supporting" weight="semibold">{s.kind}</Text> <Text type="supporting">{s.text}</Text>{' '}
                    {s.source ? <EvidenceChips sources={[s.source]} /> : null}
                  </li>
                ))}
              </ol>
            </VStack>
          </Card>
        ) : null}
      </div>
    </VStack>
  );
}
