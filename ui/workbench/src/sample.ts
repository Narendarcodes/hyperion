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

export const SAMPLE_PROJECTS: SampleProject[] = [
  {id: 'sample-a', name: 'Sample project A (NH-xx Km a-b)', dpr: 'DPR v1', status: 'In review', readiness: 40, crit: 2, maj: 5, due: 'dd mmm', strip: ['ok', 'maj', 'crit', 'ok', 'maj', 'none', 'ok', 'crit']},
  {id: 'sample-b', name: 'Sample project B (NH-yy Km c-d)', dpr: 'DPR v2', status: 'Awaiting consultant', readiness: 65, crit: 0, maj: 3, due: 'dd mmm', strip: ['ok', 'ok', 'maj', 'ok', 'none', 'maj', 'ok', 'ok']},
  {id: 'sample-c', name: 'Sample project C (NH-zz Km e-f)', dpr: 'DPR v1', status: 'Approved', readiness: 100, crit: 0, maj: 0, due: 'dd mmm', strip: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok']},
];

export function findSampleProject(id: string): SampleProject | undefined {
  return SAMPLE_PROJECTS.find(p => p.id === id);
}
