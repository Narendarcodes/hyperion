/**
 * Projects welcome hero (owner 5 Dec 2026): a top-down aerial highway with traffic moving in both
 * carriageways. Pure CSS transforms on local images (public/welcome/*.webp, generated for Hyperion,
 * no stock/third-party art). Vehicles are decorative only and carry no data.
 * Reduced motion: the CSS pauses every vehicle (see .hy-hw__veh in styles.css).
 */
import type {CSSProperties} from 'react';

type Veh = {kind: 'truck' | 'bus' | 'car' | 'tipper'; lane: 0 | 1 | 2 | 3; len: number; dur: number; delay: number};

// Lane centres as % of scene height, measured on highway-a/b.webp (two lanes per carriageway).
// Lanes 0-1: top carriageway, traffic to the left. Lanes 2-3: bottom carriageway, traffic to the right.
export const LANE_Y = [37.5, 44, 56.5, 63] as const;

// len = vehicle length as % of scene width (car ~4.5 m, bus ~12 m on a ~3.5 m lane).
const TRAFFIC: Veh[] = [
  {kind: 'car', lane: 2, len: 3.4, dur: 11, delay: 0},
  {kind: 'truck', lane: 3, len: 8.5, dur: 22, delay: -6},
  {kind: 'bus', lane: 2, len: 7.6, dur: 15, delay: -9},
  {kind: 'tipper', lane: 3, len: 5.6, dur: 19, delay: -15},
  {kind: 'car', lane: 3, len: 3.4, dur: 16, delay: -2},
  {kind: 'car', lane: 1, len: 3.4, dur: 12, delay: -4},
  {kind: 'truck', lane: 0, len: 8.5, dur: 24, delay: -12},
  {kind: 'bus', lane: 1, len: 7.6, dur: 17, delay: -1},
  {kind: 'tipper', lane: 0, len: 5.6, dur: 20, delay: -3},
  {kind: 'car', lane: 1, len: 3.4, dur: 13, delay: -10},
];

export function HighwayScene({children}: {children?: React.ReactNode}) {
  return (
    <div className="hy-hw" role="img" aria-label="Aerial view of a four-lane national highway with traffic">
      <div className="hy-hw__road" aria-hidden="true">
        <img src="/welcome/highway-a.webp" alt="" />
        <img src="/welcome/highway-b.webp" alt="" />
      </div>
      <div className="hy-hw__traffic" aria-hidden="true">
        {TRAFFIC.map((v, i) => {
          const leftward = v.lane < 2;
          const style = {
            '--y': `${LANE_Y[v.lane]}%`, '--len': `${v.len}%`, '--dur': `${v.dur}s`, '--delay': `${v.delay}s`,
          } as CSSProperties;
          return <img key={i} className={`hy-hw__veh${leftward ? ' hy-hw__veh--left' : ''}`} style={style} src={`/welcome/veh-${v.kind}.webp`} alt="" />;
        })}
      </div>
      <div className="hy-hw__shade" aria-hidden="true" />
      {children ? <div className="hy-hw__content">{children}</div> : null}
    </div>
  );
}
