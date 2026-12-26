import { AdminApiError, adminFetch } from "@/lib/admin-api";

/** The admin inbox: support@ and hello@ on our own mail server (api-gateway http/admin-mail.route.ts). */
export type BoxId = "support" | "hello";
export type Folder = "inbox" | "sent" | "junk" | "trash";
/** A folder on the mail server, or Many: the sends to many people. */
export type View = Folder | "many";
export interface Person { name: string | null; email: string }
export interface Box { id: BoxId; address: string; name: string; unread: number; error: string | null }
export interface Boxes { boxes: Box[]; canSend: boolean; connected: boolean }
export interface ThreadRow { threadId: string; subject: string; from: Person[]; to: Person[]; preview: string; receivedAt: string | null; hasAttachment: boolean; count: number; unread: boolean }
export interface ThreadList { folder: Folder; total: number; from: number; pageSize: number; threads: ThreadRow[] }
export interface Attachment { blobId: string; name: string; type: string; size: number }
export interface Account { name: string | null; role: "driver" | "rider"; userId: string | null }
export interface Message { id: string; from: Person[]; to: Person[]; cc: Person[]; date: string | null; mine: boolean; sentBy: string | null; account?: Account | null; bulk?: boolean; seen: boolean; junk: boolean; trash: boolean; text: string | null; html: string | null; attachments: Attachment[] }
export interface Thread { threadId: string; subject: string; messages: Message[] }

/** Sending to many people (each gets their own copy, sent in the background). */
export interface BulkFilter { role: "all" | "driver" | "rider"; papers?: string; device?: string; joinedFrom?: string; joinedTo?: string }
export interface BulkSelection { filter: BulkFilter | null; picked: string[]; csv: string | null }
export interface BulkPreview { count: number; tooMany: boolean; max: number; sample: Array<{ email: string; name: string | null; role: "driver" | "rider" | null }>; skippedCount: number; skipped: Array<{ line: number | null; value: string; reason: string }> }
export interface PickPerson { email: string; name: string | null; isDriver: boolean }
export interface BulkSend { id: string; subject: string; total: number; sent: number; failed: number; status: "SENDING" | "DONE" | "STOPPED"; pausedReason: string | null; nextAt: string; byName: string; createdAt: string; doneAt: string | null; tracked?: boolean; opened?: number | null; clicked?: number | null }
export interface BulkPersonRow { id: string; email: string; name: string | null; userId: string | null; status: string; error: string | null; sentAt: string | null; openedAt: string | null; openCount: number; clickedAt: string | null; clickCount: number }
export interface BulkCounts { all: number; opened: number; clicked: number; notOpened: number; failed: number }
export type BulkShow = "all" | "opened" | "clicked" | "not_opened" | "failed";
export interface BulkPeople { show: BulkShow; q: string; counts: BulkCounts; people: BulkPersonRow[] }
export interface BulkPerson { person: BulkPersonRow; sendId: string; tracked: boolean; copy: { subject: string; text: string; html: string }; threadId: string | null }

export async function mailPost<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await adminFetch(`/admin/mail${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new AdminApiError("No connection. Nothing was sent.", 0);
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new AdminApiError(json?.error ?? "That did not work.", res.status, Boolean(json?.error));
  return json as T;
}

/** An attachment, always saved as a file (never opened in the page). */
export async function downloadFile(box: BoxId, file: Attachment): Promise<void> {
  const res = await adminFetch(`/admin/mail/${box}/files/${encodeURIComponent(file.blobId)}?name=${encodeURIComponent(file.name)}`);
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new AdminApiError(json?.error ?? "Could not get that file.", res.status);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const who = (p: Person | undefined) => (p ? p.name?.trim() || p.email : "Unknown");
export const fullWho = (p: Person) => (p.name?.trim() ? `${p.name.trim()} <${p.email}>` : p.email);

const lagos = (iso: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...opts }).format(new Date(iso));

/** Today: the time. This year: day and month. Older: with the year. */
export function shortWhen(iso: string | null): string {
  if (!iso) return "";
  const day = (d: Date | string) => lagos(typeof d === "string" ? d : d.toISOString(), { year: "numeric", month: "2-digit", day: "2-digit" });
  if (day(iso) === day(new Date())) return lagos(iso, { hour: "2-digit", minute: "2-digit" });
  const sameYear = lagos(iso, { year: "numeric" }) === lagos(new Date().toISOString(), { year: "numeric" });
  return lagos(iso, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

export const longWhen = (iso: string | null) => (iso ? lagos(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * An email's own HTML, for a sandboxed frame: no scripts, no forms, no pictures
 * or fonts from the internet (they tell the sender it was opened), links open in
 * a new tab.
 */
export function safeHtml(html: string): string {
  const csp = "default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'; font-src data:";
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{margin:0;padding:12px;font:15px/1.5 -apple-system,system-ui,sans-serif;color:#1a1a1a;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>${html}`;
}
