import type {AnswerPart} from './answerRegistry';

/**
 * SAMPLE answer layout, "Sample / UNVERIFIED". Not produced by any model: it is static data that
 * shows each registered answer component once, plus one unsourced part to show the guardrail.
 * Clause ids, editions and values are invented placeholders, not real IRC/MoRTH text.
 */
const s = (doc: string, page: number, cell?: string) => ({doc, page, cell, isSample: true});

export const SAMPLE_ANSWER: AnswerPart[] = [
  {kind: 'PriorityList', items: ['Review sample finding S-001 first (Critical)', 'Then S-002 (Critical)', 'Then S-003 (Major)'], sources: [s('Sample volume A.pdf', 1, 'T1 r1c1'), s('Sample drawings.pdf', 3)]},
  {kind: 'FindingList', items: [{id: 'S-001', severity: 'Critical', text: 'Sample value mismatch'}, {id: 'S-003', severity: 'Major', text: 'Sample quantity mismatch'}], sources: [s('Sample volume A.pdf', 1, 'T1 r1c1'), s('Sample estimate.pdf', 4, 'T3 r5c2')]},
  {kind: 'ValueCompare', label: 'Sample value X vs Y', a: {doc: 'Sample volume A', value: 'X (sample)'}, b: {doc: 'Sample volume B', value: 'Y (sample)'}, sources: [s('Sample volume A.pdf', 1, 'T1 r1c1'), s('Sample volume B.pdf', 2, 'T2 r2c2')]},
  {kind: 'EvidenceCard', title: 'Sample evidence', text: 'Sample cited table row.', sources: [s('Sample volume B.pdf', 2, 'T2 r2c2')]},
  {kind: 'ClauseQuote', clause: 'Sample clause R-0 (placeholder)', quote: 'Sample clause text. Not a real standard.', sources: [s('Sample standard.pdf', 9)]},
  {kind: 'ClauseCompare', left: {edition: 'Sample edition 1', text: 'Sample wording A'}, right: {edition: 'Sample edition 2', text: 'Sample wording B'}, sources: [s('Sample standard.pdf', 9), s('Sample standard (old).pdf', 7)]},
  {kind: 'ObservationDraft', severity: 'Major', text: 'Sample draft observation for the officer to accept, modify or reject.', sources: [s('Sample volume A.pdf', 1, 'T1 r1c1')]},
  // Guardrail demo: no sources, so it renders as UNVERIFIED and is not countable.
  {kind: 'EvidenceCard', title: 'Unsourced sample text', text: 'Sample sentence with no source.'},
];
