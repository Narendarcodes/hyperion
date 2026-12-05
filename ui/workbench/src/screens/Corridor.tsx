import {useEffect, useState} from 'react';
import {CorridorLive} from './CorridorLive';
import {CORRIDOR_URL, parseCorridor, type LiveCorridor} from '../corridor/liveCorridor';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';

/**
 * Corridor: real data only (owner 5 Dec 21:36, "working instead of hardcoded").
 * Reads public/data/corridor.json (scripts/extract_corridor.py over the project's Schedule B).
 * The old sample corridor (abstract Km 0-20) is removed; with no file the screen says how to build it.
 */
export function Corridor(_: {projectId: string}) {
  const {data, loaded} = useLiveCorridor();
  if (data) return <CorridorLive data={data} />;
  if (!loaded) return <Spinner label="Reading the corridor" />;
  return (
    <Card padding={5}>
      <VStack gap={2}>
        <Heading level={1}>Corridor</Heading>
        <Text color="secondary">No corridor on this machine yet. The corridor is drawn from the project's Schedule B, so it only appears once that PDF has been read.</Text>
        <ol className="hy-howto">
          <li>Register Schedule B in the local engine and note its document id.</li>
          <li>Run <code>scripts/extract_corridor.py</code> with that PDF and <code>--doc-id</code>, writing <code>public/data/corridor.json</code>.</li>
          <li>Reload this page.</li>
        </ol>
      </VStack>
    </Card>
  );
}

/** Real corridor when public/data/corridor.json exists (see scripts/extract_corridor.py); otherwise the labelled sample. */
function useLiveCorridor(): {data: LiveCorridor | null; loaded: boolean} {
  const [c, setC] = useState<{data: LiveCorridor | null; loaded: boolean}>({data: null, loaded: false});
  useEffect(() => {
    let on = true;
    fetch(CORRIDOR_URL, {cache: 'no-store'}).then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => on && setC({data: parseCorridor(j), loaded: true}));
    return () => { on = false; };
  }, []);
  return c;
}
