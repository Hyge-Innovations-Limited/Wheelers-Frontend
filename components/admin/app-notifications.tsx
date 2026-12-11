"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Card } from "@/components/admin/ui";
import { AdminApiError, adminJson } from "@/lib/admin-api";
import { ADMIN_PUSH_REGISTERED_EVENT, adminApp, adminPushInUse, subscribeAdminApp, subscribeAdminPushInUse } from "@/lib/admin-app";

/**
 * Account → Notifications. Only inside the Wheelers Admin app: one switch per kind the server offers
 * this admin, and a test. On the web, one line pointing to the app. Until the server has admin push
 * (404), the card says so.
 */

interface Kind { kind: string; label: string; on: boolean }

type Load =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "failed"; message: string }
  | { state: "ready"; kinds: Kind[]; noDevice: boolean };

const NOT_YET = "Not available yet. Ask the owner.";

/** The server's own words (or "Cannot reach…"), else this card's own. */
function said(error: unknown, fallback: string): string {
  if (error instanceof AdminApiError && (error.fromServer || error.status === 0)) return error.message;
  return fallback;
}

/** No phone registered for this admin: `devices` as a list or a count; absent says nothing. */
function noDevices(devices: unknown): boolean {
  if (Array.isArray(devices)) return devices.length === 0;
  return devices === 0;
}

// The app's marker and token can arrive after the page has drawn; it fires wheelers-app-push then.
const useInApp = () => useSyncExternalStore(subscribeAdminApp, () => adminApp() !== null, () => null);
const usePushToken = () => useSyncExternalStore(subscribeAdminApp, () => adminApp()?.pushToken ?? null, () => null);
// The server refused this phone (409 TOKEN_IN_USE): another admin never signed out of it.
const usePushInUse = () => useSyncExternalStore(subscribeAdminPushInUse, adminPushInUse, () => false);

// Only inside the Wheelers Admin app. On the plain web nothing is drawn and nothing is asked of the server.
export function AppNotifications() {
  return useInApp() ? <InAppNotifications /> : null;
}

function InAppNotifications() {
  const pushToken = usePushToken();
  const inUse = usePushInUse();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [test, setTest] = useState<{ busy: boolean; ok: boolean; said: string | null }>({ busy: false, ok: false, said: null });
  const clearTest = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Only the latest answer counts: the first load can still be running when the phone gets registered.
  const latest = useRef(0);
  // A switch saving when a quiet reload set off or when it answers, or flipped in between: that reload
  // must not undo it on screen.
  const savingNow = useRef(false);
  const flips = useRef(0);
  const fetchKinds = useCallback((quiet: boolean) => {
    const mine = ++latest.current;
    const flipsAtStart = flips.current;
    const savingAtStart = savingNow.current;
    adminJson<{ kinds?: Kind[]; devices?: unknown }>("/admin/me/notifications")
      .then((body) => {
        if (mine !== latest.current) return;
        const fresh: Load = { state: "ready", kinds: Array.isArray(body?.kinds) ? body.kinds : [], noDevice: noDevices(body?.devices) };
        const switchesBusy = quiet && (savingAtStart || savingNow.current || flips.current !== flipsAtStart);
        // Then only the "off on this phone" note is taken from it; the switches stay as they are.
        setLoad((prev) => (switchesBusy && prev.state === "ready" && fresh.state === "ready" ? { ...prev, noDevice: fresh.noDevice } : fresh));
      })
      .catch((error) => {
        if (mine !== latest.current) return;
        const next: Load = error instanceof AdminApiError && error.status === 404 ? { state: "missing" } : { state: "failed", message: said(error, "Could not load.") };
        // A quiet reload that fails keeps what is on screen.
        setLoad((prev) => (quiet && prev.state !== "loading" ? prev : next));
      });
  }, []);
  useEffect(() => {
    fetchKinds(false);
    // The phone was just registered: "off on this phone" may no longer be true.
    const registered = () => fetchKinds(true);
    window.addEventListener(ADMIN_PUSH_REGISTERED_EVENT, registered);
    return () => {
      latest.current += 1;
      window.removeEventListener(ADMIN_PUSH_REGISTERED_EVENT, registered);
    };
  }, [fetchKinds]);
  const retry = () => { setLoad({ state: "loading" }); fetchKinds(false); };

  useEffect(() => () => { if (clearTest.current) clearTimeout(clearTest.current); }, []);
  const showTest = (next: { ok: boolean; said: string | null }) => {
    if (clearTest.current) clearTimeout(clearTest.current);
    setTest({ busy: false, ...next });
    // A success clears itself after a few seconds; a problem stays until the next try.
    if (next.ok) clearTest.current = setTimeout(() => setTest({ busy: false, ok: false, said: null }), 6000);
  };

  async function flip(kind: Kind) {
    if (load.state !== "ready" || saving) return;
    const on = !kind.on;
    const set = (value: boolean) =>
      setLoad((prev) => (prev.state === "ready" ? { ...prev, kinds: prev.kinds.map((k) => (k.kind === kind.kind ? { ...k, on: value } : k)) } : prev));
    set(on);
    flips.current += 1;
    savingNow.current = true;
    setSaving(kind.kind);
    setProblem(null);
    if (test.ok) showTest({ ok: false, said: null });
    try {
      await adminJson("/admin/me/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: kind.kind, on }),
      });
    } catch (error) {
      set(!on);
      setProblem(error instanceof AdminApiError && error.status === 404 ? NOT_YET : `Could not save '${kind.label}'. Try again.`);
    } finally {
      savingNow.current = false;
      setSaving(null);
    }
  }

  async function sendTest() {
    if (test.busy) return;
    if (clearTest.current) clearTimeout(clearTest.current);
    setTest({ busy: true, ok: false, said: null });
    try {
      await adminJson("/admin/me/notifications/test", { method: "POST" });
      showTest({ ok: true, said: "Test sent. Look for it on your phone." });
    } catch (error) {
      const status = error instanceof AdminApiError ? error.status : 0;
      showTest({
        ok: false,
        said:
          status === 404 ? NOT_YET
          : status === 409 ? (adminPushInUse() ? "Not sent. Another admin still holds this phone." : "This phone is not registered. Close and reopen the app, then try again.")
          : status === 503 ? "Notifications are off on the server. Ask the owner."
          : said(error, "Could not send. Try again."),
      });
    }
  }

  return (
    <Card title="Notifications" padded>
      {load.state === "loading" ? (
        <p className="admin-muted-line">Loading…</p>
      ) : load.state === "missing" ? (
        <p className="admin-muted-line">{NOT_YET}</p>
      ) : load.state === "failed" ? (
        <div className="admin-notify-row">
          <span role="alert" className="admin-text-red">{load.message}</span>
          <button type="button" className="admin-btn-ghost" onClick={retry}>Try again</button>
        </div>
      ) : (
        <>
          {inUse ? (
            <p role="status" className="admin-notify-off">Another admin&apos;s alerts still come to this phone. Ask them to sign in here, then sign out.</p>
          ) : !pushToken || load.noDevice ? (
            <p role="status" className="admin-notify-off">Notifications are off on this phone. Turn them on in your phone&apos;s settings for Wheelers Admin.</p>
          ) : null}
          {load.kinds.length === 0 ? (
            <p className="admin-muted-line">No notifications for your role.</p>
          ) : (
            <ul className="admin-notify-list">
              {load.kinds.map((kind) => (
                <li key={kind.kind}>
                  <span>{kind.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={kind.on === true}
                    aria-label={kind.label}
                    className="admin-switch"
                    disabled={saving !== null}
                    onClick={() => void flip(kind)}
                  />
                </li>
              ))}
            </ul>
          )}
          {problem ? <p role="alert" className="admin-text-red" style={{ margin: "10px 0 0" }}>{problem}</p> : null}
          <div className="admin-notify-row" style={{ marginTop: 14 }}>
            <button type="button" className="admin-btn-ghost" onClick={() => void sendTest()} disabled={test.busy}>
              {test.busy ? "Sending…" : "Send a test"}
            </button>
            <span role="status" className={test.ok ? "admin-text-green" : "admin-text-red"}>{test.said}</span>
          </div>
        </>
      )}
    </Card>
  );
}
