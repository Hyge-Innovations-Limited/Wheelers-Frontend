"use client";

import Link from "next/link";
import { Seen } from "@/components/admin/seen-mark";
import { DriverTag } from "@/components/admin/driver-tag";
import { useState } from "react";
import { BarChart, CHART_COLORS } from "@/components/admin/charts";
import { useAdminData, useDebounced } from "@/components/admin/use-admin-data";
import { adminFetch } from "@/lib/admin-api";
import { displayName, formatDate, formatDateTime, formatNaira, formatNumber, formatPercent } from "@/lib/admin-format";
import {
  Card,
  EmptyState,
  ErrorState,
  FilterTabs,
  PageHeader,
  Pagination,
  RefreshButton,
  SearchInput,
  SectionLabel,
  Spinner,
  StatCard,
  StatGrid,
  TableWrap,
} from "@/components/admin/ui";

type Status = "PENDING" | "QUALIFIED_RIDE" | "EXPIRED_NO_RIDE" | "CLOSED";
/** driver: null for a rider; absent on older servers. */
type DriverLabel = { verified: boolean } | null;
type Person = { id: string; name: string | null; phone: string | null; driver?: DriverLabel };

type Referrals = {
  from: string;
  to: string;
  rules: { rewardNgn: number; rideCreditDays: number; driverMonthlyLimit: number };
  /** Referral rewards (14 Dec 2026); absent on older servers. */
  rewards?: {
    byKind: Array<{ kind: RewardKind; paid: number; reversed: number; paidNgn: number }>;
    spentNgn: { cash: number; feeCredit: number; rideCredit: number };
    driversAtLimit: Array<{ userId: string; name: string | null; driver?: DriverLabel; paid: number; over: number }>;
    sameBankAccount: Array<{ referralId: string; kind: RewardKind; amountNgn: number; at: string; referrer: { id: string; name: string | null; driver?: DriverLabel }; referred: { id: string; name: string | null; driver?: DriverLabel } }>;
  };
  summary: {
    referred: number; referrers: number; rode: number; noRide: number; waiting: number; closed: number;
    rodeRate: number | null; avgDaysToFirstRide: number | null; codes: number; codesInPeriod: number; referrersEver: number;
  };
  cashback: {
    earnedNgn: number; earnedForRidesNgn: number; earnedNoRideNgn: number; spentNgn: number;
    availableNgn: number; peopleWithCashback: number; frozenNgn: number;
  };
  byDay: Array<{ day: string; referred: number; rode: number }>;
  topReferrers: Array<{ userId: string; name: string | null; phone: string | null; driver?: DriverLabel; code: string | null; referred: number; rode: number; waiting: number; earnedNgn: number; lastReferredAt: string }>;
  referrals: {
    total: number;
    limit: number;
    offset: number;
    rows: Array<{
      id: string; code: string; status: Status; appliedAt: string; expiresAt: string; qualifiedAt: string | null;
      referrer: Person; referred: Person;
      firstRide: { id: string; tripNumber: number; completedAt: string | null; fareNgn: number | null } | null;
      friendTrips: number;
      cashback: { amountNgn: number; status: string } | null;
      reward?: { kind: RewardKind; amountNgn: number; status: "PAID" | "REVERSED" | string; month: string } | null;
    }>;
  };
};

type RewardKind = "RIDE_CREDIT" | "DRIVER_CASH" | "FEE_CREDIT" | "OVER_LIMIT" | "NONE";
const REWARD_WORDS: Record<string, string> = {
  RIDE_CREDIT: "Ride credit",
  DRIVER_CASH: "Cash",
  FEE_CREDIT: "Fee credit",
  OVER_LIMIT: "Over the limit",
  NONE: "Nothing (rider invited a driver)",
};

const STATUS_WORDS: Record<Status, { label: string; badge: string }> = {
  PENDING: { label: "Waiting for a ride", badge: "admin-badge orange" },
  QUALIFIED_RIDE: { label: "Rode", badge: "admin-badge green" },
  EXPIRED_NO_RIDE: { label: "No ride in time", badge: "admin-badge gray" },
  CLOSED: { label: "Closed", badge: "admin-badge gray" },
};

const CASHBACK_WORDS: Record<string, string> = { AVAILABLE: "to spend", FROZEN: "frozen", USED: "spent", EXPIRED: "expired" };

type Codes = {
  total: number;
  limit: number;
  offset: number;
  rows: Array<{
    userId: string; name: string | null; phone: string | null; role: string; driver?: DriverLabel; code: string; active: boolean; codeCreatedAt: string;
    referred: number; rode: number; waiting: number; noRide: number; lastReferredAt: string | null; earnedNgn: number; availableNgn: number;
  }>;
};
type CodeSort = "referred" | "cashback" | "newest";

const LIMIT = 50;
const lagosDay = (offsetDays = 0) => new Date(Date.now() + 3600_000 - offsetDays * 86_400_000).toISOString().slice(0, 10);
const tripId = (n: number) => `WH-${String(n).padStart(5, "0")}`;

/** A person: their name opens their referrals (code, friends, cashback). */
function Who({ person }: { person: Person }) {
  return (
    <>
      <Link href={`/admin/dashboard/referrals/${person.id}`} className="admin-user-link">{displayName(person)}</Link>
      <DriverTag driver={person.driver} />
      {person.name && person.phone ? <span className="admin-sub"><Seen>{person.phone}</Seen></span> : null}
    </>
  );
}

/**
 * Referrals: who brought whom, whether the friend rode, and the cashback it
 * earned the person who brought them. The period counts a referral on the day
 * the friend used the code.
 */
export default function ReferralsPage() {
  const [from, setFrom] = useState(() => lagosDay(29));
  const [to, setTo] = useState(() => lagosDay(0));
  const [status, setStatus] = useState<"" | Status>("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const q = useDebounced(search.trim());
  // Everyone with a code, of all time: the dates do not narrow this list.
  const [codeSearch, setCodeSearch] = useState("");
  const [codeSort, setCodeSort] = useState<CodeSort>("referred");
  const [codeOffset, setCodeOffset] = useState(0);
  const cq = useDebounced(codeSearch.trim());
  const codeParams = new URLSearchParams({ sort: codeSort, limit: String(LIMIT), offset: String(codeOffset) });
  if (cq) codeParams.set("q", cq);
  const codes = useAdminData<Codes>(`/admin/referrals/codes?${codeParams}`, [codeSort, cq, codeOffset]);

  const params = new URLSearchParams({ from, to, limit: String(LIMIT), offset: String(offset) });
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  const { data, error, loading, refresh } = useAdminData<Referrals>(`/admin/referrals?${params}`, [from, to, status, q, offset]);

  // A new filter starts the list from the top.
  const changed = <T,>(set: (value: T) => void) => (value: T) => { set(value); setOffset(0); };

  const s = data?.summary;
  const c = data?.cashback;
  const rules = data?.rules;

  return (
    <>
      <PageHeader
        title="Referrals"
        subtitle={rules && rules.rewardNgn
          ? `${formatNaira(rules.rewardNgn)} once a friend's first ride ends: ride credit for a rider (ends after ${rules.rideCreditDays} days), cash for a driver a driver brought, fee credit for a rider a driver brought. Drivers: ${rules.driverMonthlyLimit} a month.`
          : "Who brought whom, and what it earned them"}
        actions={<RefreshButton busy={loading || codes.loading} onClick={() => { refresh(); codes.refresh(); }} />}
      />

      <div className="admin-card" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end", padding: 14 }}>
        <label style={{ display: "grid", gap: 4, fontSize: 12.5, color: "#786F68" }}>
          From
          <input type="date" value={from} max={to} onChange={(e) => { const day = e.target.value; if (!day) return; setFrom(day); if (day > to) setTo(day); setOffset(0); }} className="admin-input" />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 12.5, color: "#786F68" }}>
          To
          <input type="date" value={to} min={from} onChange={(e) => { const day = e.target.value; if (!day) return; setTo(day); if (day < from) setFrom(day); setOffset(0); }} className="admin-input" />
        </label>
      </div>

      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && !error ? <Spinner label="Loading referrals…" /> : null}

      {data && s && c ? (
        <>
          <StatGrid>
            <StatCard label="Friends referred" value={formatNumber(s.referred)} hint={`by ${formatNumber(s.referrers)} ${s.referrers === 1 ? "person" : "people"} · ${formatNumber(s.codesInPeriod)} new codes`} />
            <StatCard
              label="Rode"
              value={formatNumber(s.rode)}
              tone="green"
              hint={s.rodeRate === null ? "Nobody has ridden yet" : `${formatPercent(s.rodeRate)} of friends`}
            />
            <StatCard label="Still waiting" value={formatNumber(s.waiting)} tone="orange" hint={`${formatNumber(s.noRide)} didn't ride in time`} />
            <StatCard label="Days to the first ride" value={s.avgDaysToFirstRide === null ? "—" : s.avgDaysToFirstRide.toFixed(1)} hint="on average, after using the code" />
          </StatGrid>

          <StatGrid>
            <StatCard label="Cashback given" value={formatNaira(c.earnedNgn)} hint={`${formatNaira(c.earnedForRidesNgn)} for rides · ${formatNaira(c.earnedNoRideNgn)} for no ride`} />
            <StatCard label="Cashback spent on rides" value={formatNaira(c.spentNgn)} hint="in this period" />
            <StatCard label="Waiting to be spent" value={formatNaira(c.availableNgn)} tone="green" hint={`${formatNumber(c.peopleWithCashback)} ${c.peopleWithCashback === 1 ? "person has" : "people have"} some, today`} />
            <StatCard label="Frozen" value={formatNaira(c.frozenNgn)} hint="unused; a new friend unfreezes it" />
          </StatGrid>

          {data.rewards ? <RewardsBlock rewards={data.rewards} /> : null}

          <Card title="Each day" padded>
            <BarChart
              height={200}
              data={data.byDay.map((d) => ({ label: d.day.slice(5), values: [d.referred, d.rode] }))}
              series={[
                { name: "Friends referred", color: CHART_COLORS.MUTED },
                { name: "First rides", color: CHART_COLORS.ORANGE },
              ]}
            />
          </Card>

          <SectionLabel right={<span className="admin-sub">{formatNumber(s.referrersEver)} people have ever referred · {formatNumber(s.codes)} codes</span>}>Top referrers</SectionLabel>
          <Card>
            {data.topReferrers.length === 0 ? (
              <EmptyState>Nobody used a referral code in this period.</EmptyState>
            ) : (
              <TableWrap>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Code</th>
                      <th className="num">Friends</th>
                      <th className="num">Rode</th>
                      <th className="num">Waiting</th>
                      <th className="num">Cashback</th>
                      <th>Last friend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topReferrers.map((t) => (
                      <tr key={t.userId}>
                        <td><Who person={{ id: t.userId, name: t.name, phone: t.phone, driver: t.driver }} /></td>
                        <td><code>{t.code ?? "—"}</code></td>
                        <td className="num"><strong>{formatNumber(t.referred)}</strong></td>
                        <td className="num">{formatNumber(t.rode)}</td>
                        <td className="num">{formatNumber(t.waiting)}</td>
                        <td className="num">{formatNaira(t.earnedNgn)}</td>
                        <td>{formatDate(t.lastReferredAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Card>

          <SectionLabel right={<span className="admin-sub">all time · open one to see their friends and cashback</span>}>Everyone with a code</SectionLabel>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <SearchInput value={codeSearch} onChange={(v) => { setCodeSearch(v); setCodeOffset(0); }} placeholder="Name, phone or code" />
            <FilterTabs
              value={codeSort}
              onChange={(v) => { setCodeSort(v); setCodeOffset(0); }}
              options={[
                { value: "referred", label: "Most friends" },
                { value: "cashback", label: "Most cashback" },
                { value: "newest", label: "Newest codes" },
              ]}
            />
          </div>
          <Card>
            {codes.error && !codes.data ? (
              <ErrorState error={codes.error} onRetry={codes.refresh} />
            ) : !codes.data ? (
              <Spinner label="Loading codes…" />
            ) : codes.data.rows.length === 0 ? (
              <EmptyState>{cq ? "No code matches that." : "Nobody has a referral code yet. One is made when someone opens Refer a friend."}</EmptyState>
            ) : (
              <>
                <TableWrap>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Person</th>
                        <th>Code</th>
                        <th className="num">Friends</th>
                        <th className="num">Rode</th>
                        <th className="num">Waiting</th>
                        <th className="num">Cashback given</th>
                        <th className="num">To spend</th>
                        <th>Last friend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {codes.data.rows.map((c) => (
                        <tr key={c.userId}>
                          <td>
                            <Who person={{ id: c.userId, name: c.name, phone: c.phone, driver: c.driver }} />
                            <span className="admin-sub">{c.role === "DRIVER" ? "Driver" : "Rider"}</span>
                          </td>
                          <td>
                            <code>{c.code}</code>
                            <span className="admin-sub">{c.active ? `since ${formatDate(c.codeCreatedAt)}` : "switched off"}</span>
                          </td>
                          <td className="num"><strong>{formatNumber(c.referred)}</strong></td>
                          <td className="num">{formatNumber(c.rode)}</td>
                          <td className="num">{formatNumber(c.waiting)}</td>
                          <td className="num">{formatNaira(c.earnedNgn)}</td>
                          <td className="num">{formatNaira(c.availableNgn)}</td>
                          <td>{c.lastReferredAt ? formatDate(c.lastReferredAt) : "Nobody yet"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                <Pagination offset={codes.data.offset} limit={codes.data.limit} total={codes.data.total} onChange={setCodeOffset} />
              </>
            )}
          </Card>

          <SectionLabel>Every referral</SectionLabel>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <SearchInput value={search} onChange={changed(setSearch)} placeholder="Name, phone or code" />
            <FilterTabs
              value={status}
              onChange={changed(setStatus)}
              options={[
                { value: "", label: "All" },
                { value: "PENDING", label: "Waiting" },
                { value: "QUALIFIED_RIDE", label: "Rode" },
                { value: "EXPIRED_NO_RIDE", label: "No ride" },
                { value: "CLOSED", label: "Closed" },
              ]}
            />
          </div>
          <Card>
            {data.referrals.rows.length === 0 ? (
              <EmptyState>{q || status ? "No referral matches that." : "No referrals in this period."}</EmptyState>
            ) : (
              <>
                <TableWrap>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Code used</th>
                        <th>Brought by</th>
                        <th>Friend</th>
                        <th>Status</th>
                        <th>First ride</th>
                        <th className="num">Trips</th>
                        <th>Cashback</th>
                        <th>Reward</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.referrals.rows.map((r) => {
                        const words = STATUS_WORDS[r.status] ?? { label: r.status, badge: "admin-badge gray" };
                        return (
                          <tr key={r.id}>
                            <td>
                              <code>{r.code}</code>
                              <span className="admin-sub">{formatDateTime(r.appliedAt)}</span>
                            </td>
                            <td><Who person={r.referrer} /></td>
                            <td><Who person={r.referred} /></td>
                            <td>
                              <span className={words.badge}>{words.label}</span>
                            </td>
                            <td>
                              {r.firstRide ? (
                                <>
                                  <Link href={`/admin/dashboard/rides/${r.firstRide.id}`} className="admin-user-link">{tripId(r.firstRide.tripNumber)}</Link>
                                  <span className="admin-sub">{r.firstRide.fareNgn === null ? "" : `${formatNaira(r.firstRide.fareNgn)} · `}{formatDate(r.firstRide.completedAt)}</span>
                                </>
                              ) : "—"}
                            </td>
                            <td className="num">{formatNumber(r.friendTrips)}</td>
                            <td>
                              {r.cashback ? (
                                <>
                                  {formatNaira(r.cashback.amountNgn)}
                                  <span className="admin-sub">{CASHBACK_WORDS[r.cashback.status] ?? r.cashback.status.toLowerCase()}</span>
                                </>
                              ) : "—"}
                            </td>
                            <td><RewardCell referralId={r.id} reward={r.reward ?? null} onTaken={refresh} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
                <Pagination offset={data.referrals.offset} limit={data.referrals.limit} total={data.referrals.total} onChange={setOffset} />
              </>
            )}
          </Card>
        </>
      ) : null}
    </>
  );
}

/** What referrals gave and cost in the period, drivers at the monthly limit, and pairs to look at. */
function RewardsBlock({ rewards }: { rewards: NonNullable<Referrals["rewards"]> }) {
  const kind = (k: RewardKind) => rewards.byKind.find((row) => row.kind === k);
  const spent = rewards.spentNgn.cash + rewards.spentNgn.feeCredit + rewards.spentNgn.rideCredit;
  return (
    <>
      <StatGrid>
        <StatCard label="Ride credit given" value={formatNumber(kind("RIDE_CREDIT")?.paid ?? 0)} hint={formatNaira(kind("RIDE_CREDIT")?.paidNgn ?? 0)} />
        <StatCard label="Driver cash given" value={formatNumber(kind("DRIVER_CASH")?.paid ?? 0)} hint={formatNaira(kind("DRIVER_CASH")?.paidNgn ?? 0)} />
        <StatCard label="Fee credit given" value={formatNumber(kind("FEE_CREDIT")?.paid ?? 0)} hint={formatNaira(kind("FEE_CREDIT")?.paidNgn ?? 0)} />
        <StatCard
          label="Referrals cost"
          value={formatNaira(spent)}
          tone="orange"
          hint={`cash ${formatNaira(rewards.spentNgn.cash)} · fee credit used ${formatNaira(rewards.spentNgn.feeCredit)} · ride credit used ${formatNaira(rewards.spentNgn.rideCredit)}`}
        />
      </StatGrid>
      {rewards.driversAtLimit.length > 0 ? (
        <Card title="Drivers at the monthly limit" padded>
          <TableWrap>
            <table className="admin-table">
              <thead><tr><th>Driver</th><th className="num">Paid this month</th><th className="num">Over the limit</th></tr></thead>
              <tbody>
                {rewards.driversAtLimit.map((d) => (
                  <tr key={d.userId}>
                    <td><Who person={{ id: d.userId, name: d.name, phone: null, driver: d.driver }} /></td>
                    <td className="num">{formatNumber(d.paid)}</td>
                    <td className="num">{formatNumber(d.over)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      ) : null}
      {rewards.sameBankAccount.length > 0 ? (
        <Card title="To look at: same bank account" padded>
          <TableWrap>
            <table className="admin-table">
              <thead><tr><th>Brought by</th><th>Friend</th><th>Reward</th><th>When</th></tr></thead>
              <tbody>
                {rewards.sameBankAccount.map((x) => (
                  <tr key={x.referralId}>
                    <td><Who person={{ id: x.referrer.id, name: x.referrer.name, phone: null, driver: x.referrer.driver }} /></td>
                    <td><Who person={{ id: x.referred.id, name: x.referred.name, phone: null, driver: x.referred.driver }} /></td>
                    <td>{REWARD_WORDS[x.kind] ?? x.kind} · {formatNaira(x.amountNgn)}</td>
                    <td>{formatDate(x.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      ) : null}
    </>
  );
}

/** A referral's reward, and Take back (owners; the server refuses anyone else). */
function RewardCell({ referralId, reward, onTaken }: { referralId: string; reward: { kind: RewardKind; amountNgn: number; status: string } | null; onTaken: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!reward) return <>—</>;
  const words = REWARD_WORDS[reward.kind] ?? reward.kind;
  const takeBack = async () => {
    const reason = window.prompt("Why take this reward back? (cheating, a fake ride…)");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetch(`/admin/referrals/${referralId}/take-back`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      if (res.ok) onTaken();
      else setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Could not take it back.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {reward.amountNgn > 0 ? `${words} · ${formatNaira(reward.amountNgn)}` : words}
      {reward.status === "REVERSED" ? <span className="admin-sub">taken back</span> : null}
      {reward.status === "PAID" && reward.amountNgn > 0 ? (
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => void takeBack()} style={{ marginTop: 4 }}>
          {busy ? "Taking back…" : "Take back"}
        </button>
      ) : null}
      {error ? <span className="admin-sub" style={{ color: "#B42318" }}>{error}</span> : null}
    </>
  );
}
