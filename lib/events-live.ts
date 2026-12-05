import { EVENTS, isDecember, upcomingEvents, withLive, type LiveEvent, type LiveEvents } from "./events";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

/** How often the page asks the worker's list again, in seconds. */
export const EVENTS_REVALIDATE = 900;

/** Only the ticket sites the worker reads: a link to anywhere else is not shown, whatever sends it. */
const TICKET_HOSTS = new Set(["www.nairabox.com", "tivavo.com"]);
const https = (value: unknown, hosts?: Set<string>) => {
  if (typeof value !== "string" || value.length > 600) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (!hosts || hosts.has(url.host)) ? value : null;
  } catch {
    return null;
  }
};
const words = (value: unknown, max: number) => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null);

/** One event from the API, or null when anything about it is not as expected. */
function liveEvent(raw: unknown): LiveEvent | null {
  if (typeof raw !== "object" || raw === null) return null;
  const e = raw as Record<string, unknown>;
  const id = words(e.id, 160);
  const name = words(e.name, 140);
  const venue = words(e.venue, 120);
  const area = words(e.area, 60);
  const ticketUrl = https(e.ticketUrl, TICKET_HOSTS);
  if (!id || !/^[\w-]+$/.test(id) || !name || !venue || !area || !ticketUrl) return null;
  if (e.kind !== "party" && e.kind !== "conference") return null;
  if (typeof e.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || typeof e.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)) return null;
  const priceNgn = typeof e.priceNgn === "number" && Number.isFinite(e.priceNgn) && e.priceNgn >= 0 ? e.priceNgn : null;
  return {
    id, kind: e.kind, name, date: e.date, time: e.time, venue, area, ticketUrl,
    price: priceNgn === null ? null : words(e.price, 40), priceNgn, soldOut: e.soldOut === true, image: https(e.image),
  };
}

/** What the API sent, checked line by line. Exported for the check. */
export function readLive(body: unknown): LiveEvents | null {
  if (typeof body !== "object" || body === null) return null;
  const { events, off } = body as { events?: unknown; off?: unknown };
  if (!Array.isArray(events) || !Array.isArray(off)) return null;
  return {
    events: events.map(liveEvent).filter((event): event is LiveEvent => event !== null),
    off: off.filter((link): link is string => typeof link === "string"),
  };
}

/**
 * The worker's list, or null when it cannot be had (the API away, slow, or not yet carrying events): the page then
 * shows the list as written. Building the site never waits on the API.
 */
async function liveEvents(): Promise<LiveEvents | null> {
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  try {
    const res = await fetch(`${API_BASE}/events`, { next: { revalidate: EVENTS_REVALIDATE }, signal: AbortSignal.timeout(5000) });
    return res.ok ? readLive(await res.json()) : null;
  } catch {
    return null;
  }
}

/** What the page shows at this moment: the events still to come, and whether it is December in Lagos. */
export async function eventsNow() {
  const live = await liveEvents();
  const now = Date.now();
  return { events: upcomingEvents(now, withLive(EVENTS, live)), december: isDecember(now) };
}
