"use client";

import Link from "next/link";
import { Seen } from "@/components/admin/seen-mark";
import { useState } from "react";

import { Card, EmptyState, ErrorState, PageHeader, RefreshButton, Spinner, TableWrap } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";

/**
 * Chats: every rider's (and driver's) chat with Wheelers, newest first, or every
 * trip, or every message the bot sent (Bot sent). Opening one shows it like
 * WhatsApp, with every tap in between.
 * Owners and support; every view is logged.
 */

interface Person { userId: string; name: string | null; phone: string | null; lastAt: string | null; messages: number; trips: number; lastText: string | null }
interface Trip { rideId: string; tripId: string | null; status: string; createdAt: string; pickup: string; dest: string; fareNgn: number | null; riderName: string | null; riderPhone: string | null; driverName: string | null; chats: number; calls: number }
interface Sent { id: string; userId: string; name: string | null; phone: string | null; content: string; kind: string; at: string }
interface Page<T> { total: number; items: T[] }
interface SentPage extends Page<Sent> { counts: Array<{ kind: string; today: number; week: number }> }

const TABS = [["people", "By person"], ["trips", "By trip"], ["sent", "Bot sent"]] as const;
type Tab = (typeof TABS)[number][0];

const PAGE = 50;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" }) : "—";

export default function ChatsPage() {
  const [tab, setTab] = useState<Tab>("people");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [offset, setOffset] = useState(0);
  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (q.trim()) params.set("q", q.trim());
  if (tab === "sent" && kind) params.set("kind", kind);
  const path = `/admin/chats/${tab}?${params.toString()}`;
  // One list per tab, so switching never shows one tab's rows in the other's table while the new ones load.
  const people = useAdminData<Page<Person>>(tab === "people" ? path : null, [path]);
  const trips = useAdminData<Page<Trip>>(tab === "trips" ? path : null, [path]);
  const sent = useAdminData<SentPage>(tab === "sent" ? path : null, [path]);
  const { data, error, loading, refresh } = tab === "people" ? people : tab === "trips" ? trips : sent;
  const noun = tab === "people" ? ["person", "people"] : tab === "trips" ? ["trip", "trips"] : ["message", "messages"];

  return (
    <>
      <PageHeader title="Chats" actions={<RefreshButton onClick={refresh} busy={loading} />} />

      <Card padded>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          {TABS.map(([t, label]) => (
            <button key={t} type="button" className={tab === t ? "admin-btn-approve" : "admin-btn-ghost"} onClick={() => { setTab(t); setOffset(0); setKind(""); }}>
              {label}
            </button>
          ))}
          <input
            className="admin-input"
            style={{ flex: "1 1 240px" }}
            value={q}
            placeholder={tab === "people" ? "Name or phone" : tab === "trips" ? "Trip code, name or phone" : "Name, phone or words sent"}
            onChange={(e) => { setQ(e.target.value); setOffset(0); }}
          />
        </div>
      </Card>

      {tab === "sent" && sent.data ? (
        <Card title="Sent by type">
          {sent.data.counts.length === 0 ? <EmptyState>Nothing sent in the last 7 days.</EmptyState> : (
            <TableWrap>
              <table className="admin-table">
                <thead><tr><th>Type</th><th>Today</th><th>7 days</th><th /></tr></thead>
                <tbody>
                  {sent.data.counts.map((c) => (
                    <tr key={c.kind}>
                      <td style={{ fontWeight: 700 }}>{c.kind}</td>
                      <td>{c.today.toLocaleString("en-NG")}</td>
                      <td>{c.week.toLocaleString("en-NG")}</td>
                      <td>
                        <button type="button" className={kind === c.kind ? "admin-btn-approve" : "admin-btn-ghost"} onClick={() => { setKind(kind === c.kind ? "" : c.kind); setOffset(0); }}>
                          {kind === c.kind ? "Showing" : "Show"}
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

      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && loading ? <Spinner label="Loading chats" /> : null}

      {data ? (
        <Card title={`${data.total.toLocaleString("en-NG")} ${data.total === 1 ? noun[0] : noun[1]}${tab === "sent" && kind ? ` · ${kind}` : ""}`}>
          {data.items.length === 0 ? <EmptyState>No chats.</EmptyState> : (
            <TableWrap>
              <table className="admin-table">
                {tab === "sent" ? (
                  <>
                    <thead><tr><th>To</th><th>Message</th><th>Type</th><th>When</th></tr></thead>
                    <tbody>
                      {(sent.data?.items ?? []).map((m) => (
                        <tr key={m.id}>
                          <td>
                            <Link href={`/admin/dashboard/chats/people/${m.userId}`} style={{ fontWeight: 700 }}>{m.name ?? "No name"}</Link>
                            {m.phone ? <div style={{ fontSize: 12, color: "#786F68" }}><Seen>{m.phone}</Seen></div> : null}
                          </td>
                          <td style={{ maxWidth: 420, fontSize: 13, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.content}</td>
                          <td>{m.kind}</td>
                          <td style={{ whiteSpace: "nowrap" }}>{when(m.at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : tab === "people" ? (
                  <>
                    <thead><tr><th>Person</th><th>Last</th><th>Trips</th><th>Messages</th><th /></tr></thead>
                    <tbody>
                      {(people.data?.items ?? []).map((p) => (
                        <tr key={p.userId}>
                          <td>
                            <Link href={`/admin/dashboard/chats/people/${p.userId}`} style={{ fontWeight: 700 }}>{p.name ?? "No name"}</Link>
                            {p.phone ? <div style={{ fontSize: 12, color: "#786F68" }}><Seen>{p.phone}</Seen></div> : null}
                          </td>
                          <td style={{ maxWidth: 340 }}>
                            <div style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.lastText?.split("\n")[0] ?? "—"}</div>
                            <div style={{ fontSize: 12, color: "#786F68" }}>{when(p.lastAt)}</div>
                          </td>
                          <td>{p.trips}</td>
                          <td>{p.messages}</td>
                          <td><Link href={`/admin/dashboard/chats/people/${p.userId}`}>Open</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead><tr><th>Trip</th><th>Rider</th><th>Driver</th><th>When</th><th>Chat</th><th /></tr></thead>
                    <tbody>
                      {(trips.data?.items ?? []).map((t) => (
                        <tr key={t.rideId}>
                          <td>
                            <Link href={`/admin/dashboard/chats/trips/${t.rideId}`} style={{ fontWeight: 700 }}>{t.tripId ?? "—"}</Link>
                            <div style={{ fontSize: 12, color: "#786F68" }}>{t.pickup} → {t.dest}</div>
                          </td>
                          <td>{t.riderName ?? "—"}{t.riderPhone ? <div style={{ fontSize: 12, color: "#786F68" }}>{t.riderPhone}</div> : null}</td>
                          <td>{t.driverName ?? "—"}</td>
                          <td>{when(t.createdAt)}<div style={{ fontSize: 12, color: "#786F68" }}>{(t.status ?? "").toLowerCase().replace(/_/g, " ")}</div></td>
                          <td>{t.chats} messages · {t.calls} calls</td>
                          <td><Link href={`/admin/dashboard/chats/trips/${t.rideId}`}>Open</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </TableWrap>
          )}
          {data.total > PAGE ? (
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
              <button type="button" className="admin-btn-ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</button>
              <button type="button" className="admin-btn-ghost" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Older</button>
            </div>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
