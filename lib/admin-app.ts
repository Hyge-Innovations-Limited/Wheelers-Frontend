import { adminFetch, sessionExpiresAt } from "@/lib/admin-api";

/**
 * The Wheelers Admin phone app shows this website in a WebView. Before the page loads, the app sets
 * `window.WheelersAdminApp = { platform, deviceName, pushToken | null }` (on Android it can land after
 * the page's first scripts), and fires `wheelers-app-push` on window each time it sets or changes it:
 * the event means "the marker is ready or the token changed". The page asks for the token with
 * `{ type: "ask-push" }` and registers it itself, with its own admin session, so the token never
 * leaves this page. On the web none of this exists and every call here does nothing.
 */

export interface AdminAppInfo {
  platform: string;
  deviceName: string;
  pushToken: string | null;
}

declare global {
  interface Window {
    WheelersAdminApp?: Partial<AdminAppInfo> | null;
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

export const ADMIN_APP_PUSH_EVENT = "wheelers-app-push";
/** Fired on window once the server has this phone (the Notifications card loads again). */
export const ADMIN_PUSH_REGISTERED_EVENT = "wheelers-admin-push-registered";
const ASKED_KEY = "wheelers_admin_push_asked";
const SENT_KEY = "wheelers_admin_push_sent";

export function adminApp(): AdminAppInfo | null {
  if (typeof window === "undefined") return null;
  const app = window.WheelersAdminApp;
  if (!app || typeof app !== "object") return null;
  return {
    platform: typeof app.platform === "string" ? app.platform : "",
    deviceName: typeof app.deviceName === "string" ? app.deviceName : "",
    pushToken: typeof app.pushToken === "string" && app.pushToken ? app.pushToken : null,
  };
}

function remember(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Storage can be off; at worst the app is asked again.
  }
}

function recalled(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

let askedHere = false;

/** Ask the app for notification permission, once per app session, and only when it has no token yet. */
export function askAppForPush(): void {
  const app = adminApp();
  // The app fires its event several times a load: once per session, even when storage is off.
  if (!app || app.pushToken || askedHere || recalled(ASKED_KEY)) return;
  const bridge = typeof window !== "undefined" ? window.ReactNativeWebView : undefined;
  if (!bridge || typeof bridge.postMessage !== "function") return;
  try {
    bridge.postMessage(JSON.stringify({ type: "ask-push" }));
    askedHere = true;
    remember(ASKED_KEY, "1");
  } catch {
    // The app is not listening; nothing to do.
  }
}

const inFlight = new Map<string, Promise<void>>();
// Refused (404 no admin push yet, 409): not sent again on every event, only on the next load.
const refused = new Set<string>();
// Bumped on sign out and on forget: a register still running then saves nothing.
let resets = 0;
// True while signing out: no register starts, so none can land after the DELETE.
let leaving = false;

/** The key one admin's phone is registered under (the same in the layout and on Account). */
export function adminPushKey(admin: { id?: string | null; username?: string | null } | null | undefined): string | null {
  return admin ? admin.id ?? admin.username ?? null : null;
}

/**
 * Register this phone for admin notifications. Sent once per token per signed-in admin; a 404 or 409
 * waits for the next load, anything else for the next event or load.
 */
export function registerAppPush(adminKey: string): Promise<void> {
  const app = adminApp();
  if (leaving || !app?.pushToken) return Promise.resolve();
  const sent = `${adminKey}:${app.pushToken}`;
  if (recalled(SENT_KEY) === sent || refused.has(sent)) return Promise.resolve();
  // The event and the first load can both ask at once: one request per admin and token.
  const running = inFlight.get(sent);
  if (running) return running;
  const round = resets;
  const request = (async () => {
    try {
      const res = await adminFetch("/admin/me/push-device", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expoPushToken: app.pushToken, platform: app.platform, deviceName: app.deviceName }),
      });
      if (round !== resets) return;
      if (res.ok) {
        remember(SENT_KEY, sent);
        window.dispatchEvent(new Event(ADMIN_PUSH_REGISTERED_EVENT));
      } else if (res.status === 404 || res.status === 409) {
        // No such route yet, or the server will not take this token. A 503 (the proxy) is tried again.
        refused.add(sent);
      }
    } catch {
      // Offline or the server is down: next load tries again.
    } finally {
      // After a reset the map was cleared, and the entry may already be a newer request's.
      if (round === resets) inFlight.delete(sent);
    }
  })();
  inFlight.set(sent, request);
  return request;
}

/**
 * After a password change (own, forced or forgotten) the server turns off every phone of that admin,
 * this one too: forget it was sent so the next registerAppPush goes out again. Nothing on the web.
 */
export function forgetAppPush(): void {
  if (!adminApp()) return;
  resets += 1;
  remember(SENT_KEY, null);
  refused.clear();
  // A register sent before the change may have landed before it: a new one goes out.
  inFlight.clear();
}

/** On sign out, before the session is cleared: this phone stops getting this admin's notifications. */
export async function unregisterAppPush(): Promise<void> {
  leaving = true;
  try {
    await leave();
  } finally {
    leaving = false;
  }
}

async function leave(): Promise<void> {
  const app = adminApp();
  resets += 1;
  remember(SENT_KEY, null);
  remember(ASKED_KEY, null);
  askedHere = false;
  refused.clear();
  if (!app?.pushToken) return;
  // A session already over would only get a 401 (and the "session ended" page), so nothing is sent.
  // The server does not drop the device when a session ends: this phone keeps getting this admin's
  // notifications until the device is removed on the server.
  const expiresAt = sessionExpiresAt();
  if (expiresAt !== null && Date.now() >= expiresAt) return;
  // One 4 s budget for both steps below.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    // A register still running would land after the DELETE and give this phone back to the admin
    // who is signing out, so it finishes first.
    const timeUp = new Promise<void>((resolve) => controller.signal.addEventListener("abort", () => resolve(), { once: true }));
    await Promise.race([Promise.allSettled([...inFlight.values()]), timeUp]);
    inFlight.clear();
    await adminFetch("/admin/me/push-device", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expoPushToken: app.pushToken }),
      signal: controller.signal,
    });
  } catch {
    // Sign out goes ahead anyway.
  } finally {
    clearTimeout(timer);
  }
}

/** For useSyncExternalStore: the marker can arrive (or its token change) after the page has drawn. */
export function subscribeAdminApp(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(ADMIN_APP_PUSH_EVENT, onChange);
  return () => window.removeEventListener(ADMIN_APP_PUSH_EVENT, onChange);
}
