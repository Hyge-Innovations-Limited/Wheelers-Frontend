"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { adminFetch, saveSession } from "@/lib/admin-api";
import { SUPPORT_HOME, adminDeviceId } from "@/lib/admin-session";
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

  function signedIn(data: { accessToken: string; admin?: { role?: string; mustSetUpAuthenticator?: boolean; mustChangePassword?: boolean }; expiresAt?: string }) {
    saveSession(data.accessToken, data.admin, data.expiresAt);
    // The app to set up or a reset password to change: Account first. Support has its own desk.
    if (data.admin?.mustSetUpAuthenticator || data.admin?.mustChangePassword) router.push("/admin/dashboard/account");
    else router.push(data.admin?.role === "SUPPORT" ? SUPPORT_HOME : "/admin/dashboard");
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
      signedIn(data);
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
      if (res.ok) return signedIn(data);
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
        <p className="subtitle">{forgot ? "Set a new password" : ticket ? "Open your authenticator app" : "Sign in to manage your platform"}</p>

        {ended && !error && !ticket && !forgot && !note && (
          <div className="admin-login-error">Your session ended after 2 hours. Sign in again to continue.</div>
        )}
        {note && <div className="admin-login-error" style={{ background: "#E8F5EC", color: "#1E7B4F" }}>{note}</div>}
        {error && <div className="admin-login-error">{error}</div>}

        {forgot ? (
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
