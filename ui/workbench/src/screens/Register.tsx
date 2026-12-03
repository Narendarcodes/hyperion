import {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Selector} from '@astryxdesign/core/Selector';
import {Table, type TableColumn} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChips, SampleLabel} from '../evidence/EvidenceChip';
import {EXPORT_COLUMNS, EXPORT_WATERMARK, downloadText, exportableRows, registerCsv} from '../register/exportRegister';
import {SEVERITIES, findSampleProject, sampleFindingsFor, type FindingStatus, type SampleFinding} from '../sample';
import {SEVERITY_VARIANT} from '../evidence/severity';

/**
 * Observation Register (UI-PLAN build-order step 4, slice 4).
 * STATIC PLACEHOLDER DATA ONLY, labelled Sample / UNVERIFIED. Filters are client-side.
 * Export covers the filtered, sourced rows only; unsourced rows stay on screen as UNVERIFIED.
 */
const STATUSES: FindingStatus[] = ['Pending review', 'Accepted', 'Modified', 'Rejected'];
const STATUS_VARIANT: Record<FindingStatus, 'neutral' | 'success' | 'info' | 'error'> = {
  'Pending review': 'neutral',
  Accepted: 'success',
  Modified: 'info',
  Rejected: 'error',
};
const ALL = 'all';

const columns: TableColumn<SampleFinding>[] = [
  {key: 'id', header: 'ID', width: {type: 'pixel', value: 84}},
  {key: 'severity', header: 'Severity', width: {type: 'pixel', value: 104}, renderCell: f => <Badge label={f.severity} variant={SEVERITY_VARIANT[f.severity]} />},
  {key: 'check', header: 'Check', width: {type: 'pixel', value: 128}},
  {key: 'doc', header: 'Document', width: {type: 'pixel', value: 140}},
  {
    key: 'claim',
    header: 'Observation',
    renderCell: f => (
      <VStack gap={1}>
        <Text><span className={f.sources.length ? undefined : 'hy-claim'}>{f.claim}</span></Text>
        <HStack gap={1} wrap="wrap"><EvidenceChips sources={f.sources} /></HStack>
      </VStack>
    ),
  },
  {key: 'status', header: 'Status', width: {type: 'pixel', value: 150}, renderCell: f => <Badge label={f.status} variant={STATUS_VARIANT[f.status]} />},
];

export function Register({projectId}: {projectId: string}) {
  const project = findSampleProject(projectId);
  const projectName = project?.name ?? projectId;
  const [severity, setSeverity] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sampleFindingsFor(projectId).filter(
      f =>
        (severity === ALL || f.severity === severity) &&
        (status === ALL || f.status === status) &&
        (!q || [f.id, f.check, f.doc, f.claim].some(v => v.toLowerCase().includes(q))),
    );
  }, [projectId, severity, status, query]);
  const exportRows = exportableRows(rows);
  const excluded = rows.length - exportRows.length;
  const stamp = new Date().toISOString().slice(0, 10);

  const onCsv = () =>
    downloadText(`hyperion-register-SAMPLE-UNVERIFIED-${projectId}-${stamp}.csv`, registerCsv(projectName, rows, excluded), 'text/csv;charset=utf-8');

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Observation Register</Heading>
        <SampleLabel what="Every row on this screen and every export" />
      </HStack>
      <Banner
        status="warning"
        title="Sample / UNVERIFIED placeholder register"
        description="No observation here is real. Exports carry the Sample / UNVERIFIED label on the header and every row, and leave out unsourced rows."
        collapsible={false}
      />
      <HStack gap={3} vAlign="end" wrap="wrap">
        <Selector
          label="Severity"
          size="sm"
          value={severity}
          onChange={v => setSeverity(v ?? ALL)}
          options={[{value: ALL, label: 'All severities'}, ...SEVERITIES.map(s => ({value: s, label: s}))]}
        />
        <Selector
          label="Status"
          size="sm"
          value={status}
          onChange={v => setStatus(v ?? ALL)}
          options={[{value: ALL, label: 'All statuses'}, ...STATUSES.map(s => ({value: s, label: s}))]}
        />
        <TextInput label="Search" size="sm" type="search" value={query} onChange={setQuery} placeholder="ID, check, document, text" hasClear />
        <HStack gap={2}>
          <Button label="Export Excel (CSV)" size="sm" variant="secondary" onClick={onCsv} isDisabled={exportRows.length === 0} />
          <Button label="Export PDF (print)" size="sm" variant="secondary" onClick={() => window.print()} isDisabled={exportRows.length === 0} />
        </HStack>
      </HStack>
      <Text type="supporting" color="secondary">
        {rows.length} row(s) shown · {exportRows.length} exportable · {excluded} unsourced, not exported. Excel export is a CSV file (no spreadsheet library added); PDF uses the browser's Save as PDF.
      </Text>
      <Table data={rows} columns={columns} idKey="id" hasHover verticalAlign="top" />

      {/* Print-only copy: what "Export PDF" produces. Rendered outside the app shell. */}
      {createPortal(
        <div className="hy-print-only" aria-hidden="true">
          <div className="hy-print-watermark">{EXPORT_WATERMARK}</div>
          <h1>Observation Register · {projectName}</h1>
          <p>{EXPORT_WATERMARK}. Placeholder data, not a real NHAI register. Unsourced findings excluded: {excluded}.</p>
          <table>
            <thead>
              <tr>{EXPORT_COLUMNS.map(c => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {exportRows.map(r => (
                <tr key={r[1]}>{r.map((v, i) => <td key={i}>{v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
        document.body,
      )}
    </VStack>
  );
}
