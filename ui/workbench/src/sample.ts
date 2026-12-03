/**
 * PLACEHOLDER DATA ONLY: "Sample / UNVERIFIED".
 * Nothing here is a real NHAI project, chainage, finding, officer or date.
 * It exists only so the Projects layout can be reviewed. Every screen that renders it
 * shows the Sample / UNVERIFIED label. Replace with the DSH local API in a later slice.
 */
export type Severity = 'crit' | 'maj' | 'ok' | 'none';
export type SampleProject = {
  id: string;
  name: string;
  dpr: string;
  status: 'In review' | 'Awaiting consultant' | 'Approved';
  readiness: number;
  crit: number;
  maj: number;
  due: string;
  strip: Severity[];
};

// Crit/Maj match the sourced sample findings below (unsourced ones are never counted).
export const SAMPLE_PROJECTS: SampleProject[] = [
  {id: 'sample-a', name: 'Sample project A (NH-xx Km a-b)', dpr: 'DPR v1', status: 'In review', readiness: 40, crit: 2, maj: 3, due: 'dd mmm', strip: ['ok', 'maj', 'crit', 'ok', 'maj', 'none', 'ok', 'crit']},
  {id: 'sample-b', name: 'Sample project B (NH-yy Km c-d)', dpr: 'DPR v2', status: 'Awaiting consultant', readiness: 65, crit: 0, maj: 1, due: 'dd mmm', strip: ['ok', 'ok', 'maj', 'ok', 'none', 'maj', 'ok', 'ok']},
  {id: 'sample-c', name: 'Sample project C (NH-zz Km e-f)', dpr: 'DPR v1', status: 'Approved', readiness: 100, crit: 0, maj: 0, due: 'dd mmm', strip: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok']},
];

export function findSampleProject(id: string): SampleProject | undefined {
  return SAMPLE_PROJECTS.find(p => p.id === id);
}

/* ------------------------------------------------------------------------------------------
 * Sample findings, checks and documents (slice 3+): shared by Evaluation Centre and Register.
 * PLACEHOLDER ONLY, "Sample / UNVERIFIED". No real document, clause, value or officer.
 * A finding with no sources is UNVERIFIED: it is shown, but never counted and never exported.
 * ---------------------------------------------------------------------------------------- */
export type FindingSeverity = 'Critical' | 'Major' | 'Minor' | 'Advisory';
export type FindingStatus = 'Pending review' | 'Accepted' | 'Modified' | 'Rejected';
export type SampleSource = {doc: string; page: number; cell?: string; isSample: true};
export type SampleFinding = {
  id: string;
  projectId: string;
  severity: FindingSeverity;
  check: string;
  doc: string;
  claim: string;
  sources: SampleSource[];
  status: FindingStatus;
};

export const SEVERITIES: FindingSeverity[] = ['Critical', 'Major', 'Minor', 'Advisory'];
export const SAMPLE_DOCS = ['Sample volume A', 'Sample volume B', 'Sample drawings', 'Sample estimate'];
export const SAMPLE_CHECKS = ['Sample check 1', 'Sample check 2', 'Sample check 3', 'Sample check 4', 'Sample check 5'];

const src = (doc: string, page: number, cell?: string): SampleSource => ({doc: `${doc}.pdf`, page, cell, isSample: true});

export const SAMPLE_FINDINGS: SampleFinding[] = [
  {id: 'S-001', projectId: 'sample-a', severity: 'Critical', check: 'Sample check 1', doc: 'Sample volume A', claim: 'Sample claim: value X in volume A differs from value Y in volume B.', sources: [src('Sample volume A', 1, 'T1 r1c1'), src('Sample volume B', 2, 'T2 r2c2')], status: 'Pending review'},
  {id: 'S-002', projectId: 'sample-a', severity: 'Critical', check: 'Sample check 2', doc: 'Sample drawings', claim: 'Sample claim: an item listed in the schedule is missing from the drawings.', sources: [src('Sample drawings', 3)], status: 'Pending review'},
  {id: 'S-003', projectId: 'sample-a', severity: 'Major', check: 'Sample check 3', doc: 'Sample estimate', claim: 'Sample claim: quantity in the estimate does not match the sample volume.', sources: [src('Sample estimate', 4, 'T3 r5c2')], status: 'Pending review'},
  {id: 'S-004', projectId: 'sample-a', severity: 'Major', check: 'Sample check 1', doc: 'Sample volume B', claim: 'Sample claim: a cited edition is not the pinned edition.', sources: [src('Sample volume B', 5)], status: 'Accepted'},
  {id: 'S-005', projectId: 'sample-a', severity: 'Major', check: 'Sample check 4', doc: 'Sample volume A', claim: 'Sample claim: a required section is absent.', sources: [src('Sample volume A', 6)], status: 'Modified'},
  {id: 'S-006', projectId: 'sample-a', severity: 'Minor', check: 'Sample check 5', doc: 'Sample drawings', claim: 'Sample claim: a drawing title block is incomplete.', sources: [src('Sample drawings', 7)], status: 'Pending review'},
  {id: 'S-007', projectId: 'sample-a', severity: 'Advisory', check: 'Sample check 3', doc: 'Sample volume B', claim: 'Sample claim: wording could be clearer.', sources: [src('Sample volume B', 8)], status: 'Rejected'},
  // Unsourced: demonstrates the guardrail. Shown with an UNVERIFIED chip, excluded from counts and export.
  {id: 'S-008', projectId: 'sample-a', severity: 'Major', check: 'Sample check 2', doc: 'Sample estimate', claim: 'Sample model text with no source.', sources: [], status: 'Pending review'},
  {id: 'S-101', projectId: 'sample-b', severity: 'Major', check: 'Sample check 1', doc: 'Sample volume A', claim: 'Sample claim: value mismatch between two sample tables.', sources: [src('Sample volume A', 2, 'T1 r2c3')], status: 'Pending review'},
  {id: 'S-102', projectId: 'sample-b', severity: 'Minor', check: 'Sample check 4', doc: 'Sample drawings', claim: 'Sample claim: a label is illegible.', sources: [src('Sample drawings', 1)], status: 'Pending review'},
];

export function sampleFindingsFor(projectId: string): SampleFinding[] {
  return SAMPLE_FINDINGS.filter(f => f.projectId === projectId);
}

/** Only sourced findings count (owner requirement 2). */
export function countable(findings: SampleFinding[]): SampleFinding[] {
  return findings.filter(f => f.sources.length > 0);
}
