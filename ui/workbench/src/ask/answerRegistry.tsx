import type {ReactNode} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Blockquote} from '@astryxdesign/core/Blockquote';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChips, UnverifiedChip, isSourced, type EvidenceSource} from '../evidence/EvidenceChip';
import {SEVERITY_VARIANT} from '../evidence/severity';
import type {FindingSeverity} from '../sample';

/**
 * Ask Hyperion answer registry (UI-PLAN owner requirement 1, build-order step 7).
 * An answer is a list of parts; each part must be one of the REGISTERED components below.
 * Guardrails, enforced here rather than by the model:
 *  - an unknown part kind is never rendered as free text; it shows an UNVERIFIED block;
 *  - a part with no sources renders inside an UNVERIFIED block and is not countable/exportable.
 * No model is connected: answers only come from local sample data (see sampleAnswer.ts).
 */
type Sourced = {sources?: EvidenceSource[]};
export type AnswerPart =
  | ({kind: 'FindingList'; items: {id: string; severity: FindingSeverity; text: string}[]} & Sourced)
  | ({kind: 'EvidenceCard'; title: string; text: string} & Sourced)
  | ({kind: 'ClauseQuote'; clause: string; quote: string} & Sourced)
  | ({kind: 'ValueCompare'; label: string; a: {doc: string; value: string}; b: {doc: string; value: string}} & Sourced)
  | ({kind: 'ObservationDraft'; severity: FindingSeverity; text: string} & Sourced)
  | ({kind: 'ClauseCompare'; left: {edition: string; text: string}; right: {edition: string; text: string}} & Sourced)
  | ({kind: 'PriorityList'; items: string[]} & Sourced);

export const REGISTERED_KINDS = ['FindingList', 'EvidenceCard', 'ClauseQuote', 'ValueCompare', 'ObservationDraft', 'ClauseCompare', 'PriorityList'] as const;

function Body({part}: {part: AnswerPart}): ReactNode {
  switch (part.kind) {
    case 'FindingList':
      return (
        <VStack gap={1}>
          {part.items.map(i => (
            <HStack key={i.id} gap={1} vAlign="center" wrap="wrap">
              <Badge label={i.severity} variant={SEVERITY_VARIANT[i.severity]} />
              <Text type="supporting">{i.id} · {i.text}</Text>
            </HStack>
          ))}
        </VStack>
      );
    case 'EvidenceCard':
      return (
        <VStack gap={0.5}>
          <Text weight="semibold">{part.title}</Text>
          <Text type="supporting">{part.text}</Text>
        </VStack>
      );
    case 'ClauseQuote':
      return (
        <VStack gap={0.5}>
          <Text type="supporting" weight="semibold">{part.clause}</Text>
          <Blockquote>{part.quote}</Blockquote>
        </VStack>
      );
    case 'ValueCompare':
      return (
        <VStack gap={0.5}>
          <Text type="supporting" weight="semibold">{part.label}</Text>
          <div className="hy-compare">
            <span>{part.a.doc}</span><b>{part.a.value}</b>
            <span>{part.b.doc}</span><b>{part.b.value}</b>
          </div>
        </VStack>
      );
    case 'ObservationDraft':
      return (
        <VStack gap={0.5}>
          <HStack gap={1} vAlign="center">
            <Badge label={part.severity} variant={SEVERITY_VARIANT[part.severity]} />
            <Text type="supporting" color="secondary">draft · pending officer review</Text>
          </HStack>
          <Text type="supporting">{part.text}</Text>
        </VStack>
      );
    case 'ClauseCompare':
      return (
        <div className="hy-compare hy-compare--clauses">
          <span>{part.left.edition}</span><span>{part.right.edition}</span>
          <Text type="supporting">{part.left.text}</Text><Text type="supporting">{part.right.text}</Text>
        </div>
      );
    case 'PriorityList':
      return (
        <ol className="hy-trail">
          {part.items.map((t, i) => <li key={i}><Text type="supporting">{t}</Text></li>)}
        </ol>
      );
  }
}

export function AnswerPartView({part}: {part: AnswerPart}) {
  if (!(REGISTERED_KINDS as readonly string[]).includes((part as {kind: string}).kind)) {
    return (
      <div className="hy-unverified-block">
        <UnverifiedChip reason="Unregistered answer component: not rendered" />
      </div>
    );
  }
  const sourced = isSourced(part.sources);
  return (
    <div className={sourced ? 'hy-answer-part' : 'hy-answer-part hy-unverified-block'} data-kind={part.kind}>
      <Text type="supporting" color="secondary">{part.kind}</Text>
      <div className={sourced ? undefined : 'hy-claim'}><Body part={part} /></div>
      <EvidenceChips sources={part.sources} />
    </div>
  );
}

export function AnswerView({parts}: {parts: AnswerPart[]}) {
  return (
    <VStack gap={2}>
      {parts.map((p, i) => <AnswerPartView key={i} part={p} />)}
    </VStack>
  );
}

/** Parts that may be counted or exported: registered and sourced only. */
export function countableParts(parts: AnswerPart[]): AnswerPart[] {
  return parts.filter(p => (REGISTERED_KINDS as readonly string[]).includes(p.kind) && isSourced(p.sources));
}
