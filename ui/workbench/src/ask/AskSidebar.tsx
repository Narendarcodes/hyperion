import {useState} from 'react';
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

/**
 * Persistent right "Ask Hyperion" sidebar (UI-PLAN owner requirement 1).
 *
 * NOT CONNECTED. This component never calls a model or any network endpoint.
 * Submitting only records the question locally and shows the not-connected notice.
 * Answers render only through the registered components in answerRegistry.tsx; the only
 * answer that exists today is a static SAMPLE layout (sampleAnswer.ts), clearly labelled.
 */
export const LOCAL_MODEL_ENDPOINT = 'http://127.0.0.1:11434';
export const ASK_CONNECTED = false as const;

type Turn = {id: number; question: string; sample?: boolean};

export function AskSidebar({contextLabel}: {contextLabel: string}) {
  const [turns, setTurns] = useState<Turn[]>([]);

  const onSubmit = (value: string) => {
    const q = value.trim();
    if (!q) return;
    setTurns(t => [...t, {id: Date.now(), question: q}]);
  };

  return (
    <VStack gap={3} padding={4} height="100%">
      <HStack gap={2} vAlign="center" hAlign="between">
        <Heading level={2}>Ask Hyperion</Heading>
        <Token label="Not connected" color="gray" size="sm" />
      </HStack>

      <HStack gap={1} vAlign="center" wrap="wrap">
        <Text type="supporting" color="secondary">Context</Text>
        <Token label={contextLabel} size="sm" color="blue" description="Follows the current screen" />
      </HStack>

      <Banner
        status="warning"
        title="Not connected"
        description={`Local model at 127.0.0.1:11434 not wired yet. No question is sent anywhere; nothing leaves this device.`}
        collapsible={false}
      />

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
