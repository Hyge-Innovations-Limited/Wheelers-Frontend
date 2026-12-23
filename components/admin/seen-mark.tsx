"use client";

import type { CSSProperties, ReactNode } from "react";
import { useAdminSession } from "@/lib/admin-session";

/**
 * The visible watermark (Timi, 23 Dec 2026): the name of the admin looking, written across every admin page,
 * darker across every document, and right over every phone number and email. A screenshot or a photo of the
 * screen carries the name of whoever took it on the very details it shows. Only for the admins the server names
 * (ADMIN_WATERMARK) until it goes to everyone. The faint hidden mark (screen-guard.tsx) stays under it for all.
 */

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 32) || "Admin";

const asUrl = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;

/** One tile of the page or document pattern: the name twice, offset, so every part of the screen is near a copy. */
export function seenTile(name: string, strong: boolean): string {
  const t = escapeXml(cleanName(name));
  const w = strong ? 220 : 260;
  const h = strong ? 110 : 140;
  const style = strong
    ? "font: 800 17px -apple-system, Segoe UI, sans-serif; fill: rgba(255,255,255,0.45); stroke: rgba(13,13,13,0.32); stroke-width: 0.9px; paint-order: stroke;"
    : "font: 700 14px -apple-system, Segoe UI, sans-serif; fill: rgba(13,13,13,0.075);";
  return asUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>` +
      `<g transform='rotate(-22 ${w / 2} ${h / 2})' style='${style}'>` +
      `<text x='${w * 0.06}' y='${h * 0.38}'>${t}</text>` +
      `<text x='${w * 0.5}' y='${h * 0.88}'>${t}</text>` +
      `</g></svg>`,
  );
}

/** The name in a row, slightly tilted, for laying straight over a phone number or an email. */
export function seenStrip(name: string): string {
  const t = escapeXml(cleanName(name));
  const w = Math.round(t.length * 8 + 12);
  return asUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='22'>` +
      `<text x='4' y='15.5' transform='rotate(-4 ${w / 2} 11)' style='font: 800 13px -apple-system, Segoe UI, sans-serif; fill: rgba(204,68,0,0.48);'>${t}</text>` +
      `</svg>`,
  );
}

function useSeenName(): string | null {
  const { admin } = useAdminSession();
  if (!admin || admin.watermark !== true) return null;
  return admin.name?.trim() || admin.username || null;
}

/** Across the whole page, light enough to read through. */
export function SeenLayer({ name }: { name: string | null }) {
  if (!name) return null;
  return <div className="admin-seen" style={{ backgroundImage: seenTile(name, false) }} aria-hidden />;
}

/** A phone number or an email with the admin's name laid over it. */
export function Seen({ children }: { children: ReactNode }) {
  const name = useSeenName();
  if (!name || children === null || children === undefined || children === "") return <>{children}</>;
  return (
    <span className="admin-seen-text">
      {children}
      <span className="admin-seen-text-ink" style={{ backgroundImage: seenStrip(name) }} aria-hidden />
    </span>
  );
}

/** Darker, on a document or photo: wrap the picture in it. */
export function Marked({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const name = useSeenName();
  return (
    <div className="admin-marked" style={style}>
      {children}
      {name ? <div className="admin-marked-ink" style={{ backgroundImage: seenTile(name, true) }} aria-hidden /> : null}
    </div>
  );
}
