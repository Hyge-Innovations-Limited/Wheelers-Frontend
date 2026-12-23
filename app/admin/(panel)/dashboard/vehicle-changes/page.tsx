"use client";

import Link from "next/link";
import { Marked, Seen } from "@/components/admin/seen-mark";
import { useState } from "react";

import { adminFetch } from "@/lib/admin-api";

import { Card, EmptyState, ErrorState, PageHeader, RefreshButton, Spinner, TableWrap } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";
import { DriverTabs } from "@/components/admin/driver-tabs";

/**
 * New cars (Timi, 21 Dec 2026): an approved driver who changes car sends the
 * new car's details, photos (front, back, side, boot) and papers from the app.
 * Approving puts the new car on the driver; sending back tells the driver why
 * (push, in-app and SMS).
 */

type Status = "PENDING" | "APPROVED" | "REJECTED";
interface Car { vehicleMake: string | null; vehicleModel: string | null; vehiclePlate: string | null; vehicleYear: number | null }
interface Row {
  id: string; status: Status; driverId: string; name: string | null; phone: string | null;
  from: Car; to: Car; sentAt: string; decidedAt: string | null; decidedBy: string | null; reason: string | null;
}
interface List { pending: number; changes: Row[] }
interface Detail {
  id: string; status: Status; driverId: string; name: string | null; phone: string | null;
  from: Car | null; to: Car;
  photos: Array<{ place: string | null; url: string | null }>;
  papers: Array<{ type: string; label: string; fileType: string; url: string | null; number: string | null; expiresOn: string | null; issuedOn: string | null }>;
  sentAt: string; decidedAt: string | null; decidedBy: string | null; reason: string | null;
}

const TABS: Array<{ key: Status; label: string; empty: string }> = [
  { key: "PENDING", label: "To check", empty: "No new car is waiting." },
  { key: "APPROVED", label: "Approved", empty: "No new car approved yet." },
  { key: "REJECTED", label: "Sent back", empty: "No new car sent back." },
];
const PLACE: Record<string, string> = { front: "Front", back: "Back", side: "Side", boot: "Boot (CNG tank)" };

const carWords = (c: Car | null) =>
  c ? [c.vehicleMake, c.vehicleModel, c.vehicleYear].filter(Boolean).join(" ") + (c.vehiclePlate ? ` · ${c.vehiclePlate}` : "") || "—" : "—";
const dayWords = (iso: string | null) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });

export default function VehicleChangesPage() {
  const [status, setStatus] = useState<Status>("PENDING");
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useAdminData<List>(`/admin/vehicle-changes?status=${status}`, [status], { refreshMs: 60_000 });
  const tab = TABS.find((t) => t.key === status)!;

  return (
    <>
      <DriverTabs />
      <PageHeader
        title="New cars"
        subtitle={list.data ? `${list.data.pending} waiting` : "Drivers changing car"}
        actions={<RefreshButton onClick={list.refresh} busy={list.loading} />}
      />

      <div className="admin-range-tabs" role="tablist" aria-label="Status" style={{ marginBottom: 14 }}>
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={status === t.key}
            className={`admin-range-tab${status === t.key ? " active" : ""}`}
            onClick={() => { setStatus(t.key); setOpenId(null); }}>
            {t.label}
          </button>
        ))}
      </div>

      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refresh} /> : null}
      {!list.data && list.loading ? <Spinner label="Loading" /> : null}

      {openId ? <ChangeDetail id={openId} onClose={() => setOpenId(null)} onDecided={() => { setOpenId(null); list.refresh(); }} /> : null}

      {list.data ? (
        <Card title={tab.label} right={`${list.data.changes.length} shown`}>
          {list.data.changes.length === 0 ? <EmptyState>{tab.empty}</EmptyState> : (
            <TableWrap>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Driver</th>
                    {status !== "APPROVED" ? <th>Car now</th> : null}
                    <th>New car</th>
                    <th>Sent</th>
                    {status !== "PENDING" ? <th>Decided</th> : null}
                    {status === "REJECTED" ? <th>Told the driver</th> : null}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.changes.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link href={`/admin/dashboard/drivers/${row.driverId}`}>{row.name ?? "Driver"}</Link>
                        {row.phone ? <div style={{ fontSize: 12, color: "#786F68" }}><Seen>{row.phone}</Seen></div> : null}
                      </td>
                      {status !== "APPROVED" ? <td>{carWords(row.from)}</td> : null}
                      <td style={{ fontWeight: 600 }}>{carWords(row.to)}</td>
                      <td>{when(row.sentAt)}</td>
                      {status !== "PENDING" ? <td>{row.decidedAt ? when(row.decidedAt) : "—"}{row.decidedBy ? <div style={{ fontSize: 12, color: "#786F68" }}>{row.decidedBy}</div> : null}</td> : null}
                      {status === "REJECTED" ? <td>{row.reason ?? "—"}</td> : null}
                      <td>
                        <button type="button" className="admin-btn-secondary" onClick={() => setOpenId(row.id)}>
                          {status === "PENDING" ? "Check" : "Open"}
                        </button>
                      </td>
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

function ChangeDetail({ id, onClose, onDecided }: { id: string; onClose: () => void; onDecided: () => void }) {
  const { data, error, loading, refresh } = useAdminData<Detail>(`/admin/vehicle-changes/${id}`, [id]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const decide = async (decision: "approve" | "reject") => {
    if (decision === "reject" && reason.trim().length < 3) { setNote("Say why: it is what the driver is told."); return; }
    if (decision === "approve" && !window.confirm("Approve this car? It replaces the driver's car now.")) return;
    setBusy(true); setNote(null);
    try {
      const res = await adminFetch(`/admin/vehicle-changes/${id}/decide`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "approve" ? { decision } : { decision, reason: reason.trim() }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) { setNote(body?.error ?? "Could not save that."); return; }
      onDecided();
    } catch {
      setNote("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={data ? `${data.name ?? "Driver"}: new car` : "New car"} right={<button type="button" className="admin-btn-secondary" onClick={onClose}>Close</button>}>
      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && loading ? <Spinner label="Loading" /> : null}
      {data ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            {data.from ? (
              <div>
                <div style={{ fontSize: 12.5, color: "#786F68" }}>Car now</div>
                <div>{carWords(data.from)}</div>
              </div>
            ) : null}
            <div>
              <div style={{ fontSize: 12.5, color: "#786F68" }}>New car</div>
              <div style={{ fontWeight: 700 }}>{carWords(data.to)}</div>
            </div>
            <div>
              <div style={{ fontSize: 12.5, color: "#786F68" }}>Sent</div>
              <div>{when(data.sentAt)}</div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10 }}>
            {data.photos.map((p, i) => (
              <figure key={`${p.place}-${i}`} style={{ margin: 0 }}>
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer">
                    <Marked>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={PLACE[p.place ?? ""] ?? `Photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 10, background: "#eee", display: "block" }} />
                    </Marked>
                  </a>
                ) : <div style={{ aspectRatio: "4 / 3", borderRadius: 10, background: "#eee" }} />}
                <figcaption style={{ fontSize: 12.5, marginTop: 4 }}>{PLACE[p.place ?? ""] ?? `Photo ${i + 1}`}</figcaption>
              </figure>
            ))}
          </div>

          <TableWrap>
            <table className="admin-table">
              <thead><tr><th>Paper</th><th>Number</th><th>Issued</th><th>Expires</th><th /></tr></thead>
              <tbody>
                {data.papers.length === 0 ? <tr><td colSpan={5}>No papers sent.</td></tr> : data.papers.map((p) => (
                  <tr key={p.type}>
                    <td>{p.label}</td>
                    <td>{p.number ?? "—"}</td>
                    <td>{dayWords(p.issuedOn) ?? "—"}</td>
                    <td>{dayWords(p.expiresOn) ?? "Does not expire"}</td>
                    <td>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.fileType === "application/pdf" ? "Open PDF" : "Open"}</a> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>

          {data.status === "PENDING" ? (
            <div style={{ display: "grid", gap: 8 }}>
              <textarea
                id="vehicle-change-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why it is sent back (the driver sees this)"
                rows={2}
                style={{ width: "100%", fontSize: 14, padding: 8, borderRadius: 8, border: "1px solid #ccc" }}
              />
              {note ? <div style={{ fontSize: 13.5, fontWeight: 600, color: "#B00020" }}>{note}</div> : null}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="admin-btn-approve" disabled={busy} onClick={() => void decide("approve")}>Approve</button>
                <button type="button" className="admin-btn-reject" disabled={busy} onClick={() => void decide("reject")}>Send back</button>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13.5 }}>
              {data.status === "APPROVED" ? "Approved" : "Sent back"}
              {data.decidedAt ? ` ${when(data.decidedAt)}` : ""}{data.decidedBy ? ` by ${data.decidedBy}` : ""}
              {data.status === "REJECTED" && data.reason ? `: ${data.reason}` : ""}
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
