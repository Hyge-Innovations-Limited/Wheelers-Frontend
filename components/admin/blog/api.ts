import { AdminApiError, adminFetch, adminJson, getToken } from "@/lib/admin-api";
import type { BlogNode } from "@/lib/blog";

export type Status = "draft" | "scheduled" | "live";
export interface ListedPost { id: string; title: string; slug: string; category: string; coverId: string | null; status: Status; changed: boolean; publishedAt: string | null; liveSlug: string | null; updatedByName: string; updatedAt: string }
export interface Fields { title: string; slug: string; summary: string; category: string; coverId: string | null; coverAlt: string; body: BlogNode }
export interface FullPost extends Fields { id: string; status: Status; changed: boolean; publishedAt: string | null; liveSlug: string | null; draftNumber: number; updatedByName: string; updatedAt: string; minutes: number }

export class StaleError extends Error {
  constructor(readonly by: string, readonly draftNumber: number) { super(`${by} saved a newer version of this post.`); }
}

/** A POST whose "someone saved since" (409 STALE) is told apart from any other refusal. */
export async function blogPost<T>(path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await adminFetch(`/admin/blog${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new AdminApiError("No connection. Your words are kept on this computer.", 0);
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string; code?: string; by?: string; draftNumber?: number }) | null;
  if (res.status === 409 && json?.code === "STALE") throw new StaleError(json.by ?? "Someone", json.draftNumber ?? 0);
  if (!res.ok) throw new AdminApiError(json?.error ?? "That did not work.", res.status);
  return json as T;
}
export const blogGet = <T,>(path: string) => adminJson<T>(`/admin/blog${path}`);

/** The public pages, read again now. False: they catch up within a minute by themselves. */
export async function refreshSite(): Promise<boolean> {
  try {
    const res = await fetch("/api/blog/refresh", { method: "POST", headers: { authorization: `Bearer ${getToken() ?? ""}` } });
    return res.ok;
  } catch {
    return false;
  }
}

const readFile = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** The photo, small enough to send from a slow connection (any type this browser can open), as a JPEG. */
async function smaller(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  } catch {
    return readFile(file);
  }
}

export async function uploadPhoto(file: File): Promise<{ id: string; width: number; height: number }> {
  return (await blogPost<{ image: { id: string; width: number; height: number } }>("/images", { image: await smaller(file) })).image;
}

export const lagosTime = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
/** A <input type="datetime-local"> value, read as Lagos time (no daylight saving there). */
export const fromLagosInput = (value: string): string | null => {
  const at = Date.parse(`${value}:00+01:00`);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
};
export const toLagosInput = (at: Date) => new Date(at.getTime() + 3600_000).toISOString().slice(0, 16);

/* What is not saved yet, kept on this computer: a closed tab, no network or a login that ran out loses nothing. */
const keyOf = (id: string) => `wheelers.blog.unsaved.${id}`;
export function keepLocal(id: string, base: number, fields: Fields) {
  try { localStorage.setItem(keyOf(id), JSON.stringify({ base, at: Date.now(), fields })); } catch { /* full or blocked */ }
}
export function dropLocal(id: string) { try { localStorage.removeItem(keyOf(id)); } catch { /* blocked */ } }
export function readLocal(id: string): { base: number; at: number; fields: Fields } | null {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(id)) ?? "null") as { base: number; at: number; fields: Fields } | null;
    return kept && typeof kept.base === "number" && kept.fields?.body ? kept : null;
  } catch {
    return null;
  }
}
