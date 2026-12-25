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

/* Videos (2 a post, 100 MB each), sent in 10 MB pieces so a slow connection or a dropped piece does not lose it all.
   The same rules the server keeps (Wheelers-Backend blog/blog-videos.ts). */
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const VIDEOS_PER_POST = 2;
export const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm";
export const VIDEO_TOO_MANY = "A post can have 2 videos at most. Remove one to add another.";
const VIDEO_TYPES: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
const mb = (bytes: number) => Math.ceil(bytes / (1024 * 1024));

/** Why this file can't be added, before a byte is sent. Null: it can. */
export function videoProblem(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.values(VIDEO_TYPES).includes(file.type) && !VIDEO_TYPES[ext]) return "Only MP4, MOV or WebM videos can be added.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > VIDEO_MAX_BYTES) return `This video is ${mb(file.size)} MB. Videos can be 100 MB at most: trim it or save it smaller, then try again.`;
  return null;
}

const STOPPED = "The upload stopped. Check your connection and try again.";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function uploadVideo(file: File, onProgress: (percent: number) => void): Promise<{ id: string }> {
  const problem = videoProblem(file);
  if (problem) throw new AdminApiError(problem, 400);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = Object.values(VIDEO_TYPES).includes(file.type) ? file.type : VIDEO_TYPES[ext] ?? "";
  let started: { video: { id: string }; pieceBytes: number; pieces: number };
  try {
    started = await blogPost("/videos", { sizeBytes: file.size, type });
  } catch (error) {
    throw error instanceof AdminApiError && error.status === 0 ? new AdminApiError(STOPPED, 0) : error;
  }
  const { id } = started.video;
  const sent: Array<{ n: number; etag: string }> = [];
  try {
    for (let n = 1; n <= started.pieces; n++) {
      const piece = file.slice((n - 1) * started.pieceBytes, n * started.pieceBytes);
      let etag = "";
      for (let tries = 1; !etag; tries++) {
        let res: Response | null = null;
        try {
          res = await adminFetch(`/admin/blog/videos/${id}/pieces/${n}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: piece });
        } catch { /* the connection dropped: tried again */ }
        const json = res ? ((await res.json().catch(() => null)) as { etag?: string; error?: string } | null) : null;
        if (res?.ok && json?.etag) { etag = json.etag; break; }
        // A refusal (not a video, not whole) is said as it is; only a lost connection or a busy server is tried again.
        if (res && res.status >= 400 && res.status < 500) throw new AdminApiError(json?.error ?? STOPPED, res.status);
        if (tries >= 3) throw new AdminApiError(STOPPED, res?.status ?? 0);
        await wait(1500 * tries);
      }
      sent.push({ n, etag });
      onProgress(Math.round((n / started.pieces) * 100));
    }
    await blogPost(`/videos/${id}/done`, { pieces: sent });
    return { id };
  } catch (error) {
    void blogPost(`/videos/${id}/cancel`).catch(() => undefined);
    if (error instanceof AdminApiError) throw error.status === 0 ? new AdminApiError(STOPPED, 0) : error;
    throw new AdminApiError(STOPPED, 0);
  }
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
