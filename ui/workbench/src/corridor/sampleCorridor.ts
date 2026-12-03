/**
 * PLACEHOLDER corridor data ("Sample / UNVERIFIED") for Corridor v1 (UI-PLAN build-order step 6).
 * Chainages are abstract sample km 0-20, not a real NH. Documents, pages and segments are invented.
 * Fault bands are computed client-side where the sample TCS track has a segment and another
 * document track has none. That comparison stands in for a PROPOSED TCS-schedule check:
 * it is not an approved rule.
 */
export type Segment = {from: number; to: number; label: string; page: number};
export type Track = {id: string; label: string; doc: string; segments: Segment[]};

export const CORRIDOR_LENGTH_KM = 20;

export const SAMPLE_TRACKS: Track[] = [
  {id: 'tcs', label: 'TCS schedule', doc: 'Sample volume A.pdf', segments: [
    {from: 0, to: 6, label: 'Sample TCS type 1', page: 11},
    {from: 6, to: 13, label: 'Sample TCS type 2', page: 12},
    {from: 13, to: 20, label: 'Sample TCS type 3', page: 13},
  ]},
  {id: 'pavement', label: 'Pavement', doc: 'Sample volume B.pdf', segments: [
    {from: 0, to: 6, label: 'Sample crust A', page: 21},
    {from: 6, to: 10.5, label: 'Sample crust B', page: 22},
    {from: 12, to: 20, label: 'Sample crust C', page: 23},
  ]},
  {id: 'structures', label: 'Structures', doc: 'Sample drawings.pdf', segments: [
    {from: 2.4, to: 2.6, label: 'Sample culvert', page: 31},
    {from: 8.9, to: 9.3, label: 'Sample minor bridge', page: 32},
    {from: 15.1, to: 15.3, label: 'Sample culvert', page: 33},
  ]},
  {id: 'junctions', label: 'Junctions / ROW', doc: 'Sample drawings.pdf', segments: [
    {from: 0, to: 4, label: 'Sample ROW width 1', page: 41},
    {from: 4, to: 17, label: 'Sample ROW width 2', page: 42},
    {from: 17, to: 20, label: 'Sample ROW width 1', page: 43},
  ]},
  {id: 'traffic', label: 'Traffic sections', doc: 'Sample estimate.pdf', segments: [
    {from: 0, to: 9, label: 'Sample homogeneous section 1', page: 51},
    {from: 9, to: 20, label: 'Sample homogeneous section 2', page: 52},
  ]},
];

/** Sample finding markers on the chainage (ids match SAMPLE_FINDINGS in sample.ts). */
export const SAMPLE_FINDING_MARKS: {km: number; id: string; severity: 'Critical' | 'Major' | 'Minor' | 'Advisory'}[] = [
  {km: 3.2, id: 'S-001', severity: 'Critical'},
  {km: 9.1, id: 'S-002', severity: 'Critical'},
  {km: 11.2, id: 'S-003', severity: 'Major'},
  {km: 16.4, id: 'S-006', severity: 'Minor'},
];

export function segmentAt(track: Track, km: number): Segment | undefined {
  return track.segments.find(s => km >= s.from && km < s.to) ??
    (km === CORRIDOR_LENGTH_KM ? track.segments.find(s => s.to === km) : undefined);
}

/** Bands where TCS has a segment but another linear track has none (proposed check, sample only). */
export function faultBands(tracks: Track[], stepKm = 0.1): {from: number; to: number; track: string}[] {
  const tcs = tracks.find(t => t.id === 'tcs');
  if (!tcs) return [];
  const linear = tracks.filter(t => t.id === 'pavement' || t.id === 'junctions' || t.id === 'traffic');
  const bands: {from: number; to: number; track: string}[] = [];
  for (const t of linear) {
    let start: number | null = null;
    for (let i = 0; i <= Math.round(CORRIDOR_LENGTH_KM / stepKm); i++) {
      const km = +(i * stepKm).toFixed(3);
      const gap = km < CORRIDOR_LENGTH_KM && !!segmentAt(tcs, km) && !segmentAt(t, km);
      if (gap && start === null) start = km;
      if (!gap && start !== null) {
        bands.push({from: start, to: km, track: t.label});
        start = null;
      }
    }
  }
  return bands;
}

export function formatKm(km: number): string {
  const whole = Math.floor(km);
  const metres = Math.round((km - whole) * 1000);
  return `Km ${whole}+${String(metres).padStart(3, '0')}`;
}
