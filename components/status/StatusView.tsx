"use client";

import { MotionConfig } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import LandingFooter from "@/components/landing/LandingFooter";
import LandingNav from "@/components/landing/LandingNav";
import { Stagger, StaggerItem, Stamp } from "@/components/landing/motion";
import type { DayStatus, PartStatus, PublicStatus } from "@/lib/status";

const WORD: Record<PartStatus | "unknown", string> = { up: "Working", degraded: "Slow", down: "Down", unknown: "Unknown" };
const HEADLINE: Record<PublicStatus["overall"], string> = {
  up: "Everything is working",
  degraded: "Some parts are slow",
  down: "Some parts are down",
  unknown: "We can't check right now",
};
const DAY_WORD: Record<DayStatus, string> = { up: "Working", degraded: "Slow at times", down: "Down at times", none: "No data" };

const lagosTime = (at: number) => new Date(at).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" });
const lagosDate = (at: number) => new Date(at).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short" });
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

function howLong(minutes: number): string {
  if (minutes < 1) return "Under 1 min";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export default function StatusView({ status }: { status: PublicStatus | null }) {
  const router = useRouter();
  // A new reading every minute (the page itself is made again every 30 seconds).
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);

  // A reading over 10 minutes old (a cached page, a slow phone) is never shown as the news.
  const stale = status?.stale === true;
  const overall = status && !stale ? status.overall : "unknown";

  return (
    <MotionConfig reducedMotion="user">
      <div className="ws">
        <LandingNav home="/" />
        <main className="ws-main">
          <div className="wh-container ws-head">
            <h1>Wheelers <span className="wh-serif">status</span></h1>
            <Stamp onLoad className={`ws-overall ws-overall--${overall}`}>
              <span className="ws-dot" aria-hidden="true" />
              <strong role="status">{!status ? "We can't check Wheelers right now" : stale ? `Last check was at ${lagosTime(status.generatedAt)}` : HEADLINE[overall]}</strong>
              <small>{status && !stale ? `Updated ${lagosTime(status.generatedAt)}, Lagos time` : "Try again in a minute."}</small>
            </Stamp>
          </div>

          {status ? (
            <>
              <Stagger onLoad delay={0.15} gap={0.08} className="wh-container ws-parts">
                {status.parts.map((part) => (
                  <StaggerItem key={part.key} className="ws-part">
                    <div className="ws-part-top">
                      <strong>{part.name}</strong>
                      <span className={`ws-pill ws-pill--${part.status}`}>
                        <span className="ws-dot" aria-hidden="true" />
                        {WORD[part.status]}
                      </span>
                    </div>
                    <div className="ws-bars" role="img" aria-label={`${part.name}, last 90 days: ${part.uptimePct === null ? "no data yet" : `${part.uptimePct}% up`}`}>
                      {part.days.map((d, i) => (
                        <span key={d.day} className={`ws-bar ws-bar--${d.status}`} style={{ "--i": i } as React.CSSProperties} title={`${dayLabel(d.day)}: ${DAY_WORD[d.status]}`} />
                      ))}
                    </div>
                    <div className="ws-part-foot">
                      <span><span className="ws-90">90 days ago</span><span className="ws-30">30 days ago</span></span>
                      <span>{part.uptimePct === null ? "No data yet" : `${part.uptimePct}% up, 90 days`}</span>
                      <span>Today</span>
                    </div>
                  </StaggerItem>
                ))}
              </Stagger>

              <section className="wh-container ws-incidents">
                <h2>Incidents, last 90 days</h2>
                {status.incidents.length === 0 ? (
                  <p className="ws-none">No incidents in the last 90 days.</p>
                ) : (
                  <Stagger gap={0.05} className="ws-incident-list">
                    {status.incidents.map((incident) => (
                      <StaggerItem key={`${incident.from}-${incident.parts.join()}`} className={`ws-incident ws-incident--${incident.status}`}>
                        <div className="ws-incident-top">
                          <strong>{incident.parts.length === status.parts.length ? "All of Wheelers" : incident.parts.join(", ")}</strong>
                          <span className={`ws-pill ws-pill--${incident.status}`}>
                            <span className="ws-dot" aria-hidden="true" />
                            {incident.to === null ? `${WORD[incident.status]} now` : WORD[incident.status]}
                          </span>
                        </div>
                        <span className="ws-incident-when">
                          {incident.to === null
                            ? `Since ${lagosTime(incident.from)}, ${lagosDate(incident.from)}`
                            : `${lagosDate(incident.from)}, ${lagosTime(incident.from)} to ${lagosTime(incident.to)} · ${howLong(incident.minutes)}`}
                        </span>
                      </StaggerItem>
                    ))}
                  </Stagger>
                )}
              </section>
            </>
          ) : null}
        </main>
        <LandingFooter home="/" />
      </div>
    </MotionConfig>
  );
}
