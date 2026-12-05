import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Table, type TableColumn} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {SampleLabel} from '../evidence/EvidenceChip';
import {hrefFor} from '../routes';
import {SAMPLE_PROJECTS, type SampleProject} from '../sample';
import {HighwayScene} from '../welcome/HighwayScene';

const STATUS_VARIANT = {
  'In review': 'info',
  'Awaiting consultant': 'warning',
  Approved: 'success',
} as const;

function Kpi({label, value}: {label: string; value: number}) {
  return (
    <Card padding={3}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">{label}</Text>
        <Text size="2xl" weight="semibold" hasTabularNumbers>{value}</Text>
        <SampleLabel what="Sample KPI" />
      </VStack>
    </Card>
  );
}

const columns: TableColumn<SampleProject>[] = [
  {
    key: 'name',
    header: 'Project (sample)',
    width: {type: 'pixel', value: 280},
    renderCell: p => (
      <VStack gap={0.5}>
        <Link href={hrefFor({kind: 'project', projectId: p.id, screen: 'evaluation-centre'})}>{p.name}</Link>
        <Text type="supporting" color="secondary">{p.dpr}</Text>
      </VStack>
    ),
  },
  {
    key: 'strip',
    header: 'Corridor',
    renderCell: p => (
      <span className="hy-strip" aria-label="Sample severity strip">
        {p.strip.map((s, i) => <i key={i} data-s={s} />)}
      </span>
    ),
  },
  {
    key: 'readiness',
    header: 'Readiness',
    renderCell: p => <ProgressBar label={`Readiness ${p.readiness}%`} value={p.readiness} hasValueLabel isLabelHidden />,
  },
  {key: 'crit', header: 'Crit', align: 'end'},
  {key: 'maj', header: 'Maj', align: 'end'},
  {key: 'status', header: 'Status', width: {type: 'pixel', value: 180}, renderCell: p => <Badge label={p.status} variant={STATUS_VARIANT[p.status]} />},
  {key: 'due', header: 'Due'},
];

const FILTERS = ['All', 'In review', 'Awaiting consultant', 'Approved'] as const;
type Filter = (typeof FILTERS)[number];

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function ProjectsHome() {
  const [filter, setFilter] = useState<Filter>('All');
  const all = SAMPLE_PROJECTS;
  const rows = filter === 'All' ? all : all.filter(r => r.status === filter);
  // KPI tiles always summarise every project; the filter only narrows the table.
  const count = (s: SampleProject['status']) => all.filter(r => r.status === s).length;
  const openCritical = all.reduce((n, r) => n + r.crit, 0);
  return (
    <VStack gap={4}>
      <HighwayScene>
        <div>
          <p className="hy-hw__title">{greeting()}. Every number, back to its page.</p>
          <p className="hy-hw__sub">Review DPRs check by check. Saarthi reads the reports with you and shows the page behind every claim.</p>
        </div>
        <div className="hy-hw__actions">
          <a className="hy-hw__btn hy-hw__btn--primary" href={hrefFor({kind: 'project', projectId: all[0]?.id ?? 'p1', screen: 'evaluation-centre'})}>Continue review</a>
          <a className="hy-hw__btn" href={hrefFor({kind: 'project', projectId: all[0]?.id ?? 'p1', screen: 'corridor'})}>Open corridor</a>
        </div>
      </HighwayScene>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Projects</Heading>
        <SampleLabel what="Every row and number on this page" />
      </HStack>
      <Banner
        status="warning"
        title="Sample / UNVERIFIED layout data"
        description="These rows are placeholders to review the layout. They are not real NHAI projects, chainages, findings or dates. Real projects will come from the local Hyperion engine."
        collapsible={false}
      />
      <Grid columns={4} gap={3}>
        <Kpi label="In review" value={count('In review')} />
        <Kpi label="Awaiting consultant" value={count('Awaiting consultant')} />
        <Kpi label="Open critical" value={openCritical} />
        <Kpi label="Approved" value={count('Approved')} />
      </Grid>
      <SegmentedControl label="Filter projects by status" size="sm" value={filter} onChange={v => setFilter(v as Filter)}>
        {FILTERS.map(f => (
          <SegmentedControlItem key={f} value={f} label={f === 'All' ? `All (${all.length})` : `${f} (${count(f)})`} />
        ))}
      </SegmentedControl>
      <Table data={rows} columns={columns} idKey="id" hasHover />
    </VStack>
  );
}
