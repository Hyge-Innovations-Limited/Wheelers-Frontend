"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Card } from "@/components/admin/ui";
import { AdminApiError, adminJson } from "@/lib/admin-api";
import { adminApp } from "@/lib/admin-app";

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
  | { state: "ready"; kinds: Kind[] };

const noSubscribe = () => () => undefined;

const failedText = (error: unknown) => (error instanceof Error ? error.message : "That did not work. Try again.");

export function AppNotifications() {
  // The app sets its marker before the page loads; the server render has no window (null: nothing yet).
  const inApp = useSyncExternalStore(noSubscribe, () => adminApp() !== null, () => null);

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
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [test, setTest] = useState<{ busy: boolean; said: string | null }>({ busy: false, said: null });

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    adminJson<{ kinds?: Kind[] }>("/admin/me/notifications")
      .then((body) => { if (!cancelled) setLoad({ state: "ready", kinds: Array.isArray(body?.kinds) ? body.kinds : [] }); })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof AdminApiError && error.status === 404) setLoad({ state: "missing" });
        else setLoad({ state: "failed", message: failedText(error) });
      });
    return () => { cancelled = true; };
  }, [attempt]);
  const retry = () => { setLoad({ state: "loading" }); setAttempt((n) => n + 1); };

  async function flip(kind: Kind) {
    if (load.state !== "ready" || saving) return;
    const on = !kind.on;
    const set = (value: boolean) =>
      setLoad((prev) => (prev.state === "ready" ? { state: "ready", kinds: prev.kinds.map((k) => (k.kind === kind.kind ? { ...k, on: value } : k)) } : prev));
    set(on);
    setSaving(kind.kind);
    setProblem(null);
    try {
      await adminJson("/admin/me/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: kind.kind, on }),
      });
    } catch (error) {
      set(!on);
      setProblem(error instanceof AdminApiError && error.status === 404 ? "Not available yet." : failedText(error));
    } finally {
      setSaving(null);
    }
  }

  async function sendTest() {
    if (test.busy) return;
    setTest({ busy: true, said: null });
    try {
      await adminJson("/admin/me/notifications/test", { method: "POST" });
      setTest({ busy: false, said: "Sent." });
    } catch (error) {
      setTest({ busy: false, said: error instanceof AdminApiError && error.status === 404 ? "Not available yet." : failedText(error) });
    }
  }

  return (
    <Card title="Notifications" padded>
      {load.state === "loading" ? (
        <p className="admin-muted-line">Loading…</p>
      ) : load.state === "missing" ? (
        <p className="admin-muted-line">Not available yet.</p>
      ) : load.state === "failed" ? (
        <div className="admin-notify-row">
          <span role="alert" className="admin-text-red">{load.message}</span>
          <button type="button" className="admin-btn-ghost" onClick={retry}>Try again</button>
        </div>
      ) : (
        <>
          {load.kinds.length === 0 ? (
            <p className="admin-muted-line">None for your areas.</p>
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
            {test.said ? <span className={test.said === "Sent." ? "admin-text-green" : "admin-text-red"}>{test.said}</span> : null}
          </div>
        </>
      )}
    </Card>
  );
}
