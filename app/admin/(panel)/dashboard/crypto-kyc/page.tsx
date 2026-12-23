"use client";

import { useState, type ReactNode } from "react";
import { Seen } from "@/components/admin/seen-mark";

import { adminFetch } from "@/lib/admin-api";

import { Card, EmptyState, ErrorState, PageHeader, RefreshButton, Spinner, StatCard, StatGrid, TableWrap } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";

/**
 * Crypto checks (21 Dec 2026): riders verify with Prembly before a crypto wallet.
 * Clear checks pass by themselves; the ones Prembly sends for review, or with a low
 * face score, wait here for Timi or Ike. Aim: answered within 5 minutes.
 * Approving still keeps one BVN to one account (the server refuses a second).
 */

type Status = "REVIEW" | "VERIFIED" | "REJECTED" | "FAILED";

interface Person {
  userId: string;
  name: string | null;
  phone: string | null;
  legalName: string | null;
  dob: string | null;
  address: string | null;
  state: string | null;
  bvnLast4: string | null;
  confidence: number | null;
  status: string;
  sessionId: string | null;
  why: string | null;
  reviewSince: string | null;
  waitingMinutes: number | null;
  verifiedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  updatedAt?: string;
}
interface Queue { enabled: boolean; status?: Status; counts: Partial<Record<string, number>>; people: Person[] }

const TABS: Array<{ key: Status; label: string; hint: string; empty: string }> = [
  { key: "REVIEW", label: "Waiting", hint: "Need a person", empty: "Nothing is waiting." },
  { key: "VERIFIED", label: "Verified", hint: "Can make a wallet", empty: "No one is verified yet." },
  { key: "REJECTED", label: "Rejected", hint: "Turned down by us", empty: "No one has been rejected." },
  { key: "FAILED", label: "Failed", hint: "Prembly said no", empty: "No failed checks." },
];

// Codes the server keeps for a check Prembly failed.
const FAIL_WORDS: Record<string, string> = { NO_MATCH: "Details or face did not match", IN_USE: "BVN already verified on another account" };
const reasonText = (r: string | null) => (r ? FAIL_WORDS[r] ?? r : "—");

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" }) : "—";

function WaitPill({ minutes }: { minutes: number | null }) {
  if (minutes === null) return <>—</>;
  const late = minutes >= 5;
  return (
    <span style={{ background: late ? "#FBE3E3" : "#FFE9D5", color: late ? "#A32020" : "#B04A00", borderRadius: 999, padding: "4px 10px", fontWeight: 800, fontSize: 13, whiteSpace: "nowrap" }}>
      {minutes < 1 ? "just now" : `${minutes} min`}
    </span>
  );
}

function Field({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <span style={{ color: "#786F68", fontSize: 13 }}>{label}</span>
      <span style={{ fontWeight: 700, color: tone, overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

export default function CryptoChecksPage() {
  const [status, setStatus] = useState<Status>("REVIEW");
  const { data, error, loading, refresh } = useAdminData<Queue>(`/admin/crypto-kyc?status=${status}`, [status], { refreshMs: 30_000 });
  const tab = TABS.find((t) => t.key === status)!;
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const people = data?.people ?? [];
  const open = people.find((p) => p.userId === openId) ?? (status === "REVIEW" ? people[0] : undefined) ?? null;

  const decide = async (person: Person, decision: "approve" | "reject") => {
    const why = reason.trim();
    if (decision === "reject" && why.length < 3) { setNote({ ok: false, text: "Give a short reason the rider will see." }); return; }
    const who = person.legalName ?? person.name ?? "this rider";
    if (!window.confirm(decision === "approve" ? `Approve ${who}? They can make a crypto wallet.` : `Reject ${who}? They will see: "${why}"`)) return;
    setBusy(true); setNote(null);
    try {
      const res = await adminFetch(`/admin/crypto-kyc/${person.userId}/${decision}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "reject" ? { reason: why } : {}),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) { setNote({ ok: false, text: body?.error ?? "Could not save that." }); refresh(); return; }
      setNote({ ok: true, text: decision === "approve" ? `${who} approved. They have been told.` : `${who} rejected. They have been told.` });
      setReason(""); setOpenId(null);
      refresh();
    } catch {
      setNote({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Crypto checks" subtitle="Clear checks pass by themselves. These need a person, within 5 minutes." actions={<RefreshButton onClick={refresh} busy={loading} />} />

      {data && !data.enabled ? <EmptyState>The crypto check is off on the server (CRYPTO_KYC).</EmptyState> : null}

      {data?.enabled ? (
        <StatGrid cols={4}>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setStatus(t.key); setOpenId(null); setReason(""); setNote(null); }}
              aria-pressed={status === t.key}
              style={{ all: "unset", cursor: "pointer", display: "block", borderRadius: 14, outline: status === t.key ? "2px solid #0d0d0d" : "none", outlineOffset: 2 }}>
              <StatCard label={t.label} value={(data.counts[t.key] ?? 0).toLocaleString("en-NG")} hint={t.hint} tone={t.key === "REVIEW" && (data.counts.REVIEW ?? 0) > 0 ? "orange" : undefined} />
            </button>
          ))}
        </StatGrid>
      ) : null}

      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && loading ? <Spinner label="Loading crypto checks" /> : null}

      {note && (note.ok || !open) ? <div role="status" style={{ margin: "4px 0 12px", fontSize: 13.5, fontWeight: 600, color: note.ok ? "#0B7A55" : "#B00020" }}>{note.text}</div> : null}

      {data?.enabled ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
          <div style={{ flex: "3 1 460px", minWidth: 0 }}>
            <Card title={tab.label} right={`${people.length} shown`}>
              {people.length === 0 ? <EmptyState>{tab.empty}</EmptyState> : (
                <TableWrap>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Person</th>
                        {status === "REVIEW" ? <th>Waiting</th> : <th>{status === "VERIFIED" ? "Verified" : "When"}</th>}
                        <th>{status === "REVIEW" ? "Why" : status === "VERIFIED" ? "By" : "Reason"}</th>
                        <th>Face</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((p) => (
                        <tr
                          key={p.userId}
                          onClick={() => { if (open?.userId !== p.userId) setReason(""); setOpenId(p.userId); setNote(null); }}
                          style={{ cursor: "pointer", background: open?.userId === p.userId ? "#FFF6EE" : undefined }}>
                          <td>
                            <button type="button" style={{ all: "unset", cursor: "pointer", fontWeight: 700 }}>
                              {p.legalName ?? p.name ?? "No name"}
                            </button>
                            {p.phone ? <div style={{ fontSize: 12, color: "#786F68" }}><Seen>{p.phone}</Seen></div> : null}
                          </td>
                          <td>{status === "REVIEW" ? <WaitPill minutes={p.waitingMinutes} /> : when(status === "VERIFIED" ? p.verifiedAt : p.reviewedAt ?? p.updatedAt ?? null)}</td>
                          <td style={{ fontSize: 13 }}>{status === "REVIEW" ? p.why ?? "—" : status === "VERIFIED" ? p.reviewedBy ?? "Prembly" : reasonText(p.rejectReason)}</td>
                          <td>{p.confidence === null ? "—" : `${p.confidence}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )}
            </Card>
          </div>

          {open ? (
            <section style={{ flex: "2 1 320px", minWidth: 0, background: "#FFFFFF", border: "1px solid #E8DDD3", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 16, boxSizing: "border-box" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{open.legalName ?? open.name ?? "No name"}</h2>
                {open.status === "REVIEW" ? <WaitPill minutes={open.waitingMinutes} /> : null}
              </div>
              {open.why ? <div style={{ fontSize: 14, color: "#B04A00", fontWeight: 600 }}>{open.why}</div> : null}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, fontSize: 14 }}>
                <Field label="Name they gave" value={open.legalName ?? "—"} />
                <Field label="Name on the account" value={open.name ?? "—"} />
                <Field label="Date of birth" value={open.dob ?? "—"} />
                <Field label="BVN" value={open.bvnLast4 ? `•••• ${open.bvnLast4}` : "—"} />
                <Field label="Address" value={[open.address, open.state].filter(Boolean).join(", ") || "—"} />
                <Field label="Face match" value={open.confidence === null ? "—" : `${open.confidence}%`} />
                <Field label="Phone" value={open.phone ? <Seen>{open.phone}</Seen> : "—"} />
                <Field label="Prembly session" value={open.sessionId ?? "—"} />
              </div>
              <div style={{ fontSize: 13, color: "#786F68" }}>The name on the BVN, the selfie and the sanctions result are in the Prembly dashboard under this session.</div>

              {open.status === "REVIEW" ? (
                <>
                  <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 700 }}>
                    Reason (needed to reject; the rider sees it)
                    <input
                      type="text"
                      value={reason}
                      maxLength={300}
                      onChange={(e) => setReason(e.target.value)}
                      style={{ height: 44, padding: "0 12px", border: "1px solid #E8DDD3", borderRadius: 10, fontSize: 16 }}
                    />
                  </label>
                  {note && !note.ok ? <div role="alert" style={{ fontSize: 13.5, fontWeight: 600, color: "#B00020" }}>{note.text}</div> : null}
                  <div style={{ display: "flex", gap: 10 }}>
                    <button type="button" className="admin-btn-approve" disabled={busy} onClick={() => void decide(open, "approve")} style={{ flex: 1, minHeight: 46 }}>
                      {busy ? "Saving…" : "Approve"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decide(open, "reject")}
                      style={{ flex: 1, minHeight: 46, border: "1px solid #A32020", borderRadius: 999, background: "#FFFFFF", color: "#A32020", fontWeight: 800, fontSize: 15, cursor: "pointer" }}>
                      Reject
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 14 }}>
                  {open.reviewedBy ? <>Decided by <strong>{open.reviewedBy}</strong> on {when(open.reviewedAt)}.</> : open.verifiedAt ? <>Passed by Prembly on {when(open.verifiedAt)}.</> : null}
                  {open.rejectReason ? <div style={{ marginTop: 6 }}>{open.status === "REJECTED" ? "Told the rider: " : "Why: "}{reasonText(open.rejectReason)}</div> : null}
                </div>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
