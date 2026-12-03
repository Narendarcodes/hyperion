import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {VStack} from '@astryxdesign/core/VStack';

/** Placeholder for nav targets that are later build-order steps. */
export function StubScreen({title, step}: {title: string; step: string}) {
  return (
    <VStack gap={4}>
      <Heading level={1}>{title}</Heading>
      <EmptyState title={`${title} is not built yet`} description={`Planned in ${step} of the UI build order. The shell and the Ask Hyperion sidebar already work here.`} />
    </VStack>
  );
}
