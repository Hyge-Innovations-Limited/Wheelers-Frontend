import type { AdminUserRow } from "@/lib/admin-api";

/**
 * The Users page's date & time controls. Everything here is pure so the page
 * can filter and sort the directory on the client, whatever the server's list
 * endpoint supports. Days are Lagos days (UTC+1, no daylight saving), as they
 * are everywhere else in the admin.
 */

export type UserDateField = "joined" | "lastRide";
export type UserDateRange = "all" | "today" | "7d" | "30d" | "90d" | "month" | "custom";

export type UserSort =
  | "recent"
  | "oldest"
  | "lastRide"
  | "lastRideOldest"
  | "rides"
  | "spend"
  | "name";

export const USER_DATE_FIELDS: Array<{ value: UserDateField; label: string }> = [
  { value: "joined", label: "Joined date & time" },
  { value: "lastRide", label: "Last ride date & time" },
];

export const USER_DATE_RANGES: Array<{ value: UserDateRange; label: string }> = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom date & time" },
];

export const USER_SORTS: Array<{ value: UserSort; label: string }> = [
  { value: "recent", label: "Newest joined" },
  { value: "oldest", label: "Oldest joined" },
  { value: "lastRide", label: "Last ride: newest" },
  { value: "lastRideOldest", label: "Last ride: oldest" },
  { value: "rides", label: "Most rides" },
  { value: "spend", label: "Highest value" },
  { value: "name", label: "Name A–Z" },
];

const DAY_MS = 86_400_000;

function lagosDay(now = Date.now()): string {
  return new Date(now + 3_600_000).toISOString().slice(0, 10);
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function startOfLagosDay(day: string): number {
  return Date.parse(`${day}T00:00:00+01:00`);
}

/** A Lagos datetime-local value (YYYY-MM-DDTHH:mm) as epoch milliseconds. */
export function lagosInputMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!match) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const [, day, hour = "00", minute = "00"] = match;
  const ms = Date.parse(`${day}T${hour}:${minute}:00+01:00`);
  return Number.isFinite(ms) ? ms : null;
}

/** Epoch milliseconds as the datetime-local value shown for Lagos. */
export function lagosInputValue(ms: number): string {
  return new Date(ms + 3_600_000).toISOString().slice(0, 16);
}

/** Accessible range names for the Users page's date & time filter. */
export interface UserDateBounds {
  fromMs: number | null;
  toMs: number | null;
}

export function userDateBounds(
  range: UserDateRange,
  customFrom: string,
  customTo: string,
  now = Date.now(),
): UserDateBounds {
  if (range === "all") return { fromMs: null, toMs: null };
  if (range === "custom") {
    const fromMs = lagosInputMs(customFrom);
    const toStart = lagosInputMs(customTo);
    // A datetime-local has minute precision: include everything in that minute.
    return { fromMs, toMs: toStart == null ? null : toStart + 60_000 };
  }

  const today = lagosDay(now);
  let fromDay = today;
  const toDay = shiftDay(today, 1);
  if (range === "7d") fromDay = shiftDay(today, -6);
  else if (range === "30d") fromDay = shiftDay(today, -29);
  else if (range === "90d") fromDay = shiftDay(today, -89);
  else if (range === "month") fromDay = `${today.slice(0, 8)}01`;
  return { fromMs: startOfLagosDay(fromDay), toMs: startOfLagosDay(toDay) };
}

export function userDateBoundsActive(bounds: UserDateBounds): boolean {
  return bounds.fromMs != null || bounds.toMs != null;
}

function inBounds(iso: string | null | undefined, bounds: UserDateBounds): boolean {
  if (!userDateBoundsActive(bounds)) return true;
  if (!iso) return false;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return false;
  if (bounds.fromMs != null && at < bounds.fromMs) return false;
  if (bounds.toMs != null && at >= bounds.toMs) return false;
  return true;
}

export function userDateIso(row: AdminUserRow, field: UserDateField): string | null {
  return field === "lastRide" ? row.lastRideAt : row.createdAt;
}

export function matchesUserDate(
  row: AdminUserRow,
  field: UserDateField,
  bounds: UserDateBounds,
): boolean {
  return inBounds(userDateIso(row, field), bounds);
}

function timeOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
}

function newestFirst(a: AdminUserRow, b: AdminUserRow): number {
  return (timeOf(b.createdAt) ?? -Infinity) - (timeOf(a.createdAt) ?? -Infinity);
}

function numberValue(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function userRideCount(row: AdminUserRow): number {
  return row.isDriver ? row.driverTotalRides ?? 0 : row.ridesCompleted;
}

export function userValueNgn(row: AdminUserRow): number {
  return row.isDriver ? numberValue(row.driverEarningsNgn) : numberValue(row.totalSpentNgn);
}

export function sortUsers(rows: AdminUserRow[], sort: UserSort): AdminUserRow[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    let diff = 0;
    switch (sort) {
      case "oldest":
        diff = (timeOf(a.createdAt) ?? Infinity) - (timeOf(b.createdAt) ?? Infinity);
        break;
      case "lastRide":
      case "lastRideOldest": {
        const ta = timeOf(a.lastRideAt);
        const tb = timeOf(b.lastRideAt);
        if (ta == null && tb == null) diff = 0;
        else if (ta == null) diff = 1;
        else if (tb == null) diff = -1;
        else diff = sort === "lastRide" ? tb - ta : ta - tb;
        break;
      }
      case "rides":
        diff = userRideCount(b) - userRideCount(a);
        break;
      case "spend":
        diff = userValueNgn(b) - userValueNgn(a);
        break;
      case "name": {
        const name = (row: AdminUserRow) => (row.name || row.username || row.phone || "").trim();
        diff = name(a).localeCompare(name(b), "en", { sensitivity: "base" });
        break;
      }
      case "recent":
      default:
        diff = 0;
        break;
    }
    return diff !== 0 ? diff : newestFirst(a, b);
  });
  return copy;
}

/** "1 Dec 2026, 09:00 – 30 Dec 2026, 18:00", or All time. */
export function describeUserDateBounds(range: UserDateRange, bounds: UserDateBounds): string {
  if (range === "all" || !userDateBoundsActive(bounds)) return "All time";
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString("en-GB", {
      timeZone: "Africa/Lagos",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  if (bounds.fromMs != null && bounds.toMs != null) {
    return `${fmt(bounds.fromMs)} – ${fmt(bounds.toMs - 60_000)}`;
  }
  if (bounds.fromMs != null) return `From ${fmt(bounds.fromMs)}`;
  return `Until ${fmt(bounds.toMs! - 60_000)}`;
}
