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

/**
 * Register this phone for admin notifications. Sent once per token per signed-in admin; a 404
 * (server without admin push yet) or a failure is left alone and tried again on the next load.
 */
export function registerAppPush(adminKey: string): Promise<void> {
  const app = adminApp();
  if (!app?.pushToken) return Promise.resolve();
  const sent = `${adminKey}:${app.pushToken}`;
  if (recalled(SENT_KEY) === sent) return Promise.resolve();
  // The event and the first load can both ask at once: one request per admin and token.
  const running = inFlight.get(sent);
  if (running) return running;
  const request = (async () => {
    try {
      const res = await adminFetch("/admin/me/push-device", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expoPushToken: app.pushToken, platform: app.platform, deviceName: app.deviceName }),
      });
      if (res.ok) remember(SENT_KEY, sent);
    } catch {
      // Offline or the server is down: next load tries again.
    } finally {
      inFlight.delete(sent);
    }
  })();
  inFlight.set(sent, request);
  return request;
}

/** On sign out, before the session is cleared: this phone stops getting this admin's notifications. */
export async function unregisterAppPush(): Promise<void> {
  const app = adminApp();
  remember(SENT_KEY, null);
  remember(ASKED_KEY, null);
  askedHere = false;
  if (!app?.pushToken) return;
  // A session already over would only get a 401 (and the "session ended" page): the server drops it.
  const expiresAt = sessionExpiresAt();
  if (expiresAt !== null && Date.now() >= expiresAt) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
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
