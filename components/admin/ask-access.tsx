"use client";

import { useState, type FormEvent } from "react";
import { Card } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";
import { adminJson } from "@/lib/admin-api";
import { formatWhen } from "@/lib/admin-format";
import { ADMIN_SWITCHES, adminIsWaiting, useAdminSession, type AdminSwitch } from "@/lib/admin-session";

const label = (area: AdminSwitch) => ADMIN_SWITCHES.find((s) => s.key === area)?.label ?? area;

/**
 * A locked area (Timi, 10 Dec 2026: "they see the stuff but ask for permission").
 * The admin says why; an owner allows it on Team for an hour, or for freeze and
 * sign-out, this one person once. The layout looks again every 20 seconds, so
 * the yes opens it without a refresh.
 */
export function AskAccess({ area, userId = null, inline = false }: { area: AdminSwitch; userId?: string | null; inline?: boolean }) {
  const { admin, refresh } = useAdminSession();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = adminIsWaiting(admin, area, userId);

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (busy || reason.trim().length < 5) return;
    setBusy(true);
    setProblem(null);
    try {
      await adminJson("/admin/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area, reason: reason.trim(), ...(userId ? { userId } : {}) }),
      });
      setReason("");
      refresh();
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : "It did not send. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const body = waiting ? (
    <p style={{ margin: 0 }}>Waiting for an owner.</p>
  ) : (
    <form onSubmit={(event) => void ask(event)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <input
        className="admin-input"
        value={reason}
        maxLength={300}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Why do you need it?"
        aria-label="Why you need it"
      />
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn-primary" disabled={busy || reason.trim().length < 5}>{busy ? "Asking…" : "Ask for access"}</button>
        {problem ? <span role="alert" style={{ color: "#CC3333", fontSize: 14 }}>{problem}</span> : null}
      </div>
    </form>
  );

  if (inline) return <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><strong>🔒 {label(area)}</strong>{body}</div>;
  return <Card title={`🔒 ${label(area)}`} padded>{body}</Card>;
}

interface AccessRequest {
  id: string;
  askedBy: string;
  area: AdminSwitch;
  person: { id: string; name: string; phone: string | null } | null;
  reason: string;
  status: "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "USED";
  decidedBy: string | null;
  askedAt: string;
  expiresAt: string | null;
}

/** Owners, on Team: admins asking for a locked area, to allow or refuse. */
export function AccessRequestsCard() {
  const list = useAdminData<{ requests: AccessRequest[] }>("/admin/team/access-requests", [], { refreshMs: 20_000 });
  const rows = list.data?.requests ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function decide(id: string, answer: "approve" | "deny") {
    setBusy(id);
    setProblem(null);
    try {
      await adminJson(`/admin/team/access-requests/${id}/${answer}`, { method: "POST" });
      list.refresh();
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : "That did not go through. Try again.");
      list.refresh();
    } finally {
      setBusy(null);
    }
  }

  if (!rows) return null;
  const waiting = rows.filter((r) => r.status === "PENDING").length;
  const word = { APPROVED: "Allowed", DENIED: "Refused", EXPIRED: "Allowed, hour over", USED: "Allowed, used", PENDING: "Waiting" } as const;

  return (
    <Card title="Access requests" right={waiting ? `${waiting} waiting` : undefined} padded>
      {problem ? <div className="admin-login-error" style={{ marginBottom: 10 }}>{problem}</div> : null}
      {rows.length === 0 ? <span style={{ color: "#786F68" }}>No requests yet.</span> : rows.map((r) => (
        <div key={r.id} style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #EFEAE2" }}>
          <div style={{ minWidth: 0, flex: "1 1 320px" }}>
            <strong>{r.askedBy}</strong> asks for <strong>{label(r.area)}</strong>{r.person ? <> on <strong>{r.person.name}</strong></> : null}
            <div style={{ fontSize: 14, color: "#4A443F" }}>“{r.reason}”</div>
            <div style={{ fontSize: 13, color: "#786F68" }}>
              {formatWhen(r.askedAt)}{r.status !== "PENDING" ? ` · ${word[r.status]}${r.decidedBy ? ` by ${r.decidedBy}` : ""}` : ""}
            </div>
          </div>
          {r.status === "PENDING" ? (
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="admin-btn-primary" disabled={busy === r.id} onClick={() => void decide(r.id, "approve")}>{r.area === "user-actions" ? "Allow once" : "Allow 1 hour"}</button>
              <button type="button" className="admin-btn-secondary" disabled={busy === r.id} onClick={() => void decide(r.id, "deny")}>Refuse</button>
            </div>
          ) : null}
        </div>
      ))}
    </Card>
  );
}
