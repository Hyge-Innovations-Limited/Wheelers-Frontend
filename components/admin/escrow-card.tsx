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
  /** Locked through the split contract: who shares the driver's part, and what each was paid. */
  split?: { fleet: Share | null; agent: Share | null } | null;
}
interface Share { key: string; url: string; percent: number; paid: string | null }
interface Keyed { key: string; url: string }
interface Partner extends Keyed { id: string; kind: "FLEET_OWNER" | "AGENT"; name?: string; phone?: string | null }
interface DriverShares {
  driver: Keyed & { name?: string | null; phone?: string | null }; driverPercent: number;
  fleet: (Keyed & { percent: number; name?: string }) | null; agent: (Keyed & { percent: number; name?: string }) | null;
  status: string; tx: { hash: string; url: string } | null; note?: string | null; at: string;
}
interface Sum { transactions: number; feeXlm: number; refused: number }
interface View {
  enabled: boolean; contract?: { id: string; url: string }; accounts?: Record<string, { key: string; url: string }>; held?: { ours: string; contract: string | null; match: boolean | null };
  counts?: Record<string, number>; testers?: Array<{ name: string | null; role: string; ready: boolean; usdc: string | null; key: string | null; xlm?: number | null }>; trips?: Trip[];
  /** Who pays the network fees (the relayer, or the operator) and what it has paid. */
  paymaster?: { relayer: boolean; paidBy: Keyed | null; rules: { maxFeeXlm: number; dailyPerAccount: number | null } | null; today: Sum; all: Sum };
  /** The split contract: fleet owners, agents and each driver's shares. `contract: null`: not set up. */
  shares?: { contract: { id: string; url: string } | null; partners: Partner[]; drivers: DriverShares[] };
  /** Drivers as the rating contract has them. */
  ratings?: { contract: { id: string; url: string } | null; drivers: Array<Keyed & { name?: string | null; trips: number; ratings: number; rating: number | null }> };
}
const xlm = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 4 });
/** A form field of a set width in a wrapping row (the panel's inputs are full width by default). */
const field = (width: number) => ({ width, minWidth: 0, flex: "0 0 auto" }) as const;
const TONE: Record<string, string> = { RELEASED: "green", RESOLVED: "green", CANCELLED: "gray", FAILED: "gray", FROZEN: "red" };
const CALL: Record<string, string> = { lock: "Lock", arrive: "Arrived", start: "Started", release: "Release", cancel_by_rider: "Rider cancelled", cancel_by_driver: "Driver cancelled", expire: "Freeze", resolve: "Resolved" };

export function EscrowCard() {
  const { isOwner } = useAdminSession();
  const { data, refresh } = useAdminData<View>("/admin/stellar/escrow", [], { refreshMs: 15_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** Why a partner or a driver's shares were not taken: said beside those forms, not in the card above them. */
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [partner, setPartner] = useState({ name: "", phone: "", kind: "FLEET_OWNER" });
  const [ask, setAsk] = useState({ driverPhone: "", fleetPartnerId: "", fleetPercent: "", agentPartnerId: "", agentPercent: "" });
  if (!data?.enabled) return null;

  /** An owner's change to the shares: sent, then the page read again (the contract takes a few seconds). */
  const post = async (what: "partners" | "splits", body: Record<string, unknown>, done: () => void) => {
    setBusy(what); setShareNote(null);
    try {
      await adminJson(`/admin/stellar/escrow/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      done();
      refresh();
    } catch (e) {
      setShareNote(e instanceof AdminApiError ? e.message : "That did not work.");
    } finally {
      setBusy(null);
    }
  };
  const shares = data.shares?.contract ? data.shares : null;
  const fleets = (shares?.partners ?? []).filter((p) => p.kind === "FLEET_OWNER");
  const agents = (shares?.partners ?? []).filter((p) => p.kind === "AGENT");
  const pay = data.paymaster;
  const rated = data.ratings?.contract ? data.ratings : null;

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
    <>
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
        <span style={{ color: "#786F68" }}>Testers: {(data.testers ?? []).map((t) => `${t.name ?? "—"} (${t.ready ? `${t.usdc} USDC` : "not ready"}${pay?.relayer && t.xlm != null ? `, ${xlm(t.xlm)} XLM` : ""})`).join(", ") || "none listed"}</span>
        {pay ? (
          <span style={{ color: "#786F68" }}>
            Network fees paid by {pay.paidBy ? <a href={pay.paidBy.url} target="_blank" rel="noreferrer" className="admin-user-link">{pay.relayer ? "the relayer ↗" : "the operator ↗"}</a> : pay.relayer ? "the relayer (not answering)" : "the operator"}
            {" · "}today {pay.today.transactions} for {xlm(pay.today.feeXlm)} XLM · in all {pay.all.transactions} for {xlm(pay.all.feeXlm)} XLM
            {pay.all.refused ? <span className="admin-badge orange" style={{ marginLeft: 8 }}>{pay.all.refused} refused by our rules</span> : null}
          </span>
        ) : null}
        {note ? <span style={{ color: "#B00020", fontWeight: 600 }}>{note}</span> : null}
      </div>
      {(data.trips ?? []).length === 0 ? <EmptyState>No fares yet.</EmptyState> : (
        <TableWrap>
          <table className="admin-table">
            <thead><tr><th>When</th><th>Ride</th><th>Fare</th><th>Status</th><th>Rider / driver / Wheelers</th>{shares ? <th>Fleet owner / agent</th> : null}<th>Transactions</th></tr></thead>
            <tbody>
              {data.trips!.map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{new Date(t.createdAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}</td>
                  <td><a href={`/admin/dashboard/rides/${t.rideId}`}>Open</a>{t.attempt > 1 ? ` · driver ${t.attempt}` : ""}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{t.amountUsdc} USDC<div style={{ fontSize: 12, color: "#786F68" }}>₦{t.fareNgn.toLocaleString("en-NG")}</div></td>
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
                  {shares ? (
                    <td>
                      {t.split?.fleet ? <a href={t.split.fleet.url} target="_blank" rel="noreferrer" style={{ marginRight: 8, whiteSpace: "nowrap" }}>{t.split.fleet.paid ?? "—"} ({t.split.fleet.percent}%) ↗</a> : "— "}
                      {t.split?.agent ? <a href={t.split.agent.url} target="_blank" rel="noreferrer" style={{ whiteSpace: "nowrap" }}>{t.split.agent.paid ?? "—"} ({t.split.agent.percent}%) ↗</a> : "/ —"}
                    </td>
                  ) : null}
                  <td>{t.txs.map((x) => <a key={x.hash} href={x.url} target="_blank" rel="noreferrer" style={{ marginRight: 8, whiteSpace: "nowrap" }}>{CALL[x.call] ?? x.call} ↗</a>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>

    {shares ? (
      <Card title="Fare shares (fleet owners and agents)" right={<a href={shares.contract!.url} target="_blank" rel="noreferrer" className="admin-user-link">Contract ↗</a>}>
        <div style={{ padding: 16, display: "grid", gap: 10, fontSize: 13.5 }}>
          <span style={{ color: "#786F68" }}>
            {shares.partners.length === 0 ? "No fleet owner or agent yet." : shares.partners.map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{ marginRight: 12, whiteSpace: "nowrap" }}>{p.name ?? "—"} ({p.kind === "AGENT" ? "agent" : "fleet owner"}) ↗</a>
            ))}
          </span>
          {isOwner ? (
            <>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input className="admin-input" placeholder="Name" value={partner.name} onChange={(e) => setPartner({ ...partner, name: e.target.value })} style={field(200)} />
                <input className="admin-input" placeholder="Phone (optional)" value={partner.phone} onChange={(e) => setPartner({ ...partner, phone: e.target.value })} style={field(170)} />
                <select className="admin-select" style={field(150)} value={partner.kind} onChange={(e) => setPartner({ ...partner, kind: e.target.value })}>
                  <option value="FLEET_OWNER">Fleet owner</option>
                  <option value="AGENT">Agent</option>
                </select>
                <button type="button" className="admin-btn-ghost" disabled={busy === "partners" || !partner.name.trim()} onClick={() => void post("partners", partner, () => setPartner({ name: "", phone: "", kind: partner.kind }))}>Add</button>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input className="admin-input" placeholder="Driver's phone" value={ask.driverPhone} onChange={(e) => setAsk({ ...ask, driverPhone: e.target.value })} style={field(170)} />
                <select className="admin-select" style={field(190)} value={ask.fleetPartnerId} onChange={(e) => setAsk({ ...ask, fleetPartnerId: e.target.value })}>
                  <option value="">No fleet owner</option>
                  {fleets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input className="admin-input" placeholder="%" inputMode="decimal" value={ask.fleetPercent} disabled={!ask.fleetPartnerId} onChange={(e) => setAsk({ ...ask, fleetPercent: e.target.value.replace(/[^0-9.]/g, "") })} style={field(64)} />
                <select className="admin-select" style={field(170)} value={ask.agentPartnerId} onChange={(e) => setAsk({ ...ask, agentPartnerId: e.target.value })}>
                  <option value="">No agent</option>
                  {agents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input className="admin-input" placeholder="%" inputMode="decimal" value={ask.agentPercent} disabled={!ask.agentPartnerId} onChange={(e) => setAsk({ ...ask, agentPercent: e.target.value.replace(/[^0-9.]/g, "") })} style={field(64)} />
                <button type="button" className="admin-btn-ghost" disabled={busy === "splits" || !ask.driverPhone.trim()}
                  onClick={() => void post("splits", { driverPhone: ask.driverPhone, fleetPartnerId: ask.fleetPartnerId || null, fleetPercent: ask.fleetPartnerId ? ask.fleetPercent : 0, agentPartnerId: ask.agentPartnerId || null, agentPercent: ask.agentPartnerId ? ask.agentPercent : 0 }, () => setAsk({ driverPhone: "", fleetPartnerId: "", fleetPercent: "", agentPartnerId: "", agentPercent: "" }))}>
                  Set shares
                </button>
              </div>
              {shareNote ? <span style={{ color: "#B00020", fontWeight: 600 }}>{shareNote}</span> : null}
            </>
          ) : null}
        </div>
        {shares.drivers.length === 0 ? <EmptyState>No driver has shares yet.</EmptyState> : (
          <TableWrap>
            <table className="admin-table">
              <thead><tr><th>Driver</th><th>Driver keeps</th><th>Fleet owner</th><th>Agent</th><th>On the contract</th></tr></thead>
              <tbody>
                {shares.drivers.map((d) => (
                  <tr key={d.driver.key}>
                    <td><a href={d.driver.url} target="_blank" rel="noreferrer">{d.driver.name ?? "Driver"} ↗</a></td>
                    <td>{d.driverPercent}%</td>
                    <td>{d.fleet ? <a href={d.fleet.url} target="_blank" rel="noreferrer">{d.fleet.name} · {d.fleet.percent}% ↗</a> : "—"}</td>
                    <td>{d.agent ? <a href={d.agent.url} target="_blank" rel="noreferrer">{d.agent.name} · {d.agent.percent}% ↗</a> : "—"}</td>
                    <td>
                      <span className={`admin-badge ${d.status === "SET" ? "green" : d.status === "FAILED" ? "red" : "blue"}`}>{d.status === "SET" ? "set" : d.status === "FAILED" ? "refused" : "sending"}</span>
                      {d.tx ? <a href={d.tx.url} target="_blank" rel="noreferrer" style={{ marginLeft: 8 }}>Transaction ↗</a> : null}
                      {d.note && d.status !== "SET" ? <div style={{ fontSize: 12, color: "#B04A00" }}>{d.note}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    ) : null}

    {rated ? (
      <Card title="Drivers' ratings on Stellar" right={<a href={rated.contract!.url} target="_blank" rel="noreferrer" className="admin-user-link">Contract ↗</a>}>
        {rated.drivers.length === 0 ? <EmptyState>No released trip has been counted yet.</EmptyState> : (
          <TableWrap>
            <table className="admin-table">
              <thead><tr><th>Driver</th><th>Trips</th><th>Rating</th><th>Ratings</th></tr></thead>
              <tbody>
                {rated.drivers.map((d) => (
                  <tr key={d.key}>
                    <td><a href={d.url} target="_blank" rel="noreferrer">{d.name ?? "Driver"} ↗</a></td>
                    <td>{d.trips}</td>
                    <td>{d.rating === null ? "—" : `${d.rating.toFixed(1)} ★`}</td>
                    <td>{d.ratings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    ) : null}
    </>
  );
}
