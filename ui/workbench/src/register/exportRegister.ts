/**
 * Client-side Register export (UI-PLAN build-order step 4, slice 4).
 * Only placeholder data exists, so every export is labelled "Sample / UNVERIFIED" in its header
 * and on every row. Unsourced (UNVERIFIED) findings are never exported (owner requirement 2).
 *
 * Excel: CSV with a UTF-8 BOM (opens in Excel). No spreadsheet library was added: SheetJS/exceljs
 * would add a dependency and lockfile churn for a sample-only export. Revisit with real data.
 * PDF: the browser's print-to-PDF with a print stylesheet (see styles.css @media print).
 */
import {formatSource} from '../evidence/EvidenceChip';
import {countable, type SampleFinding} from '../sample';

export const EXPORT_LABEL = 'Sample / UNVERIFIED';
export const EXPORT_WATERMARK = 'Sample / UNVERIFIED · pending officer review';

export const EXPORT_COLUMNS = ['Label', 'ID', 'Severity', 'Check', 'Document', 'Observation', 'Evidence', 'Status'] as const;

/** The rows an export may contain: sourced findings only. */
export function exportableRows(findings: SampleFinding[]): string[][] {
  return countable(findings).map(f => [
    EXPORT_LABEL,
    f.id,
    f.severity,
    f.check,
    f.doc,
    f.claim,
    f.sources.map(formatSource).join('; '),
    f.status,
  ]);
}

function csvCell(v: string): string {
  // Quote everything; neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function registerCsv(projectName: string, findings: SampleFinding[], excluded: number): string {
  const lines: string[][] = [
    [`${EXPORT_WATERMARK}. Placeholder data, not a real NHAI register.`],
    [`Project: ${projectName} (${EXPORT_LABEL})`],
    [`Unsourced findings excluded from this export: ${excluded}`],
    [],
    [...EXPORT_COLUMNS],
    ...exportableRows(findings),
  ];
  return '\uFEFF' + lines.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function downloadText(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], {type: mime}));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
