/**
 * Evidence chips (UI-PLAN owner requirement 2).
 * A claim is either sourced (doc · page · table/cell) or it is UNVERIFIED.
 * UNVERIFIED claims are never counted or exported; callers must check isSourced().
 */
import {formatSource, type EvidenceSource} from './source';

export {formatSource, type EvidenceSource};

export function isSourced(sources: readonly EvidenceSource[] | undefined): boolean {
  return !!sources && sources.length > 0;
}

export function EvidenceChip({source}: {source: EvidenceSource}) {
  const text = formatSource(source);
  return (
    <span
      className="hy-chip hy-chip--evidence"
      data-sample={source.isSample ? 'true' : undefined}
      title={source.isSample ? `${text} (sample source, not a real document)` : text}>
      <span aria-hidden="true">▤</span>
      {text}
      {source.isSample ? <em> (sample)</em> : null}
    </span>
  );
}

export function UnverifiedChip({reason}: {reason?: string}) {
  return (
    <span className="hy-chip hy-chip--unverified" title={reason ?? 'No source: not counted, not exported'}>
      Unverified
    </span>
  );
}

/** Renders the chips for a claim; no sources means the UNVERIFIED guardrail. */
export function EvidenceChips({sources}: {sources?: readonly EvidenceSource[]}) {
  if (!isSourced(sources)) return <UnverifiedChip />;
  return (
    <span style={{display: 'inline-flex', flexWrap: 'wrap', gap: 4}}>
      {sources!.map((s, i) => (
        <EvidenceChip key={`${s.doc}-${s.page}-${s.cell ?? ''}-${i}`} source={s} />
      ))}
    </span>
  );
}

/** Banner-style label for any placeholder content. */
export function SampleLabel({what = 'Placeholder content'}: {what?: string}) {
  return (
    <span className="hy-chip hy-chip--unverified" title={`${what}: not real NHAI data`}>
      Sample / Unverified
    </span>
  );
}
