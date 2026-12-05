"use client";

import { useEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { SOCIAL_LINKS } from "@/lib/landing-links";
import { eventDay, eventPrice, eventTime, rideUrl, type EventKind, type ListedEvent } from "@/lib/events";
import { track } from "@/lib/track";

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

const KINDS: { kind: EventKind; label: string }[] = [
  { kind: "party", label: "Parties" },
  { kind: "conference", label: "Conferences" },
];

/** A poster that did not load leaves the card's own tile (the event's name) showing. */
const dropPoster = (failed: SyntheticEvent<HTMLImageElement>) => { failed.currentTarget.style.display = "none"; };

/**
 * The events, one card each: the organiser's poster, the day, the price, Get ticket and Book a ride. Get ticket
 * first asks for a follow on our socials, and the way to the organiser's ticket page stays shut until every one of
 * them has been opened; after that, on this phone, Get ticket goes straight there. Each of those taps is counted
 * (lib/track). A follow itself cannot be seen from a website: opening each social is what is checked.
 */
export default function EventList({ events }: { events: ListedEvent[] }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState<ListedEvent | null>(null);
  const [followed, setFollowed] = useState<string[]>([]);
  const [kind, setKind] = useState<EventKind | "all">("all");

  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (asked && !dialog.open) dialog.showModal();
    if (!asked && dialog.open) dialog.close();
  }, [asked]);

  const follow = (name: string) => {
    track("events_follow", { social: name });
    const next = followed.includes(name) ? followed : [...followed, name];
    setFollowed(next);
    try { window.localStorage.setItem(FOLLOWED_KEY, JSON.stringify(next)); } catch { /* a private window: asked again next time */ }
  };
  /** Get ticket: straight to the ticket page when this phone has opened every social; the follow sheet otherwise. */
  const getTicket = (event: ListedEvent): boolean => {
    track("events_get_ticket", { event: event.id });
    const kept = readFollowed();
    if (SOCIAL_LINKS.every((link) => kept.includes(link.name))) {
      track("events_ticket_opened", { event: event.id });
      return true;
    }
    setFollowed(kept);
    setAsked(event);
    return false;
  };

  /**
   * Cards pop up as they come into view. The ones on screen when the page opens rise by themselves (plain CSS, so
   * nothing is ever hidden when this script does not run); the ones further down wait for the scroll.
   */
  const grid = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = grid.current;
    if (!list || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove("is-waiting");
        seen.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    for (const card of list.querySelectorAll<HTMLElement>(".we-card")) {
      if (card.getBoundingClientRect().top < window.innerHeight) continue;
      card.classList.add("is-waiting");
      seen.observe(card);
    }
    return () => {
      seen.disconnect();
      for (const card of list.querySelectorAll(".we-card.is-waiting")) card.classList.remove("is-waiting");
    };
  }, [kind]);

  if (events.length === 0) return <p className="we-none">No events listed right now.</p>;

  /** The ticket page opens only once every social has been opened from the sheet (Timi, 5 Dec: compulsory). */
  const allFollowed = SOCIAL_LINKS.every((link) => followed.includes(link.name));
  const kinds = KINDS.filter((each) => events.some((event) => event.kind === each.kind));
  const shown = kinds.length > 1 && kind !== "all" ? events.filter((event) => event.kind === kind) : events;

  return (
    <>
      {kinds.length > 1 ? (
        <div className="we-kinds" role="group" aria-label="Show">
          {[{ kind: "all" as const, label: "All" }, ...kinds].map((each) => (
            <button key={each.kind} type="button" className="we-kind-pick" aria-pressed={kind === each.kind} onClick={() => setKind(each.kind)}>
              {each.label}
            </button>
          ))}
        </div>
      ) : null}

      <ul className="we-grid" ref={grid}>
        {shown.map((event, index) => {
          const day = eventDay(event.date);
          const price = event.price ? eventPrice(event.price) : null;
          return (
            <li key={event.id} className="we-card" style={{ "--we-i": index % 3 } as CSSProperties}>
              <div className="we-poster">
                <span className="we-poster-none" aria-hidden="true">{event.name}</span>
                {event.image ? (
                  <>
                    {/* The organiser's own poster from their address: not ours to copy or resize. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="we-poster-back" src={event.image} alt="" aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={dropPoster} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="we-poster-img" src={event.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={dropPoster} />
                  </>
                ) : null}
                <span className="we-date">
                  <span className="we-date-week">{day.weekday}</span>
                  <span className="we-date-day">{day.day}</span>
                  <span className="we-date-month">{day.month}</span>
                </span>
                {event.kind === "conference" ? <span className="we-kind">Conference</span> : null}
              </div>
              <div className="we-words">
                <strong>{event.name}</strong>
                {event.act ? <span className="we-act">{event.act}</span> : null}
                <span className="we-where">{event.time ? `${eventTime(event.time)} · ` : ""}{event.venue}, {event.area}</span>
                {event.soldOut ? (
                  <span className="we-price we-price--out">Sold out</span>
                ) : price ? (
                  <span className="we-price">
                    {price.lead ? <span className="we-price-lead">{price.lead}</span> : null}
                    {price.amount}
                  </span>
                ) : null}
              </div>
              <div className="we-acts">
                <a
                  href={event.ticketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wh-btn wh-btn-mono wh-btn-dark"
                  onClick={(click) => { if (!getTicket(event)) click.preventDefault(); }}
                >
                  Get ticket
                </a>
                <a
                  href={rideUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wh-btn wh-btn-mono wh-btn-wa"
                  onClick={() => track("events_book_ride", { event: event.id })}
                >
                  <span className="wh-brand-icon wh-brand-icon--whatsapp" aria-hidden="true" />
                  Book a ride
                </a>
              </div>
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
          {asked && allFollowed ? (
            <a
              href={asked.ticketUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="wh-btn wh-btn-mono wh-btn-dark we-sheet-go"
              onClick={() => { track("events_ticket_opened", { event: asked.id }); setAsked(null); }}
            >
              Continue to tickets
            </a>
          ) : (
            <button type="button" className="wh-btn wh-btn-mono wh-btn-dark we-sheet-go" disabled>Follow all to continue</button>
          )}
        </div>
      </dialog>
    </>
  );
}
