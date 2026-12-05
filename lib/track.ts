/**
 * A tap worth counting, sent to Microsoft Clarity (loaded in app/layout.tsx): the name shows under custom events
 * there, and `about` as tags to filter by. Never in the way of the tap: when Clarity is blocked or not yet loaded,
 * nothing happens.
 */
export function track(name: string, about: Record<string, string> = {}) {
  try {
    const clarity = (window as unknown as { clarity?: (...args: string[]) => void }).clarity;
    if (typeof clarity !== "function") return;
    for (const [key, value] of Object.entries(about)) clarity("set", key, value);
    clarity("event", name);
  } catch {
    /* counting must never break the page */
  }
}
