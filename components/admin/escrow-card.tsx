"use client";

import { useState } from "react";
import { adminFetch, adminJson, AdminApiError } from "@/lib/admin-api";
import { useAdminSession } from "@/lib/admin-session";
import { Card, EmptyState, TableWrap } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";

/** The trip escrow (Stellar Testnet): testers' fares in test USDC. Frozen ones wait here for an owner. */
interface Trip {
  id: string; rideId: string; attempt: number; status: string; fareNgn: number; amountUsdc: string; toRider: string | null; toDriver: string | null; toWheelers: string | null;
  createdAt: string; expiresAt: string | null; cancelledBy: string | null; resolve: { outcome: string; by: string | null; reason: string | null } | null; note: string | null;
  txs: Array<{ call: string; hash: string; url: string; feeXlm: number | null }>;
}
interface View {
  enabled: boolean; contract?: { id: string; url: string }; accounts?: Record<string, { key: string; url: string }>; held?: { ours: string; contract: string | null; match: boolean | null };
  counts?: Record<string, number>; testers?: Array<{ name: string | null; role: string; ready: boolean; usdc: string | null; key: string | null }>; trips?: Trip[];
}
const TONE: Record<string, string> = { RELEASED: "green", RESOLVED: "green", CANCELLED: "gray", FAILED: "gray", FROZEN: "red" };
const CALL: Record<string, string> = { lock: "Lock", arrive: "Arrived", start: "Started", release: "Release", cancel_by_rider: "Rider cancelled", cancel_by_driver: "Driver cancelled", expire: "Freeze", resolve: "Resolved" };

export function EscrowCard() {
  const { isOwner } = useAdminSession();
  const { data, refresh } = useAdminData<View>("/admin/stellar/escrow", [], { refreshMs: 15_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!data?.enabled) return null;

  const decide = async (trip: Trip, outcome: "REFUND_RIDER" | "PAY_DRIVER") => {
    const reason = window.prompt(outcome === "PAY_DRIVER" ? "Pay the driver. Why?" : "Refund the rider. Why?")?.trim();
    if (!reason) return;
    setBusy(trip.id); setNote(null);
    try {
      await adminJson(`/admin/stellar/escrow/${trip.id}/resolve`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ outcome, reason }) });
      refresh();
    } catch (e) {
      setNote(e instanceof AdminApiError ? e.message : "That did not work.");
    } finally {
      setBusy(null);
    }
  };
  const evidence = async () => {
    setBusy("file"); setNote(null);
    try {
      const res = await adminFetch("/admin/stellar/escrow/evidence");
      if (!res.ok) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(await res.json(), null, 2)], { type: "application/json" }));
      link.download = `wheelers-escrow-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      setNote("The file was not made. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      title="Trip escrow (test USDC)"
      right={<span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
        {data.contract ? <a href={data.contract.url} target="_blank" rel="noreferrer" className="admin-user-link">Contract ↗</a> : null}
        <button type="button" className="admin-btn-ghost" disabled={busy === "file"} onClick={() => void evidence()}>{busy === "file" ? "Making…" : "Evidence file"}</button>
      </span>}>
      <div style={{ padding: 16, display: "grid", gap: 6, fontSize: 13.5 }}>
        <span>
          Contract holds <strong>{data.held?.contract ?? "—"} USDC</strong>, our open fares <strong>{data.held?.ours} USDC</strong>
          {data.held?.match === false ? <span className="admin-badge orange" style={{ marginLeft: 8 }}>Different (a step may be on its way)</span> : null}
        </span>
        <span style={{ color: "#786F68" }}>{Object.entries(data.counts ?? {}).map(([k, n]) => `${k.toLowerCase()} ${n}`).join(" · ") || "No fares yet"}</span>
        <span style={{ color: "#786F68" }}>Testers: {(data.testers ?? []).map((t) => `${t.name ?? "—"} (${t.ready ? `${t.usdc} USDC` : "not ready"})`).join(", ") || "none listed"}</span>
        {note ? <span style={{ color: "#B00020", fontWeight: 600 }}>{note}</span> : null}
      </div>
      {(data.trips ?? []).length === 0 ? <EmptyState>No fares yet.</EmptyState> : (
        <TableWrap>
          <table className="admin-table">
            <thead><tr><th>When</th><th>Ride</th><th>Fare</th><th>Status</th><th>Rider / driver / Wheelers</th><th>Transactions</th></tr></thead>
            <tbody>
              {data.trips!.map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{new Date(t.createdAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}</td>
                  <td><a href={`/admin/dashboard/rides/${t.rideId}`}>Open</a>{t.attempt > 1 ? ` · driver ${t.attempt}` : ""}</td>
                  <td>{t.amountUsdc} USDC<div style={{ fontSize: 12, color: "#786F68" }}>₦{t.fareNgn.toLocaleString("en-NG")}</div></td>
                  <td>
                    <span className={`admin-badge ${TONE[t.status] ?? "blue"}`}>{t.status.toLowerCase()}</span>
                    {t.cancelledBy ? <div style={{ fontSize: 12, color: "#786F68" }}>by the {t.cancelledBy}</div> : null}
                    {t.resolve ? <div style={{ fontSize: 12, color: "#786F68" }}>{t.resolve.outcome === "PAY_DRIVER" ? "Paid the driver" : "Refunded"} · {t.resolve.by}: {t.resolve.reason}</div> : null}
                    {t.note ? <div style={{ fontSize: 12, color: "#B04A00" }}>{t.note}</div> : null}
                    {t.status === "FROZEN" && !t.resolve && isOwner ? (
                      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                        <button type="button" className="admin-btn-ghost" disabled={busy === t.id} onClick={() => void decide(t, "REFUND_RIDER")}>Refund rider</button>
                        <button type="button" className="admin-btn-ghost" disabled={busy === t.id} onClick={() => void decide(t, "PAY_DRIVER")}>Pay driver</button>
                      </div>
                    ) : null}
                  </td>
                  <td>{t.toRider === null ? "—" : `${t.toRider} / ${t.toDriver} / ${t.toWheelers}`}</td>
                  <td>{t.txs.map((x) => <a key={x.hash} href={x.url} target="_blank" rel="noreferrer" style={{ marginRight: 8, whiteSpace: "nowrap" }}>{CALL[x.call] ?? x.call} ↗</a>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>
  );
}
