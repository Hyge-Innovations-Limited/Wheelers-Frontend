"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Card } from "@/components/admin/ui";
import { AdminApiError, adminJson } from "@/lib/admin-api";
import { adminApp, subscribeAdminApp } from "@/lib/admin-app";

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

/** The server's own words, unless it gave none ("Request failed (HTTP …)"). */
function said(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || error.message.startsWith("Request failed")) return fallback;
  return error.message;
}

/** No phone registered for this admin: `devices` as a list or a count; absent says nothing. */
function noDevices(devices: unknown): boolean {
  if (Array.isArray(devices)) return devices.length === 0;
  return devices === 0;
}

// The app's marker and token can arrive after the page has drawn; it fires wheelers-app-push then.
const useInApp = () => useSyncExternalStore(subscribeAdminApp, () => adminApp() !== null, () => null);
const usePushToken = () => useSyncExternalStore(subscribeAdminApp, () => adminApp()?.pushToken ?? null, () => null);

export function AppNotifications() {
  const inApp = useInApp();
  if (inApp === null) return null;
  if (!inApp) {
    return (
      <Card title="Notifications" padded>
        <p style={{ margin: 0 }}>Get the Wheelers Admin app for notifications.</p>
      </Card>
    );
  }
  return <InAppNotifications />;
}

function InAppNotifications() {
  const pushToken = usePushToken();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [test, setTest] = useState<{ busy: boolean; ok: boolean; said: string | null }>({ busy: false, ok: false, said: null });
  const clearTest = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    adminJson<{ kinds?: Kind[]; devices?: unknown }>("/admin/me/notifications")
      .then((body) => {
        if (cancelled) return;
        setLoad({ state: "ready", kinds: Array.isArray(body?.kinds) ? body.kinds : [], noDevice: noDevices(body?.devices) });
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof AdminApiError && error.status === 404) setLoad({ state: "missing" });
        else setLoad({ state: "failed", message: said(error, "Could not load.") });
      });
    return () => { cancelled = true; };
  }, [attempt]);
  const retry = () => { setLoad({ state: "loading" }); setAttempt((n) => n + 1); };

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
          : status === 409 ? "This phone is not registered. Close and reopen the app, then try again."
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
          {!pushToken || load.noDevice ? (
            <p className="admin-notify-off">Notifications are off on this phone. Turn them on in your phone&apos;s settings for Wheelers Admin.</p>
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
