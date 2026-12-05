"use client";

import { useEffect, useRef, useState } from "react";
import { SOCIAL_LINKS } from "@/lib/landing-links";
import { eventDay, eventTime, rideUrl, type PartyEvent } from "@/lib/events";

/** The socials this phone has already opened from the follow sheet. */
const FOLLOWED_KEY = "wh_followed";
const readFollowed = (): string[] => {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(FOLLOWED_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
};

/**
 * The parties, one row each: Get ticket and Book a ride. Get ticket first asks for a follow on our socials, then
 * goes to the organiser's ticket page; once every social has been opened on this phone it goes straight there.
 */
export default function EventList({ events }: { events: PartyEvent[] }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState<PartyEvent | null>(null);
  const [followed, setFollowed] = useState<string[]>([]);

  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (asked && !dialog.open) dialog.showModal();
    if (!asked && dialog.open) dialog.close();
  }, [asked]);

  const follow = (name: string) => {
    const next = followed.includes(name) ? followed : [...followed, name];
    setFollowed(next);
    try { window.localStorage.setItem(FOLLOWED_KEY, JSON.stringify(next)); } catch { /* a private window: asked again next time */ }
  };
  /** Get ticket: straight to the ticket page when this phone has opened every social; the follow sheet otherwise. */
  const getTicket = (event: PartyEvent): boolean => {
    const kept = readFollowed();
    if (SOCIAL_LINKS.every((link) => kept.includes(link.name))) return true;
    setFollowed(kept);
    setAsked(event);
    return false;
  };

  if (events.length === 0) return <p className="we-none">No parties listed right now.</p>;

  return (
    <>
      <ul className="we-table">
        {events.map((event) => {
          const day = eventDay(event.date);
          return (
            <li key={event.id} className="we-row">
              <span className="we-date">
                <span className="we-date-week">{day.weekday}</span>
                <span className="we-date-day">{day.day}</span>
                <span className="we-date-month">{day.month}</span>
              </span>
              <span className="we-words">
                <strong>{event.name}</strong>
                {event.act ? <span className="we-act">{event.act}</span> : null}
                <span className="we-where">{event.time ? `${eventTime(event.time)} · ` : ""}{event.venue}, {event.area}</span>
              </span>
              <span className="we-price">{event.price ?? ""}</span>
              <span className="we-acts">
                <a
                  href={event.ticketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wh-btn wh-btn-mono wh-btn-dark"
                  onClick={(click) => { if (!getTicket(event)) click.preventDefault(); }}
                >
                  Get ticket
                </a>
                <a href={rideUrl(event)} target="_blank" rel="noopener noreferrer" className="wh-btn wh-btn-mono wh-btn-wa">
                  <span className="wh-brand-icon wh-brand-icon--whatsapp" aria-hidden="true" />
                  Book a ride
                </a>
              </span>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={sheet}
        className="we-sheet"
        aria-labelledby="we-sheet-title"
        onClose={() => setAsked(null)}
        onClick={(click) => { if (click.target === sheet.current) setAsked(null); }}
      >
        <div className="we-sheet-in">
          <div className="we-sheet-top">
            <h2 id="we-sheet-title">Follow Wheelers</h2>
            <button type="button" className="we-sheet-x" aria-label="Close" onClick={() => setAsked(null)}>×</button>
          </div>
          <div className="we-follows">
            {SOCIAL_LINKS.map((link) => {
              const done = followed.includes(link.name);
              return (
                <a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" className={`we-follow${done ? " is-done" : ""}`} onClick={() => follow(link.name)}>
                  <span className={`wh-brand-icon wh-brand-icon--${link.icon}`} aria-hidden="true" />
                  <span className="we-follow-name">{link.name}</span>
                  <span className="we-follow-go">{done ? "✓" : "Follow"}</span>
                </a>
              );
            })}
          </div>
          {asked ? (
            <a href={asked.ticketUrl} target="_blank" rel="noopener noreferrer" className="wh-btn wh-btn-mono wh-btn-dark we-sheet-go" onClick={() => setAsked(null)}>
              Continue to tickets
            </a>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
