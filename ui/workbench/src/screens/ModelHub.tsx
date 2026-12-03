import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {UnverifiedChip} from '../evidence/EvidenceChip';

/**
 * Model Hub (UI-PLAN build-order step 8, slice 8).
 * The UI cannot read the engine's real config yet (no local API wired), so it reads nothing and
 * invents nothing: each role shows what project notes say is intended, marked UNVERIFIED
 * ("not read live"). It never reads or displays any key or provider config.
 */
type Role = {role: string; model: string; note: string};
const ROLES: Role[] = [
  {role: 'Reasoning', model: 'qwen3.5:4b via Ollama (local)', note: 'Per project notes; endpoint 127.0.0.1:11434 not queried.'},
  {role: 'Speech', model: 'SraVaani-1.0 (local)', note: 'Per project notes; weights are gated and must be downloaded by the owner.'},
  {role: 'Document AI', model: 'Not configured in this UI', note: 'Unknown until the engine API is wired.'},
  {role: 'Embeddings', model: 'Not configured in this UI', note: 'Unknown until the engine API is wired.'},
  {role: 'Reranker', model: 'Not configured in this UI', note: 'Unknown until the engine API is wired.'},
  {role: 'Cloud fallback', model: 'Disabled by policy (intended)', note: 'Policy target from the UI plan; not verified against engine config.'},
];

export function ModelHub() {
  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Model Hub</Heading>
        <Badge label="Local-only mode: intended (not verified)" variant="neutral" />
      </HStack>
      <Banner status="warning" title="Not read live" description="This UI has no engine connection yet, so it shows the intended setup from project notes, each marked UNVERIFIED. No status, size, hardware or benchmark number is shown because none has been measured." collapsible={false} />
      <Grid columns={3} gap={3}>
        {ROLES.map(r => (
          <Card key={r.role} padding={3}>
            <VStack gap={1}>
              <HStack hAlign="between" vAlign="center">
                <Text weight="semibold">{r.role}</Text>
                <UnverifiedChip reason="Not read from the engine" />
              </HStack>
              <Text>{r.model}</Text>
              <Text type="supporting" color="secondary">{r.note}</Text>
              <HStack gap={1}>
                {['Swap', 'Benchmark', 'Logs'].map(a => <Button key={a} label={a} size="sm" variant="ghost" isDisabled tooltip="Needs the engine API" />)}
              </HStack>
            </VStack>
          </Card>
        ))}
      </Grid>
      <Card padding={3}>
        <VStack gap={1}>
          <Text weight="semibold">Hardware and benchmarks</Text>
          <Text type="supporting" color="secondary">Not measured. Benchmarks will be built on officer-labelled decisions once the engine reports them.</Text>
        </VStack>
      </Card>
    </VStack>
  );
}
