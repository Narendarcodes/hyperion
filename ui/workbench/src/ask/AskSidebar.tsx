import {useEffect, useState} from 'react';
import {ChatComposer} from '@astryxdesign/core/Chat';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {VStack} from '@astryxdesign/core/VStack';
import {EvidenceChip, SampleLabel, UnverifiedChip} from '../evidence/EvidenceChip';
import {AnswerView, countableParts} from './answerRegistry';
import {SAMPLE_ANSWER} from './sampleAnswer';
import {planQuestion, toParts, type AskContext} from './toolAnswer';
import type {AnswerPart} from './answerRegistry';

/**
 * Persistent right "Ask Hyperion" sidebar (UI-PLAN owner requirement 1).
 *
 * No model is connected. When the dev server runs with HYPERION_SIDECAR_DIR set, a loopback-only
 * bridge (server/dpr-bridge.mjs) exposes the read-only dpr_* tools; a question is routed
 * deterministically (toolAnswer.ts) to dpr_findings / dpr_standards_search / dpr_evidence_search
 * and the result renders only through registered answer parts, each with its sources. Without the
 * bridge, the sidebar stays "Not connected" and only the labelled SAMPLE layout exists.
 */
export const LOCAL_MODEL_ENDPOINT = 'http://127.0.0.1:11434';
export const ASK_CONNECTED = false as const;

type Turn = {id: number; question: string; sample?: boolean; tool?: string; model?: string; parts?: AnswerPart[]; error?: string; pending?: boolean};

function useBridge(): (AskContext & {llm?: string | null}) | null {
  const [ctx, setCtx] = useState<(AskContext & {llm?: string | null}) | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/dpr/health', {cache: 'no-store'})
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(j => live && j?.ok && setCtx({project: j.project ?? null, edition: String(j.edition), llm: j.llm ?? null}));
    return () => {
      live = false;
    };
  }, []);
  return ctx;
}

export function AskSidebar({contextLabel}: {contextLabel: string}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const bridge = useBridge();
  const update = (id: number, patch: Partial<Turn>) => setTurns(ts => ts.map(t => (t.id === id ? {...t, ...patch} : t)));

  const onSubmit = (value: string) => {
    const q = value.trim();
    if (!q) return;
    const id = Date.now();
    if (bridge?.llm) {
      // A14: model picks the dpr_* tool calls server-side; parts carry sources minted from tool results.
      setTurns(t => [...t, {id, question: q, tool: `${bridge.llm} (choosing tools)`, pending: true}]);
      fetch('/api/dpr/ask', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({question: q})})
        .then(r => r.json())
        .then(env => (env?.ok
          ? update(id, {pending: false, model: env.model, tool: (env.calls ?? []).map((c: {name: string}) => c.name).join(' + ') || 'no tool call', parts: env.parts})
          : update(id, {pending: false, error: String(env?.error ?? 'model failed')})))
        .catch(e => update(id, {pending: false, error: String(e)}));
      return;
    }
    const call = bridge ? planQuestion(q, bridge) : null;
    setTurns(t => [...t, {id, question: q, ...(call ? {tool: call.name, pending: true} : {})}]);
    if (!bridge) return;
    if (!call) return update(id, {error: 'No project configured (HYPERION_PROJECT), so project tools cannot run.'});
    fetch('/api/dpr/tool', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(call)})
      .then(r => r.json())
      .then(env => (env?.ok ? update(id, {pending: false, parts: toParts(call, env.result)}) : update(id, {pending: false, error: String(env?.error ?? 'tool failed')})))
      .catch(e => update(id, {pending: false, error: String(e)}));
  };

  return (
    <VStack gap={3} padding={4} height="100%">
      <HStack gap={2} vAlign="center" hAlign="between">
        <Heading level={2}>Ask Hyperion</Heading>
        {bridge ? (
          <Token label={bridge.llm ? `Model ${bridge.llm} · local tools` : 'Local tools · no model'} color="green" size="sm" description="Read-only dpr_* tools via the local sidecar" />
        ) : (
          <Token label="Not connected" color="gray" size="sm" />
        )}
      </HStack>

      <HStack gap={1} vAlign="center" wrap="wrap">
        <Text type="supporting" color="secondary">Context</Text>
        <Token label={contextLabel} size="sm" color="blue" description="Follows the current screen" />
      </HStack>

      {bridge ? (
        <Banner
          status="info"
          title="Answers come from local tools, not a model"
          description={`Questions go to the read-only dpr_* tools on this machine (project ${bridge.project ?? 'not set'}, ${bridge.edition}). Every claim cites its source; anything unsourced is UNVERIFIED.`}
          collapsible={false}
        />
      ) : (
        <Banner
          status="warning"
          title="Not connected"
          description={`Local model at 127.0.0.1:11434 not wired yet. No question is sent anywhere; nothing leaves this device.`}
          collapsible={false}
        />
      )}

      <VStack gap={3} isScrollable minHeight={0} style={{flex: 1}}>
        {turns.length === 0 ? (
          <VStack gap={3}>
            <EmptyState
              isCompact
              title="Ask about this screen"
              description="Answers will cite their sources as evidence chips. A claim with no source is shown as UNVERIFIED and is never counted or exported."
            />
            <Button
              label="Show sample answer layout"
              size="sm"
              variant="secondary"
              onClick={() => setTurns(t => [...t, {id: Date.now(), question: 'Sample question: what needs my decision first?', sample: true}])}
            />
            <VStack gap={1}>
              <Text type="supporting" color="secondary">How sources will look</Text>
              <HStack gap={1} wrap="wrap">
                <EvidenceChip source={{doc: 'Sample.pdf', page: 0, cell: 'T0 r0c0', isSample: true}} />
                <UnverifiedChip />
              </HStack>
            </VStack>
          </VStack>
        ) : (
          turns.map(t => (
            <VStack key={t.id} gap={1}>
              {/* The user question as plain text: never chat bubbles. */}
              <Text weight="semibold">{t.question}</Text>
              {t.sample ? (
                <VStack gap={2}>
                  <HStack gap={1} vAlign="center" wrap="wrap">
                    <SampleLabel what="Static sample answer layout, not a model answer" />
                    <Text type="supporting" color="secondary">
                      Layout only, not a model answer · {countableParts(SAMPLE_ANSWER).length} of {SAMPLE_ANSWER.length} parts sourced
                    </Text>
                  </HStack>
                  <AnswerView parts={SAMPLE_ANSWER} />
                </VStack>
              ) : t.parts ? (
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    {t.tool} · {countableParts(t.parts).length} of {t.parts.length} parts sourced · {t.model ? `model ${t.model}` : 'no model'}
                  </Text>
                  <AnswerView parts={t.parts} />
                </VStack>
              ) : t.pending ? (
                <Text type="supporting" color="secondary">Running {t.tool}…</Text>
              ) : t.error ? (
                <div className="hy-unverified-block">
                  <HStack gap={1} vAlign="center" wrap="wrap">
                    <UnverifiedChip reason={t.error} />
                    <Text type="supporting" color="secondary">Not answered: {t.error}</Text>
                  </HStack>
                </div>
              ) : (
                <div className="hy-unverified-block">
                  <HStack gap={1} vAlign="center" wrap="wrap">
                    <UnverifiedChip reason="No model connected, so no answer and no source" />
                    <Text type="supporting" color="secondary">
                      Not answered: local model not wired yet.
                    </Text>
                  </HStack>
                </div>
              )}
              <Divider />
            </VStack>
          ))
        )}
      </VStack>

      <ChatComposer
        onSubmit={onSubmit}
        placeholder={`Ask about ${contextLabel}…`}
        density="compact"
        sendActions={
          <Button
            label="Voice input"
            size="sm"
            variant="ghost"
            isDisabled
            tooltip="Voice: local SraVaani ASR not wired yet"
          />
        }
      />
      <Text type="supporting" color="secondary" justify="center">No source, no claim</Text>
    </VStack>
  );
}
