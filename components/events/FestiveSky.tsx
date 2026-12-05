import type { CSSProperties } from "react";

/**
 * December, behind the whole events page: snow drifting down and, every so often, Santa's sleigh crossing. It is
 * background: pale, behind every card and word, never in the way of a tap. Nothing here is random, so the page the
 * server draws and the one the phone draws are the same.
 */
const FLAKES = [
  { left: 4, size: 7, fall: 19, wait: -3, drift: 28 },
  { left: 11, size: 5, fall: 26, wait: -14, drift: -22 },
  { left: 18, size: 9, fall: 22, wait: -9, drift: 34 },
  { left: 26, size: 6, fall: 30, wait: -21, drift: -30 },
  { left: 33, size: 8, fall: 18, wait: -6, drift: 20 },
  { left: 41, size: 5, fall: 27, wait: -17, drift: -26 },
  { left: 48, size: 10, fall: 24, wait: -1, drift: 30 },
  { left: 55, size: 6, fall: 21, wait: -12, drift: -18 },
  { left: 62, size: 8, fall: 29, wait: -24, drift: 26 },
  { left: 69, size: 5, fall: 20, wait: -8, drift: -32 },
  { left: 76, size: 9, fall: 25, wait: -19, drift: 22 },
  { left: 83, size: 6, fall: 23, wait: -4, drift: -24 },
  { left: 90, size: 7, fall: 28, wait: -15, drift: 30 },
  { left: 96, size: 5, fall: 22, wait: -10, drift: -20 },
];

/** One reindeer at full stretch, facing right, drawn from its own corner. */
function Reindeer({ x, y, lead }: { x: number; y: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="we-deer">
        <ellipse cx={30} cy={30} rx={20} ry={8.5} />
        <path d="M43 25 L53 9 L64 7 Q69 9 66 14 L58 16 L51 32 Z" />
        <path d="M12 27 L6 21" fill="none" strokeWidth={3.5} />
        <g fill="none" strokeWidth={3.5}>
          <path d="M45 33 L59 41 L62 47" />
          <path d="M40 36 L50 47 L49 53" />
          <path d="M15 33 L2 40 L-3 46" />
          <path d="M19 36 L10 48 L5 52" />
        </g>
        <g fill="none" strokeWidth={2.2}>
          <path d="M57 7 L53 -7 M54 -2 L48 -6 M55.5 2 L61 -4" />
          <path d="M61 7 L62 -4 M61.6 0 L66 -3" />
        </g>
        {lead ? <circle className="we-deer-nose" cx={68} cy={11} r={3} /> : null}
      </g>
    </g>
  );
}

function Sleigh() {
  return (
    <svg className="we-santa-art" viewBox="-44 -14 356 124" aria-hidden="true">
      <g className="we-santa-trail">
        <path d="M-30 70 l2.5 6 l6 2.5 l-6 2.5 l-2.5 6 l-2.5 -6 l-6 -2.5 l6 -2.5 Z" />
        <path d="M-12 52 l2 4.5 l4.5 2 l-4.5 2 l-2 4.5 l-2 -4.5 l-4.5 -2 l4.5 -2 Z" />
        <path d="M-22 92 l1.6 3.6 l3.6 1.6 l-3.6 1.6 l-1.6 3.6 l-1.6 -3.6 l-3.6 -1.6 l3.6 -1.6 Z" />
      </g>
      <g className="we-santa-ink">
        {/* The reins. */}
        <path d="M86 70 Q130 62 176 58 Q214 50 252 44" fill="none" strokeWidth={1.8} />
        {/* The sleigh: a tall back, the seat, the front curling up; then its runner. */}
        <g transform="translate(8 40)">
          <circle cx={22} cy={14} r={15} />
          <path d="M16 0 L20 -7 L26 -7 L28 0 Z" />
          <path d="M6 12 Q2 12 3 17 L10 44 Q13 54 24 54 L86 54 Q102 54 105 38 Q106 28 98 28 Q91 28 91 36 Q91 43 83 43 L42 43 Q32 43 30 32 L27 12 Z" />
          <path d="M8 66 L94 66 Q108 66 110 54 M28 54 L28 66 M80 54 L80 66" fill="none" strokeWidth={3.2} />
          {/* Santa: the coat, the arm on the reins, the head and beard. */}
          <path d="M40 43 Q36 22 50 17 Q64 19 64 34 L64 43 Z" />
          <path d="M58 28 L78 30" fill="none" strokeWidth={6} />
          <circle cx={54} cy={10} r={8} />
          <path d="M48 12 Q54 28 63 13 Z" />
        </g>
        <Reindeer x={128} y={34} />
        <Reindeer x={206} y={20} lead />
      </g>
      {/* The hat, the one bit of colour. */}
      <g className="we-santa-hat" transform="translate(8 40)">
        <path d="M46 6 Q50 -10 66 -6 Q60 -1 61 7 Z" />
        <circle cx={67} cy={-6} r={3.2} />
      </g>
    </svg>
  );
}

export default function FestiveSky() {
  return (
    <div className="we-sky" aria-hidden="true">
      {FLAKES.map((flake) => (
        <span
          key={flake.left}
          className="we-flake"
          style={{
            left: `${flake.left}%`,
            width: flake.size,
            height: flake.size,
            animationDuration: `${flake.fall}s`,
            animationDelay: `${flake.wait}s`,
            "--we-drift": `${flake.drift}px`,
          } as CSSProperties}
        />
      ))}
      <div className="we-santa">
        <div className="we-santa-bob">
          <Sleigh />
        </div>
      </div>
    </div>
  );
}
