import { adminFetch } from "@/lib/admin-api";

/**
 * The Wheelers Admin phone app shows this website in a WebView. Before the page loads, the app sets
 * `window.WheelersAdminApp = { platform, deviceName, pushToken | null }`; when a push token arrives
 * later it updates that and fires `wheelers-app-push` on window. The page asks for the token with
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

/** Ask the app for notification permission, once per app session, and only when it has no token yet. */
export function askAppForPush(): void {
  const app = adminApp();
  if (!app || app.pushToken || recalled(ASKED_KEY)) return;
  const bridge = typeof window !== "undefined" ? window.ReactNativeWebView : undefined;
  if (!bridge || typeof bridge.postMessage !== "function") return;
  try {
    bridge.postMessage(JSON.stringify({ type: "ask-push" }));
    remember(ASKED_KEY, "1");
  } catch {
    // The app is not listening; nothing to do.
  }
}

/**
 * Register this phone for admin notifications. Sent once per token per signed-in admin; a 404
 * (server without admin push yet) or a failure is left alone and tried again on the next load.
 */
export async function registerAppPush(adminKey: string): Promise<void> {
  const app = adminApp();
  if (!app?.pushToken) return;
  const sent = `${adminKey}:${app.pushToken}`;
  if (recalled(SENT_KEY) === sent) return;
  try {
    const res = await adminFetch("/admin/me/push-device", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expoPushToken: app.pushToken, platform: app.platform, deviceName: app.deviceName }),
    });
    if (res.ok) remember(SENT_KEY, sent);
  } catch {
    // Offline or the server is down: next load tries again.
  }
}

/** On sign out, before the session is cleared: this phone stops getting this admin's notifications. */
export async function unregisterAppPush(): Promise<void> {
  const app = adminApp();
  remember(SENT_KEY, null);
  remember(ASKED_KEY, null);
  if (!app?.pushToken) return;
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
