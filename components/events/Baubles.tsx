"use client";

import type { AnimationEvent, CSSProperties, PointerEvent } from "react";

/**
 * Christmas balls hanging from the top right, as the marketer drew them. December only. Each is a pendulum: it
 * hangs from its own point on the line above, a longer string swings slower (as a real one does), it drops in when
 * the page opens (already swinging, each at its own point of the swing), and a touch or the mouse gives it a push
 * that dies away.
 *
 * Each ball is drawn around its own hanging point (the group is moved there first), so every turn is about that
 * point on any screen size, with no origin to work out.
 */
const BALLS = [
  { x: 44, drop: 74, r: 24, fill: "var(--wh-orange)", shine: "var(--wh-cream)", swing: 5, wait: 0, phase: -0.6 },
  { x: 116, drop: 128, r: 31, fill: "var(--wh-ink)", shine: "var(--wh-cream)", swing: 3.5, wait: 0.14, phase: -2.1 },
  { x: 180, drop: 52, r: 20, fill: "var(--wh-peach)", shine: "#fff", swing: 6, wait: 0.07, phase: -1.2 },
];

/** Half a swing, in seconds: it grows with the square root of the length. */
const halfSwing = (length: number) => 0.19 * Math.sqrt(length);

const push = (touch: PointerEvent<SVGGElement>) => touch.currentTarget.classList.add("is-pushed");
const settled = (done: AnimationEvent<SVGGElement>) => {
  if (done.animationName === "we-push") done.currentTarget.classList.remove("is-pushed");
};

export default function Baubles() {
  return (
    <svg className="we-balls" viewBox="0 0 220 200" aria-hidden="true">
      {BALLS.map((ball) => {
        const length = ball.drop + ball.r;
        return (
          <g key={ball.x} transform={`translate(${ball.x} 0)`}>
            <g className="we-ball-drop" style={{ animationDelay: `${ball.wait}s` }}>
              <g className="we-ball-push" onPointerEnter={push} onAnimationEnd={settled}>
                <g
                  className="we-ball-sway"
                  style={{ "--we-swing": `${ball.swing}deg`, animationDuration: `${halfSwing(length).toFixed(2)}s`, animationDelay: `${ball.phase}s` } as CSSProperties}
                >
                  <line x1={0} y1={0} x2={0} y2={ball.drop - 8} stroke="var(--wh-ink)" strokeWidth={2.5} />
                  <rect x={-7} y={ball.drop - 9} width={14} height={9} rx={2} fill="var(--wh-ink)" />
                  <circle className="we-ball-body" cx={0} cy={length} r={ball.r} fill={ball.fill} stroke="var(--wh-ink)" strokeWidth={2.5} />
                  <path
                    d={`M ${-ball.r * 0.55} ${ball.drop + ball.r * 0.75} A ${ball.r * 0.62} ${ball.r * 0.62} 0 0 1 ${-ball.r * 0.1} ${ball.drop + ball.r * 0.36}`}
                    fill="none"
                    stroke={ball.shine}
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                </g>
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
