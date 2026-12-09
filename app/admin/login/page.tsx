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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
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

      saveSession(data.accessToken, data.admin, data.expiresAt);

      // Support has its own desk: straight to the inbox.
      router.push(data.admin?.role === "SUPPORT" ? SUPPORT_HOME : "/admin/dashboard");
    } catch {
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-page">
      <div className="admin-login-card">
        <div className="admin-login-logo">
          <img src="/wheelers-mark.svg" alt="" width={52} height={52} />
          <span>Wheelers</span>
        </div>
        <h1>Admin Panel</h1>
        <p className="subtitle">Sign in to manage your platform</p>

        {ended && !error && (
          <div className="admin-login-error">Your session ended after 2 hours. Sign in again to continue.</div>
        )}
        {error && <div className="admin-login-error">{error}</div>}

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
        </form>
      </div>
    </div>
  );
}
