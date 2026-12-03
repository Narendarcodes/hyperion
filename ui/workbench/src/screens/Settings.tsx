import {useState} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Switch} from '@astryxdesign/core/Switch';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {SampleLabel} from '../evidence/EvidenceChip';

/**
 * Settings (UI-PLAN build-order step 8, slice 8): review policy + data & privacy.
 * Local component state only: nothing is saved, sent or audit-logged yet (the audit log needs
 * the engine API). Defaults follow the owner's requirement 7.
 */
const POLICY = [
  {k: 'officer', label: 'Officer decision required on every finding', on: true},
  {k: 'blockCritical', label: 'Block approval while a Critical finding is open', on: true},
  {k: 'noUnsourced', label: 'No unsourced AI text in the register', on: true},
  {k: 'twoOfficer', label: 'Two-officer sign-off (optional)', on: false},
];
const PRIVACY = [
  {k: 'onDevice', label: 'On-device processing only', on: true},
];

export function Settings() {
  const [v, setV] = useState<Record<string, boolean>>(Object.fromEntries([...POLICY, ...PRIVACY].map(p => [p.k, p.on])));
  const [changes, setChanges] = useState<string[]>([]);
  const toggle = (k: string, label: string, c: boolean) => {
    setV(s => ({...s, [k]: c}));
    setChanges(l => [`${label}: ${c ? 'on' : 'off'} (local only, not saved)`, ...l].slice(0, 5));
  };
  const group = (title: string, items: typeof POLICY) => (
    <Card padding={3}>
      <VStack gap={2}>
        <Text weight="semibold">{title}</Text>
        {items.map(p => <Switch key={p.k} label={p.label} value={v[p.k]} onChange={c => toggle(p.k, p.label, c)} />)}
      </VStack>
    </Card>
  );
  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Settings</Heading>
        <SampleLabel what="Settings are not saved yet" />
      </HStack>
      <Banner status="warning" title="Not saved" description="These controls change only this page. Saving and audit-logging every change need the engine API (later slice)." collapsible={false} />
      {group('Review policy', POLICY)}
      <Card padding={3}>
        <VStack gap={1}>
          <Text weight="semibold">Cost-impact severity threshold</Text>
          <Text type="supporting" color="secondary">Not set. The threshold value is the officer's decision.</Text>
        </VStack>
      </Card>
      {group('Data & privacy', PRIVACY)}
      <Card padding={3}>
        <VStack gap={1}>
          <Text weight="semibold">Retention and storage path</Text>
          <Text type="supporting" color="secondary">Not read live: shown once the engine reports them.</Text>
        </VStack>
      </Card>
      <Card padding={3}>
        <VStack gap={1}>
          <Text weight="semibold">Change log (this session, not saved)</Text>
          {changes.length ? changes.map((c, i) => <Text key={i} type="supporting">{c}</Text>) : <Text type="supporting" color="secondary">No changes.</Text>}
        </VStack>
      </Card>
    </VStack>
  );
}
