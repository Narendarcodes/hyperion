import {useEffect, useState} from 'react';
import {parseSnapshot, SNAPSHOT_URL, type Snapshot} from './lineage';
import {CORRIDOR_URL, parseCorridor, type LiveCorridor} from '../corridor/liveCorridor';
import {deriveProject, type ProjectSummary} from './projects';

const getJson = (url: string) => fetch(url, {cache: 'no-store'}).then(r => (r.ok ? r.json() : null)).catch(() => null);

/** Loads both local engine outputs once. `loaded` turns true even when both are missing. */
export function useLocalData(): {snapshot: Snapshot | null; corridor: LiveCorridor | null; project: ProjectSummary | null; loaded: boolean} {
  const [s, set] = useState<{snapshot: Snapshot | null; corridor: LiveCorridor | null; loaded: boolean}>({snapshot: null, corridor: null, loaded: false});
  useEffect(() => {
    let live = true;
    Promise.all([getJson(SNAPSHOT_URL), getJson(CORRIDOR_URL)]).then(([a, b]) => live && set({snapshot: parseSnapshot(a), corridor: parseCorridor(b), loaded: true}));
    return () => { live = false; };
  }, []);
  return {...s, project: s.loaded ? deriveProject(s.snapshot, s.corridor) : null};
}
