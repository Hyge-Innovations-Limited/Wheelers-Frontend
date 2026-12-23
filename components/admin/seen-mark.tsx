"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useAdminSession } from "@/lib/admin-session";

/**
 * The visible watermark (Timi, 23 Dec 2026): the name of the admin looking, and the time, written across every
 * admin page and, darker, across every document. A screenshot or a photo of the screen carries the name of
 * whoever took it, right on the phone numbers, emails and papers it shows. The faint hidden mark (screen-guard.tsx)
 * stays under it, for a picture someone has cropped or cleaned.
 */

/** The admin's name and the time to the minute, Lagos time: "Juwon Owoeye · 23 Dec 2026, 23:56". */
export function seenText(name: string, at: Date): string {
  const when = at.toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const who = name.replace(/\s+/g, " ").trim().slice(0, 40) || "Admin";
  return `${who} · ${when}`;
}

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** One tile of the pattern: the line twice, offset, so every part of the screen sits close to a copy. */
export function seenTile(text: string, strong: boolean): string {
  const t = escapeXml(text);
  const w = strong ? 300 : 340;
  const h = strong ? 140 : 170;
  const style = strong
    ? "font: 700 15px -apple-system, Segoe UI, sans-serif; fill: rgba(255,255,255,0.42); stroke: rgba(13,13,13,0.30); stroke-width: 0.8px; paint-order: stroke;"
    : "font: 600 13px -apple-system, Segoe UI, sans-serif; fill: rgba(13,13,13,0.075);";
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>` +
    `<g transform='rotate(-22 ${w / 2} ${h / 2})' style='${style}'>` +
    `<text x='${w * 0.04}' y='${h * 0.36}'>${t}</text>` +
    `<text x='${w * 0.46}' y='${h * 0.86}'>${t}</text>` +
    `</g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

/** The minute now, ticking, so the time on the mark stays true while a page is left open. */
function useMinute(): Date {
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const clock = setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 20_000);
    return () => clearInterval(clock);
  }, []);
  return new Date(minute * 60_000);
}

function useSeenName(): string | null {
  const { admin } = useAdminSession();
  if (!admin) return null;
  return admin.name?.trim() || admin.username || null;
}

/** Across the whole page, light enough to read through. */
export function SeenLayer({ name }: { name: string | null }) {
  const at = useMinute();
  if (!name) return null;
  return <div className="admin-seen" style={{ backgroundImage: seenTile(seenText(name, at), false) }} aria-hidden />;
}

/** A small strip for a phone number or an email: the name and time written straight over it, in a line. */
export function seenStrip(text: string): string {
  const t = escapeXml(text);
  const w = Math.round(text.length * 5.6 + 18);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='12'>` +
    `<text x='2' y='9.5' style='font: 700 9.5px -apple-system, Segoe UI, sans-serif; fill: rgba(204,68,0,0.75); stroke: rgba(255,255,255,0.85); stroke-width: 2px; paint-order: stroke;'>${t}</text>` +
    `</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

/** The short form for a strip: "Ada Nwosu · 23 Dec 02:42". */
function stripText(name: string, at: Date): string {
  const when = at.toLocaleString("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  return `${name.replace(/\s+/g, " ").trim().slice(0, 28)} · ${when}`;
}

/**
 * A phone number or an email, with the admin's name and the time written right across it (Timi, 23 Dec 2026):
 * a screenshot of a number always has the name of who took it on the number itself.
 */
export function Seen({ children }: { children: ReactNode }) {
  const name = useSeenName();
  const at = useMinute();
  if (!name || children === null || children === undefined || children === "") return <>{children}</>;
  return (
    <span className="admin-seen-text">
      {children}
      <span className="admin-seen-text-ink" style={{ backgroundImage: seenStrip(stripText(name, at)) }} aria-hidden />
    </span>
  );
}

/** Darker, on a document or photo: wrap the picture in it. */
export function Marked({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const name = useSeenName();
  const at = useMinute();
  return (
    <div className="admin-marked" style={style}>
      {children}
      {name ? <div className="admin-marked-ink" style={{ backgroundImage: seenTile(seenText(name, at), true) }} aria-hidden /> : null}
    </div>
  );
}
