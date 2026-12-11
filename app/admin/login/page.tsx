"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { adminFetch, saveSession } from "@/lib/admin-api";
import { SUPPORT_HOME, adminDeviceId } from "@/lib/admin-session";
import { forgetAppPush } from "@/lib/admin-app";
import "../../../styles/admin.css";

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginForm />
    </Suspense>
  );
}

function AdminLoginForm() {
  const router = useRouter();
  // Sent here because the two-hour session ran out.
  const ended = useSearchParams().get("ended") === "1";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // The authenticator app on: after the right password, its code (Timi, 11 Dec 2026).
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  // Forgot password: the app's code is the proof.
  const [forgot, setForgot] = useState(false);
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // The authenticator app is required and not set up yet: it is set up here, on the sign-in card,
  // before the dashboard opens (Timi, 11 Dec 2026). The password just typed starts it.
  const [setupFor, setSetupFor] = useState<{ role?: string } | null>(null);
  const [qr, setQr] = useState<{ qrSvg: string; secret: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const starting = useRef(false);

  const home = (role?: string) => (role === "SUPPORT" ? SUPPORT_HOME : "/admin/dashboard");

  async function signedIn(data: { accessToken: string; admin?: { role?: string; mustSetUpAuthenticator?: boolean; mustChangePassword?: boolean }; expiresAt?: string }) {
    saveSession(data.accessToken, data.admin, data.expiresAt);
    // A reset password to change: Account first. Support has its own desk.
    if (data.admin?.mustChangePassword) router.push("/admin/dashboard/account");
    else if (data.admin?.mustSetUpAuthenticator) {
      setSetupFor({ role: data.admin.role });
      // Awaited: the button stays on "Starting..." until the QR is here, so no second start races it.
      await startSetup();
    } else router.push(home(data.admin?.role));
  }

  async function startSetup() {
    if (starting.current) return;
    starting.current = true;
    setError("");
    setLoading(true);
    try {
      const res = await adminFetch("/admin/me/authenticator/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: password.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data.qrSvg === "string" && typeof data.secret === "string") {
        setQr({ qrSvg: data.qrSvg, secret: data.secret });
        setCode("");
      } else setError(failed(data, "That did not work. Try again."));
    } catch {
      setError("Failed to connect to server");
    } finally {
      starting.current = false;
      setLoading(false);
    }
  }

  async function confirmSetup(e: React.FormEvent) {
    e.preventDefault();
    const digits = code.replace(/\s/g, "");
    if (digits.length !== 6) return;
    setError("");
    setLoading(true);
    try {
      const res = await adminFetch("/admin/me/authenticator/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: digits }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.backupCodes)) {
        // Turning it on signs other logins out; this browser goes on with the new one, set up.
        let saved: Record<string, unknown> | null = null;
        try { saved = JSON.parse(localStorage.getItem("wheelers_admin_user") ?? "null"); } catch { saved = null; }
        const admin = saved ? { ...saved, mustSetUpAuthenticator: false, authenticator: true } : saved;
        if (typeof data.accessToken === "string") saveSession(data.accessToken, admin, typeof data.expiresAt === "string" ? data.expiresAt : undefined);
        else if (admin) localStorage.setItem("wheelers_admin_user", JSON.stringify(admin));
        setBackupCodes(data.backupCodes.map(String));
        setQr(null);
        setPassword("");
        return;
      }
      setError(failed(data, "Wrong code. Type the 6 digits the app shows now."));
      setCode("");
      // Five wrong codes, or the QR gone: a fresh QR.
      if (data.code === "TOO_MANY_TRIES" || data.code === "NO_PENDING") setQr(null);
    } catch {
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  }

  const failed = (data: { error?: string; triesLeft?: number }, fallback: string) =>
    `${data.error || fallback}${typeof data.triesLeft === "number" ? ` ${data.triesLeft} ${data.triesLeft === 1 ? "try" : "tries"} left.` : ""}`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNote("");
    setLoading(true);

    try {
      const res = await adminFetch("/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password: password.trim(),
          // This browser's id: owners see each sign-in's device on Team.
          deviceId: adminDeviceId(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      if (data.needsCode && typeof data.ticket === "string") {
        setTicket(data.ticket);
        setCode("");
        return;
      }
      await signedIn(data);
    } catch {
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    setError("");
    setLoading(true);
    try {
      const res = await adminFetch("/admin/login/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, code: code.trim(), deviceId: adminDeviceId() }),
      });
      const data = await res.json();
      if (res.ok) return await signedIn(data);
      // Five minutes are up: the password again.
      if (res.status === 401) { setTicket(null); setPassword(""); }
      setError(failed(data, "That code did not work."));
      setCode("");
    } catch {
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  }

  async function sendForgot(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await adminFetch("/admin/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim().toLowerCase(), code: code.trim(), next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(failed(data, "That did not work."));
        setCode("");
        return;
      }
      // The server turned this admin's phones off: this one registers again after signing in.
      forgetAppPush();
      setForgot(false);
      setPassword(""); setNext(""); setAgain(""); setCode("");
      setNote("Password changed. Sign in with the new one.");
    } catch {
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  }

  const codeInput = (
    <div className="admin-login-field">
      <label>Code from your authenticator app</label>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="6 digits, or a backup code"
        required
        autoFocus
        maxLength={12}
      />
    </div>
  );

  const linkStyle = { background: "none", border: "none", color: "#786F68", textDecoration: "underline", cursor: "pointer", fontSize: 14, padding: 0, marginTop: 4 } as const;

  return (
    <div className="admin-login-page">
      <div className="admin-login-card">
        <div className="admin-login-logo">
          <img src="/wheelers-mark.svg" alt="" width={52} height={52} />
          <span>Wheelers</span>
        </div>
        <h1>Admin Panel</h1>
        <p className="subtitle">{backupCodes ? "Save your backup codes" : setupFor ? "Set up your authenticator app" : forgot ? "Set a new password" : ticket ? "Open your authenticator app" : "Sign in to manage your platform"}</p>

        {ended && !error && !ticket && !forgot && !note && !setupFor && (
          <div className="admin-login-error">Your session ended after 2 hours. Sign in again to continue.</div>
        )}
        {note && <div className="admin-login-error" style={{ background: "#E8F5EC", color: "#1E7B4F" }}>{note}</div>}
        {error && <div className="admin-login-error">{error}</div>}

        {backupCodes ? (
          <div className="admin-login-form">
            <p style={{ margin: 0, fontSize: 14, color: "#4A423C" }}>Each code signs you in once if you lose your phone. They are not shown again.</p>
            <pre style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 15, lineHeight: 1.7, background: "#F7F2EC", padding: "10px 14px", borderRadius: 8, margin: 0, columns: 2 }}>{backupCodes.join("\n")}</pre>
            <button type="button" style={linkStyle} onClick={() => { void navigator.clipboard?.writeText(backupCodes.join("\n")).then(() => setCopied(true)).catch(() => undefined); }}>{copied ? "Copied" : "Copy codes"}</button>
            <button type="button" className="admin-login-btn" onClick={() => window.location.replace(home(setupFor?.role))}>I saved them</button>
          </div>
        ) : setupFor ? (
          qr ? (
            <form onSubmit={confirmSetup} className="admin-login-form">
              <p style={{ margin: 0, fontSize: 14, color: "#4A423C" }}>In Google Authenticator or any authenticator app, tap + and scan this. Then type the 6 digits it shows.</p>
              {/* Our server's QR of the otpauth link: drawn there, so the secret never goes to a third party. */}
              <div aria-label="QR code for your authenticator app" style={{ width: 200, height: 200, background: "#fff", padding: 6, borderRadius: 8, border: "1px solid #E8DDD3", alignSelf: "center" }} dangerouslySetInnerHTML={{ __html: qr.qrSvg }} />
              <div style={{ fontSize: 13, color: "#786F68" }}>
                Cannot scan? Enter this key: <code style={{ fontFamily: "ui-monospace, Menlo, monospace", color: "#1F1A17", userSelect: "all", overflowWrap: "anywhere" }}>{qr.secret}</code>
              </div>
              <div className="admin-login-field">
                <label>6-digit code</label>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} required autoFocus maxLength={7} />
              </div>
              <button type="submit" className="admin-login-btn" disabled={loading || code.replace(/\s/g, "").length !== 6}>
                {loading ? "Checking..." : "Turn on and continue"}
              </button>
            </form>
          ) : (
            <div className="admin-login-form">
              <button type="button" className="admin-login-btn" disabled={loading} onClick={() => void startSetup()}>
                {loading ? "Starting..." : "Show the QR code"}
              </button>
            </div>
          )
        ) : forgot ? (
          <form onSubmit={sendForgot} className="admin-login-form">
            <div className="admin-login-field">
              <label>Username</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
            </div>
            {codeInput}
            <div className="admin-login-field">
              <label>New password</label>
              <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="12 or more characters" required autoComplete="new-password" />
            </div>
            <div className="admin-login-field">
              <label>New password again</label>
              <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} required autoComplete="new-password" />
            </div>
            <button type="submit" className="admin-login-btn" disabled={loading || !username.trim() || !code.trim() || next.length < 12 || next !== again}>
              {loading ? "Saving..." : "Set password"}
            </button>
            <button type="button" style={linkStyle} onClick={() => { setForgot(false); setError(""); setCode(""); }}>Back to sign in</button>
            <p style={{ fontSize: 13, color: "#786F68", margin: 0 }}>No authenticator app? Ask an owner to reset it.</p>
          </form>
        ) : ticket ? (
          <form onSubmit={sendCode} className="admin-login-form">
            {codeInput}
            <button type="submit" className="admin-login-btn" disabled={loading || code.trim().length < 6}>
              {loading ? "Checking..." : "Sign In"}
            </button>
            <button type="button" style={linkStyle} onClick={() => { setTicket(null); setPassword(""); setCode(""); setError(""); }}>Back</button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="admin-login-form">
            <div className="admin-login-field">
              <label>Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. ike"
                required
                autoComplete="username"
              />
            </div>

            <div className="admin-login-field">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              className="admin-login-btn"
              disabled={loading || !username.trim() || !password}
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
            <button type="button" style={linkStyle} onClick={() => { setForgot(true); setError(""); setNote(""); setCode(""); }}>Forgot password?</button>
          </form>
        )}
      </div>
    </div>
  );
}
