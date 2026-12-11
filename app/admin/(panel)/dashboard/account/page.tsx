"use client";

import { useState, type FormEvent } from "react";
import { Card, PageHeader } from "@/components/admin/ui";
import { AppNotifications } from "@/components/admin/app-notifications";
import { adminFetch, saveSession } from "@/lib/admin-api";
import { forgetAppPush, registerAppPush } from "@/lib/admin-app";
import { SUPPORT_HOME, useAdminSession } from "@/lib/admin-session";

/**
 * Account (Timi, 11 Dec 2026): the authenticator app (scan the QR in Google Authenticator or any
 * authenticator app, type one code, keep the backup codes) and the password. An admin who must set
 * the app up, or change a password reset on the server, is kept here until it is done (the layout
 * and the server both). A lost phone is reset on the server (npm run admin:reset).
 */

async function post(path: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await adminFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}

const said = (r: { body: Record<string, unknown> }, fallback: string) => {
  const error = typeof r.body.error === "string" ? r.body.error : fallback;
  const left = typeof r.body.triesLeft === "number" ? ` ${r.body.triesLeft} ${r.body.triesLeft === 1 ? "try" : "tries"} left.` : "";
  return `${error}${left}`;
};

const errorStyle = { color: "#CC3333", fontSize: 14 } as const;
const okStyle = { color: "#1E7B4F", fontSize: 14 } as const;

export default function AccountPage() {
  const { admin, refresh } = useAdminSession();
  const blocked = admin?.mustSetUpAuthenticator === true || admin?.mustChangePassword === true;

  // One thing done. The saved login is told at once (the layout reads it on load); when nothing is
  // left to do, a fresh load of the dashboard, so the layout never sends it back here.
  const doneNext = (fixed: "password" | "authenticator") => {
    try {
      const saved = JSON.parse(localStorage.getItem("wheelers_admin_user") ?? "null") as Record<string, unknown> | null;
      if (saved) {
        if (fixed === "password") saved.mustChangePassword = false;
        else { saved.mustSetUpAuthenticator = false; saved.authenticator = true; }
        localStorage.setItem("wheelers_admin_user", JSON.stringify(saved));
      }
    } catch {
      // The layout asks the server again anyway.
    }
    if (fixed === "password") {
      // The server turned this phone's notifications off with the password. Register it again now,
      // or, while the account is still being fixed, when the dashboard next loads.
      forgetAppPush();
      const adminKey = admin ? admin.id ?? admin.username : null;
      if (!blocked && adminKey) void registerAppPush(adminKey);
    }
    const left = fixed === "password" ? admin?.mustSetUpAuthenticator === true : admin?.mustChangePassword === true;
    if (blocked && !left) window.location.replace(admin?.role === "SUPPORT" ? SUPPORT_HOME : "/admin/dashboard");
    else refresh();
  };

  return (
    <>
      <PageHeader title="Account" subtitle={admin ? `${admin.name} · ${admin.username}` : undefined} />
      {admin?.mustChangePassword ? (
        <div className="admin-inline-error" style={{ marginBottom: 14 }}>Choose a new password to continue.</div>
      ) : admin?.mustSetUpAuthenticator ? (
        <div className="admin-inline-error" style={{ marginBottom: 14 }}>Set up your authenticator app to continue.</div>
      ) : null}
      <div style={{ display: "grid", gap: 16, maxWidth: 560 }}>
        {admin?.mustChangePassword ? null : <Authenticator on={admin?.authenticator === true} onDone={() => doneNext("authenticator")} />}
        <Password withCode={admin?.authenticator === true} forced={admin?.mustChangePassword === true} onDone={() => doneNext("password")} />
        {blocked ? null : <AppNotifications />}
      </div>
    </>
  );
}

function Authenticator({ on, onDone }: { on: boolean; onDone: () => void }) {
  const [setup, setSetup] = useState<{ qrSvg: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [password, setPassword] = useState("");

  // The password again first: the server will not start setup without it.
  async function start(event: FormEvent) {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await post("/admin/me/authenticator/start", { current: password });
      if (r.status === 200 && typeof r.body.qrSvg === "string" && typeof r.body.secret === "string") { setSetup({ qrSvg: r.body.qrSvg, secret: r.body.secret }); setPassword(""); }
      else setProblem(said(r, "That did not work. Try again."));
    } catch {
      setProblem("Cannot reach the Wheelers API. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (busy || code.replace(/\s/g, "").length !== 6) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await post("/admin/me/authenticator/confirm", { code: code.replace(/\s/g, "") });
      if (r.status === 200 && Array.isArray(r.body.backupCodes)) {
        // Every other login is signed out; this browser keeps going on the new one.
        if (typeof r.body.accessToken === "string") {
          let saved: unknown = null;
          try { saved = JSON.parse(localStorage.getItem("wheelers_admin_user") ?? "null"); } catch { saved = null; }
          saveSession(r.body.accessToken, saved, typeof r.body.expiresAt === "string" ? r.body.expiresAt : undefined);
        }
        setBackupCodes(r.body.backupCodes.map(String));
        setSetup(null);
      } else {
        setProblem(said(r, "Wrong code. Type the 6 digits the app shows now."));
        setCode("");
        // Five wrong codes (or the QR gone): the server threw it away; start again with the password.
        if (r.body.code === "TOO_MANY_TRIES" || r.body.code === "NO_PENDING") setSetup(null);
      }
    } catch {
      setProblem("Cannot reach the Wheelers API. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  if (backupCodes) {
    return (
      <Card title="Backup codes" padded>
        <p style={{ margin: "0 0 10px" }}>Your authenticator is on. Keep these somewhere safe: each one signs you in once if you lose your phone. They are not shown again.</p>
        <pre style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 15, lineHeight: 1.7, background: "#F7F2EC", padding: "10px 14px", borderRadius: 8, margin: "0 0 12px", columns: 2 }}>{backupCodes.join("\n")}</pre>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="admin-btn-ghost" onClick={() => { void navigator.clipboard?.writeText(backupCodes.join("\n")).then(() => setCopied(true)).catch(() => undefined); }}>{copied ? "Copied" : "Copy"}</button>
          <button type="button" className="admin-btn-primary" onClick={() => { setBackupCodes(null); onDone(); }}>I saved them</button>
        </div>
      </Card>
    );
  }

  if (on) {
    return (
      <Card title="Authenticator app" right={<span className="admin-badge green">On</span>} padded>
        <p style={{ margin: 0 }}>Sign-in and locked pages ask for the code from your app. Lost your phone? Use a backup code, and ask an owner to reset it.</p>
      </Card>
    );
  }

  return (
    <Card title="Authenticator app" right={<span className="admin-badge">Off</span>} padded>
      {!setup ? (
        <form onSubmit={(event) => void start(event)} style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
          <p style={{ margin: 0 }}>Use Google Authenticator or any authenticator app. You will need its code at every sign-in.</p>
          <input className="admin-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" aria-label="Your password" style={{ maxWidth: 320 }} />
          <button type="submit" className="admin-btn-primary" disabled={busy || !password}>{busy ? "Starting…" : "Set up"}</button>
          {problem ? <span role="alert" style={errorStyle}>{problem}</span> : null}
        </form>
      ) : (
        <form onSubmit={(event) => void confirm(event)} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
            <li>In the app, tap + and scan this code.</li>
            <li>Type the 6 digits it shows for Wheelers.</li>
          </ol>
          {/* Our server's QR of the otpauth link: drawn there, so the secret never goes to a third party. */}
          <div aria-label="QR code for your authenticator app" style={{ width: 200, height: 200, background: "#fff", padding: 6, borderRadius: 8, border: "1px solid #E8DDD3" }} dangerouslySetInnerHTML={{ __html: setup.qrSvg }} />
          <div style={{ fontSize: 13, color: "#786F68" }}>
            Cannot scan? Enter this key: <code style={{ fontFamily: "ui-monospace, Menlo, monospace", color: "#1F1A17", userSelect: "all", overflowWrap: "anywhere" }}>{setup.secret}</code>
          </div>
          <input
            className="admin-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={7}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^\d ]/g, ""))}
            placeholder="6-digit code"
            aria-label="6-digit code"
            style={{ maxWidth: 200, letterSpacing: 2 }}
          />
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button type="submit" className="admin-btn-primary" disabled={busy || code.replace(/\s/g, "").length !== 6}>{busy ? "Checking…" : "Turn on"}</button>
            {problem ? <span role="alert" style={errorStyle}>{problem}</span> : null}
          </div>
        </form>
      )}
    </Card>
  );
}

function Password({ withCode, forced, onDone }: { withCode: boolean; forced: boolean; onDone: () => void }) {
  // Closed until asked for (Timi, 11 Dec 2026), unless a reset on the server makes it the next step.
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const mismatch = again.length > 0 && again !== next;
  const ready = current && next.length >= 12 && next === again && (!withCode || code.trim().length >= 6);

  async function change(event: FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setProblem(null);
    setDone(false);
    try {
      const r = await post("/admin/me/password", { current, next, ...(withCode ? { code: code.trim() } : {}) });
      if (r.status === 200 && typeof r.body.accessToken === "string") {
        // Every other login is signed out; this browser keeps going on the new one.
        let saved: unknown = null;
        try { saved = JSON.parse(localStorage.getItem("wheelers_admin_user") ?? "null"); } catch { saved = null; }
        saveSession(r.body.accessToken, saved, typeof r.body.expiresAt === "string" ? r.body.expiresAt : undefined);
        setCurrent(""); setNext(""); setAgain(""); setCode("");
        setDone(true);
        setOpen(false);
        onDone();
      } else {
        setProblem(said(r, "That did not work. Try again."));
        setCode("");
      }
    } catch {
      setProblem("Cannot reach the Wheelers API. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  if (!forced && !open) {
    return (
      <Card title="Password" padded>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="admin-btn-ghost" onClick={() => { setOpen(true); setDone(false); }}>Change password</button>
          {done ? <span style={okStyle}>Changed. Your other devices are signed out.</span> : null}
        </div>
      </Card>
    );
  }

  return (
    <Card title="Password" padded>
      <form onSubmit={(event) => void change(event)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <input className="admin-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current password" aria-label="Current password" />
        <input className="admin-input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New password (12 or more characters)" aria-label="New password" />
        <input className="admin-input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="New password again" aria-label="New password again" />
        {withCode ? (
          <input className="admin-input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code from your authenticator app" aria-label="Code from your authenticator app" style={{ maxWidth: 260 }} />
        ) : null}
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="submit" className="admin-btn-primary" disabled={busy || !ready}>{busy ? "Saving…" : "Change password"}</button>
          {forced ? null : <button type="button" className="admin-btn-ghost" onClick={() => { setOpen(false); setProblem(null); setCurrent(""); setNext(""); setAgain(""); setCode(""); }}>Cancel</button>}
          {mismatch ? <span style={errorStyle}>The two new passwords differ.</span> : null}
          {problem ? <span role="alert" style={errorStyle}>{problem}</span> : null}
          {done ? <span style={okStyle}>Changed. Your other devices are signed out.</span> : null}
        </div>
      </form>
    </Card>
  );
}
