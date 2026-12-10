/**
 * Which app store a phone belongs to (Timi, 10 Dec 2026: wheelersng.com/download sends each phone straight to its
 * store). From the browser's own words (its user agent), read on the server by Next's userAgent():
 *   iOS (iPhone, iPod, an iPad in phone mode) → the App Store
 *   Android → Google Play
 *   anything else (a computer, a link-preview bot, an iPad asking for the desktop site) → null: the page with both
 *   buttons, where the iPad is caught in the browser (app/download/ipad-to-app-store.tsx).
 */
export type Store = "app-store" | "play-store";

export function storeFor(os: { name?: string } | undefined): Store | null {
  // The phone's system decides, even when the browser also looks like a bot: a link tapped inside an app's own
  // browser (WhatsApp, Instagram) carries the app's name and can read as a bot, but it is a phone. A link preview
  // fetcher names no phone system, so it gets the page (and its title and description).
  const name = (os?.name ?? "").toLowerCase();
  if (name === "ios") return "app-store";
  if (name === "android") return "play-store";
  return null;
}

/** In the browser: an iPad asking for the desktop site says "Mac", but a Mac has no touch screen. */
export function isIpadAsMac(platform: string, maxTouchPoints: number): boolean {
  return platform === "MacIntel" && maxTouchPoints > 1;
}
