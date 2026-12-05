"use client";

import { blogFont } from "@/lib/blog-font";
import "../../styles/landing.css";
import "../../styles/events.css";

/** The events page failed to draw: say so, and offer another go. */
export default function EventsError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <div className={`wh ${blogFont.variable}`}>
      <div className="wh-container we-broken">
        <h1 className="wh-h2">This didn&apos;t load</h1>
        <button type="button" className="wh-btn wh-btn-mono wh-btn-dark" onClick={() => unstable_retry()}>Try again</button>
      </div>
    </div>
  );
}
