import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Switch} from '@astryxdesign/core/Switch';
import {Table, type TableColumn} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {SampleLabel} from '../evidence/EvidenceChip';

/**
 * Knowledge Base (UI-PLAN build-order step 8, slice 8). PLACEHOLDER ONLY: codes, titles,
 * editions and counts are invented ("Sample / UNVERIFIED"); no real standard text is shown.
 */
const COLLECTIONS = ['IRC codes', 'IRC SPs', 'MoRTH', 'NHAI circulars', 'Concession agreements', 'Project-specific'];
type Std = {id: string; collection: string; code: string; title: string; edition: string; clauses: number; rules: number; state: 'Current' | 'Superseded'};
const STANDARDS: Std[] = [
  {id: 'k1', collection: 'IRC codes', code: 'SAMPLE-IRC-1', title: 'Sample code title 1', edition: 'Sample ed. 2', clauses: 12, rules: 4, state: 'Current'},
  {id: 'k2', collection: 'IRC codes', code: 'SAMPLE-IRC-1', title: 'Sample code title 1', edition: 'Sample ed. 1', clauses: 11, rules: 0, state: 'Superseded'},
  {id: 'k3', collection: 'IRC SPs', code: 'SAMPLE-SP-1', title: 'Sample special publication', edition: 'Sample ed. 1', clauses: 8, rules: 2, state: 'Current'},
  {id: 'k4', collection: 'MoRTH', code: 'SAMPLE-MORTH-1', title: 'Sample specification section', edition: 'Sample ed. 1', clauses: 20, rules: 3, state: 'Current'},
  {id: 'k5', collection: 'NHAI circulars', code: 'SAMPLE-CIRC-1', title: 'Sample circular', edition: 'Sample date', clauses: 3, rules: 1, state: 'Current'},
];

export function KnowledgeBase() {
  const [packs, setPacks] = useState<Record<string, boolean>>({'Sample rule pack A': true, 'Sample rule pack B': false});
  const [selected, setSelected] = useState<Std>(STANDARDS[0]);
  const columns: TableColumn<Std>[] = [
    {key: 'code', header: 'Code', width: {type: 'pixel', value: 170}, renderCell: s => <Button label={s.code} size="sm" variant={selected.id === s.id ? 'primary' : 'ghost'} onClick={() => setSelected(s)} />},
    {key: 'title', header: 'Title'},
    {key: 'edition', header: 'Edition'},
    {key: 'clauses', header: 'Clauses', align: 'end'},
    {key: 'rules', header: 'Rules', align: 'end'},
    {key: 'state', header: 'Status', width: {type: 'pixel', value: 120}, renderCell: s => <Badge label={s.state} variant={s.state === 'Current' ? 'success' : 'neutral'} />},
  ];
  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Knowledge Base</Heading>
        <SampleLabel what="Every standard, edition and count on this screen" />
      </HStack>
      <Banner status="warning" title="Sample / UNVERIFIED standards" description="Placeholder codes and editions only; no real IRC, MoRTH or NHAI text. Editions will be pinned per project." collapsible={false} />
      <div style={{display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: 16, alignItems: 'start'}}>
        <Card padding={3}>
          <VStack gap={2}>
            <Text weight="semibold">Collections</Text>
            {COLLECTIONS.map(c => <Text key={c} type="supporting">{c} <span className="hy-muted">({STANDARDS.filter(s => s.collection === c).length})</span></Text>)}
            <Text weight="semibold">Rule packs</Text>
            {Object.entries(packs).map(([k, v]) => <Switch key={k} label={k} value={v} onChange={c => setPacks(p => ({...p, [k]: c}))} />)}
            <Text type="supporting" color="secondary">Toggles are local only (not saved).</Text>
          </VStack>
        </Card>
        <VStack gap={3}>
        <Table data={STANDARDS} columns={columns} idKey="id" hasHover />
        <Card padding={3}>
          <VStack gap={2}>
            <Text weight="semibold">Clause preview</Text>
            <Text type="supporting">{selected.code} · {selected.edition}</Text>
            <Text type="supporting" color="secondary">Sample clause 1.1: placeholder text, not a real standard.</Text>
            <Text weight="semibold">Used by</Text>
            <Text type="supporting">{selected.rules} sample rule(s) · sample findings S-001, S-004</Text>
            <SampleLabel what="Sample clause preview" />
          </VStack>
        </Card>
        </VStack>
      </div>
    </VStack>
  );
}
