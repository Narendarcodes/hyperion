import {useEffect, useState} from 'react';
import {parseSnapshot, SNAPSHOT_URL, type Snapshot} from './lineage';

/** Loads the local snapshot once; null when absent (screens then show Sample / UNVERIFIED data). */
export function useSnapshot(): {snapshot: Snapshot | null; loaded: boolean} {
  const [state, setState] = useState<{snapshot: Snapshot | null; loaded: boolean}>({snapshot: null, loaded: false});
  useEffect(() => {
    let live = true;
    fetch(SNAPSHOT_URL, {cache: 'no-store'})
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(j => live && setState({snapshot: parseSnapshot(j), loaded: true}));
    return () => {
      live = false;
    };
  }, []);
  return state;
}
