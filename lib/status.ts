const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

/** Made again at most every 30 seconds (the API caches its answer for as long). */
export const STATUS_REVALIDATE = 30;

export type PartStatus = "up" | "degraded" | "down";
export type DayStatus = PartStatus | "none";

export interface PublicStatus {
  generatedAt: number;
  overall: PartStatus | "unknown";
  parts: Array<{ key: string; name: string; status: PartStatus | "unknown"; uptimePct: number | null; days: Array<{ day: string; status: DayStatus }> }>;
  incidents: Array<{ parts: string[]; status: PartStatus; from: number; to: number | null; minutes: number }>;
  /** Set here: the reading is over 10 minutes old (never shown as the news). */
  stale?: boolean;
}

/** GET /status on the Wheelers API; null when it cannot be reached (the page says so). */
export async function readStatus(): Promise<PublicStatus | null> {
  try {
    const res = await fetch(`${API_BASE}/status`, { next: { revalidate: STATUS_REVALIDATE }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const body = (await res.json()) as PublicStatus;
    if (!Array.isArray(body?.parts) || !Array.isArray(body?.incidents)) return null;
    return { ...body, stale: Date.now() - body.generatedAt > 10 * 60_000 };
  } catch {
    return null;
  }
}
