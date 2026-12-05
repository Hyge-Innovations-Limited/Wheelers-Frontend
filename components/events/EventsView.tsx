import LandingFooter from "@/components/landing/LandingFooter";
import LandingNav from "@/components/landing/LandingNav";
import type { PartyEvent } from "@/lib/events";
import EventList from "./EventList";

/** Christmas balls hanging from the top right, as the marketer drew them. December only. */
function ChristmasBalls() {
  const balls = [
    { x: 44, drop: 74, r: 24, fill: "var(--wh-orange)" },
    { x: 116, drop: 128, r: 31, fill: "var(--wh-ink)" },
    { x: 180, drop: 52, r: 20, fill: "var(--wh-peach)" },
  ];
  return (
    <svg className="we-balls" viewBox="0 0 220 200" aria-hidden="true">
      {balls.map((ball, index) => (
        <g key={ball.x} className="we-ball" style={{ transformOrigin: `${ball.x}px 0px`, animationDelay: `${index * -1.3}s` }}>
          <line x1={ball.x} y1={0} x2={ball.x} y2={ball.drop - 8} stroke="var(--wh-ink)" strokeWidth={2.5} />
          <rect x={ball.x - 7} y={ball.drop - 9} width={14} height={9} rx={2} fill="var(--wh-ink)" />
          <circle cx={ball.x} cy={ball.drop + ball.r} r={ball.r} fill={ball.fill} stroke="var(--wh-ink)" strokeWidth={2.5} />
          <path
            d={`M ${ball.x - ball.r * 0.55} ${ball.drop + ball.r * 0.75} A ${ball.r * 0.62} ${ball.r * 0.62} 0 0 1 ${ball.x - ball.r * 0.1} ${ball.drop + ball.r * 0.36}`}
            fill="none"
            stroke="var(--wh-cream)"
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}

export default function EventsView({ events, december }: { events: PartyEvent[]; december: boolean }) {
  return (
    <div className="we">
      <LandingNav home="/" />
      <main className="we-main">
        <div className={`wh-container we-head${december ? " we-head--balls" : ""}`}>
          {december ? <ChristmasBalls /> : null}
          <h1>Lagos parties this <span className="wh-serif">December</span></h1>
          <p>Get your ticket. Book your ride on WhatsApp.</p>
        </div>
        <div className="wh-container we-list">
          <EventList events={events} />
        </div>
      </main>
      <LandingFooter home="/" />
    </div>
  );
}
