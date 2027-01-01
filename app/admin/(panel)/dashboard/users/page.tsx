"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Seen } from "@/components/admin/seen-mark";
import { dateTime } from "@/lib/date-time";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { AdminUserRow, PagedResponse } from "@/lib/admin-api";
import { adminDownload, adminJson, buildQuery } from "@/lib/admin-api";
import {
  displayName,
  formatNaira,
  formatNumber,
  driverVerificationWords,
  humanise,
  initialsOf,
  statusBadgeClass,
} from "@/lib/admin-format";
import {
  USER_DATE_FIELDS,
  USER_DATE_RANGES,
  USER_SORTS,
  describeUserDateBounds,
  lagosInputValue,
  matchesUserDate,
  sortUsers,
  userDateBounds,
  type UserDateField,
  type UserDateRange,
  type UserSort,
} from "@/lib/user-filters";
import { useDebounced } from "@/components/admin/use-admin-data";
import { adminMay, useAdminSession } from "@/lib/admin-session";
import { AskAccess } from "@/components/admin/ask-access";
import {
  EmptyState,
  ErrorState,
  FilterTabs,
  Pagination,
  PageHeader,
  SearchInput,
  Spinner,
  TableWrap,
} from "@/components/admin/ui";

type Role = "all" | "rider" | "driver";
/** Drivers by their documents (Timi, 20 Dec 2026): Driver.kycStatus APPROVED, SUBMITTED, REJECTED, PENDING. */
type Papers = "all" | "verified" | "waiting" | "sent_back" | "none";
type PaperTab = Exclude<Papers, "all">;
const PAPERS = ["verified", "waiting", "sent_back", "none"] as const;
const PAPERS_LABEL: Record<PaperTab, string> = {
  verified: "Verified",
  waiting: "Not verified",
  sent_back: "Sent back",
  none: "No documents",
};
type UsersPage = PagedResponse<AdminUserRow> & { papers?: Record<PaperTab, number> };

/** Signed up to drive, then went to the rider side: still a driver ("went") or moved to a rider since ("moved"). */
type ToRide = "" | "any" | "went" | "moved";
function toRideOf(row: AdminUserRow): "went" | "moved" | null {
  const r = row.driveToRide;
  if (!r) return null;
  if (row.isDriver) return r.wentAt ? "went" : null;
  return r.movedAt ? "moved" : null;
}

/** Did the driver ever come online (Timi, 1 Jan 2027)? "" anyone, "yes" came online at least once, "never". */
type CameOnline = "" | "yes" | "never";

const PAGE_SIZE = 25;

function papersOf(row: AdminUserRow): PaperTab {
  switch (row.driverKycStatus) {
    case "APPROVED":
      return "verified";
    case "SUBMITTED":
      return "waiting";
    case "REJECTED":
      return "sent_back";
    default:
      return "none";
  }
}

/**
 * The list endpoint pages 25 rows at a time and only sorts by a few server
 * keys, so the Users page pulls the whole filtered directory in pieces and
 * keeps date & time filtering/sorting on the client — a page of 25 is never
 * the whole answer for "who joined today".
 */
function useAllUsers(basePath: string) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string; data: AdminUserRow[] | null; error: unknown }>({
    key: "",
    data: null,
    error: null,
  });
  const requestRef = useRef(0);
  // The request key is also the loading flag: a changed filter or Refresh has
  // a new key, so what is on screen waits for the reply without an effect
  // setting loading synchronously.
  const key = `${basePath}#${nonce}`;

  useEffect(() => {
    const requestId = ++requestRef.current;
    let cancelled = false;

    const pageAt = (offset: number) =>
      `${basePath}${basePath.includes("?") ? "&" : "?"}limit=100&offset=${offset}`;

    (async () => {
      const first = await adminJson<UsersPage>(pageAt(0));
      const items = [...first.items];
      const offsets: number[] = [];
      for (let offset = 100; offset < first.total; offset += 100) offsets.push(offset);

      // Four pages at a time: a few hundred users arrive in one round trip,
      // without firing dozens of requests at once for a large directory.
      for (let i = 0; i < offsets.length; i += 4) {
        if (cancelled || requestId !== requestRef.current) return null;
        const batch = await Promise.all(
          offsets.slice(i, i + 4).map((offset) => adminJson<UsersPage>(pageAt(offset))),
        );
        if (cancelled || requestId !== requestRef.current) return null;
        for (const page of batch) items.push(...page.items);
      }
      return items;
    })()
      .then((items) => {
        if (cancelled || requestId !== requestRef.current || items === null) return;
        setState({ key, data: items, error: null });
      })
      .catch((error) => {
        if (cancelled || requestId !== requestRef.current) return;
        setState({ key, data: null, error });
      });

    return () => {
      cancelled = true;
    };
  }, [basePath, key]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return {
    data: state.data,
    error: state.key === key ? state.error : null,
    loading: state.key !== key,
    refresh,
  };
}

function UsersDirectory() {
  // Without the "User IDs and details" switch (Team), the list has no IDs and a row does not open.
  const { admin, isOwner } = useAdminSession();
  const canOpen = adminMay(admin, "user-details");
  // Everyone's numbers and emails in one download (users, drivers and riders as three Excel files): owners only,
  // as the server has it (GET /admin/insights/users-export).
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      await adminDownload("/admin/insights/users-export", "wheelers-users.zip");
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : "Download failed");
    } finally {
      setDownloading(false);
    }
  };
  const router = useRouter();
  const params = useSearchParams();

  const [role, setRole] = useState<Role>((params.get("role") as Role) || "all");
  const [sort, setSort] = useState<UserSort>(() => {
    const raw = params.get("sort");
    return USER_SORTS.find((s) => s.value === raw)?.value ?? "recent";
  });
  const [search, setSearch] = useState(params.get("q") ?? "");
  // People who have used this kind of device (the app or our web pages).
  const [device, setDevice] = useState<"" | "android" | "ios" | "computer">((params.get("device") as "android" | "ios" | "computer" | null) ?? "");
  const [dateField, setDateField] = useState<UserDateField>(() => (params.get("date") === "lastRide" ? "lastRide" : "joined"));
  const [range, setRange] = useState<UserDateRange>(() => {
    const raw = params.get("range");
    return USER_DATE_RANGES.find((r) => r.value === raw)?.value ?? "all";
  });
  const [customFrom, setCustomFrom] = useState(() => (params.get("range") === "custom" ? params.get("from") ?? "" : ""));
  const [customTo, setCustomTo] = useState(() => (params.get("range") === "custom" ? params.get("to") ?? "" : ""));
  const query = useDebounced(search);
  const [papers, setPapers] = useState<Papers>(() => {
    const raw = params.get("papers");
    return PAPERS.find((p) => p === raw) ?? "all";
  });
  // The documents tabs are for drivers only.
  const papersOn = role === "driver" ? papers : "all";
  // Who brought them in (Timi, 31 Dec 2026): "" anyone, "none" no code, "any" with a code, else one code.
  const [referrer, setReferrer] = useState(params.get("ref") ?? "");
  // Signed up to drive, then went to the rider side (Timi, 31 Dec 2026): "" anyone, "any" all of them,
  // "went" still drivers, "moved" moved to riders since.
  const [toRide, setToRide] = useState<ToRide>(() => {
    const raw = params.get("ride");
    return raw === "any" || raw === "went" || raw === "moved" ? raw : "";
  });
  // Drivers only: did they ever come online? With "Referred by", who brought in drivers who never did.
  const [cameOnline, setCameOnline] = useState<CameOnline>(() => {
    const raw = params.get("online");
    return raw === "yes" || raw === "never" ? raw : "";
  });
  const onlineOn: CameOnline = role === "driver" ? cameOnline : "";

  // Searching or refiltering should start from page one, not page seven.
  const filterKey = buildQuery({
    role,
    sort,
    q: query,
    device: device || undefined,
    papers: papersOn === "all" ? undefined : papersOn,
    ref: referrer || undefined,
    ride: toRide || undefined,
    online: onlineOn || undefined,
    date: dateField === "joined" ? undefined : dateField,
    range: range === "all" ? undefined : range,
    from: range === "custom" ? customFrom || undefined : undefined,
    to: range === "custom" ? customTo || undefined : undefined,
  });
  const [page, setPage] = useState({ key: filterKey, offset: 0 });
  const offset = page.key === filterKey ? page.offset : 0;
  const setOffset = (next: number) => setPage({ key: filterKey, offset: next });

  // Keep the URL shareable so an operator can send a filtered view to someone.
  useEffect(() => {
    router.replace(`/admin/dashboard/users${filterKey}`, { scroll: false });
  }, [filterKey, router]);

  const listPath = `/admin/users${buildQuery({
    role,
    q: query,
    device: device || undefined,
  })}`;
  const { data: allUsers, error, loading, refresh } = useAllUsers(listPath);

  const dateBounds = useMemo(() => userDateBounds(range, customFrom, customTo), [range, customFrom, customTo]);

  const inDates = useMemo(() => {
    if (!allUsers) return null;
    return allUsers.filter((u) => matchesUserDate(u, dateField, dateBounds));
  }, [allUsers, dateField, dateBounds]);

  // Each code people joined with, with its owner and how many joined with it (in the date range above).
  const referrers = useMemo(() => {
    const byCode = new Map<string, { code: string; name: string | null; count: number }>();
    for (const u of inDates ?? []) {
      const r = u.referredBy;
      if (!r) continue;
      const seen = byCode.get(r.code);
      if (seen) seen.count += 1;
      else byCode.set(r.code, { code: r.code, name: r.referrerName, count: 1 });
    }
    return [...byCode.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  }, [inDates]);
  const withCode = useMemo(() => (inDates ?? []).filter((u) => u.referredBy).length, [inDates]);

  const toRideCounts = useMemo(() => {
    const counts: Record<Exclude<ToRide, "">, number> = { any: 0, went: 0, moved: 0 };
    for (const u of inDates ?? []) {
      const kind = toRideOf(u);
      if (!kind) continue;
      counts.any += 1;
      counts[kind] += 1;
    }
    return counts;
  }, [inDates]);

  const beforeOnline = useMemo(() => {
    if (!inDates) return null;
    const byRide = !toRide ? inDates : inDates.filter((u) => (toRide === "any" ? toRideOf(u) !== null : toRideOf(u) === toRide));
    if (!referrer) return byRide;
    if (referrer === "none") return byRide.filter((u) => !u.referredBy);
    if (referrer === "any") return byRide.filter((u) => u.referredBy);
    return byRide.filter((u) => u.referredBy?.code === referrer);
  }, [inDates, referrer, toRide]);

  // Counted after the code and Drive to Ride filters, so "Gloria · GLORIA" + Never shows who she brought that never came online.
  const onlineCounts = useMemo(() => {
    const counts = { yes: 0, yesCode: 0, never: 0, neverCode: 0 };
    for (const u of beforeOnline ?? []) {
      if (!u.isDriver) continue;
      if (u.driverFirstOnlineAt) {
        counts.yes += 1;
        if (u.referredBy) counts.yesCode += 1;
      } else {
        counts.never += 1;
        if (u.referredBy) counts.neverCode += 1;
      }
    }
    return counts;
  }, [beforeOnline]);

  const dateMatched = useMemo(() => {
    if (!beforeOnline || !onlineOn) return beforeOnline;
    return beforeOnline.filter((u) => u.isDriver && (onlineOn === "yes" ? Boolean(u.driverFirstOnlineAt) : !u.driverFirstOnlineAt));
  }, [beforeOnline, onlineOn]);

  const paperCounts = useMemo(() => {
    if (!dateMatched || role !== "driver") return undefined;
    const counts: Record<PaperTab, number> = { verified: 0, waiting: 0, sent_back: 0, none: 0 };
    for (const u of dateMatched) counts[papersOf(u)] += 1;
    return counts;
  }, [dateMatched, role]);

  const visible = useMemo(() => {
    if (!dateMatched) return [];
    const byPapers = papersOn === "all" ? dateMatched : dateMatched.filter((u) => papersOf(u) === papersOn);
    return sortUsers(byPapers, sort);
  }, [dateMatched, papersOn, sort]);

  const total = visible.length;
  const pageRows = visible.slice(offset, offset + PAGE_SIZE);

  // An owner allowed details (or the hour ended): load the rows again, with or without IDs.
  const hadDetails = useRef(canOpen);
  useEffect(() => {
    if (hadDetails.current === canOpen) return;
    hadDetails.current = canOpen;
    refresh();
  }, [canOpen, refresh]);

  const changeRange = (next: UserDateRange) => {
    if (next === "custom") {
      const current = userDateBounds(range, customFrom, customTo);
      const fallback = userDateBounds("30d", "", "");
      const fromMs = current.fromMs ?? fallback.fromMs;
      const toMs = current.toMs ?? fallback.toMs;
      if (!customFrom && fromMs != null) setCustomFrom(lagosInputValue(fromMs));
      if (!customTo && toMs != null) setCustomTo(lagosInputValue(toMs - 60_000));
    }
    if (next !== "custom") {
      setCustomFrom("");
      setCustomTo("");
    }
    setRange(next);
  };

  const clearDateFilter = () => {
    setRange("all");
    setCustomFrom("");
    setCustomTo("");
  };

  const joinedSorting = sort === "recent" || sort === "oldest";
  const lastRideSorting = sort === "lastRide" || sort === "lastRideOldest";
  const toggleJoinedSort = () => setSort(sort === "recent" ? "oldest" : "recent");
  const toggleLastRideSort = () => setSort(sort === "lastRide" ? "lastRideOldest" : "lastRide");

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={
          allUsers
            ? `${formatNumber(total)} ${role === "all" ? "people" : role === "driver" ? "drivers" : "riders"}`
            : "Everyone on Wheelers"
        }
        actions={
          isOwner ? (
            <div className="admin-header-actions">
              <button type="button" className="admin-btn-ghost" onClick={() => void download()} disabled={downloading}>
                {downloading ? "Preparing download…" : "Download data"}
              </button>
            </div>
          ) : undefined
        }
      />
      {downloadError ? <div className="admin-inline-error">{downloadError}</div> : null}

      {canOpen ? null : <AskAccess area="user-details" />}

      <div className="admin-toolbar">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, email or username…" />
        <FilterTabs<Role>
          value={role}
          onChange={setRole}
          options={[
            { value: "all", label: "Everyone" },
            { value: "rider", label: "Riders" },
            { value: "driver", label: "Drivers" },
          ]}
        />
        <select className="admin-select" value={device} onChange={(e) => setDevice(e.target.value as "" | "android" | "ios" | "computer")} aria-label="Device">
          <option value="">Any device</option>
          <option value="android">Android</option>
          <option value="ios">iPhone</option>
          <option value="computer">Computer</option>
        </select>
        <select className="admin-select" value={sort} onChange={(e) => setSort(e.target.value as UserSort)} aria-label="Sort users">
          {USER_SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select className="admin-select" value={referrer} onChange={(e) => setReferrer(e.target.value)} aria-label="Referred by">
          <option value="">Referred by: anyone</option>
          <option value="any">With a code ({formatNumber(withCode)})</option>
          <option value="none">No code</option>
          {referrer && referrer !== "any" && referrer !== "none" && !referrers.some((r) => r.code === referrer) ? (
            <option value={referrer}>{referrer} (0)</option>
          ) : null}
          {referrers.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name ? `${r.name} · ${r.code}` : r.code} ({formatNumber(r.count)})
            </option>
          ))}
        </select>
        <select className="admin-select" value={toRide} onChange={(e) => setToRide(e.target.value as ToRide)} aria-label="Went to Ride">
          <option value="">Drive to Ride: anyone</option>
          <option value="any">Went to Ride, all ({formatNumber(toRideCounts.any)})</option>
          <option value="went">Went to Ride, still drivers ({formatNumber(toRideCounts.went)})</option>
          <option value="moved">Moved to riders ({formatNumber(toRideCounts.moved)})</option>
        </select>
        {role === "driver" ? (
          <select className="admin-select" value={cameOnline} onChange={(e) => setCameOnline(e.target.value as CameOnline)} aria-label="Came online">
            <option value="">Came online: anyone</option>
            <option value="yes">
              {`Came online (${formatNumber(onlineCounts.yes)}: ${formatNumber(onlineCounts.yesCode)} with a code, ${formatNumber(onlineCounts.yes - onlineCounts.yesCode)} without)`}
            </option>
            <option value="never">
              {`Never came online (${formatNumber(onlineCounts.never)}: ${formatNumber(onlineCounts.neverCode)} with a code, ${formatNumber(onlineCounts.never - onlineCounts.neverCode)} without)`}
            </option>
          </select>
        ) : null}
      </div>

      <div className="admin-toolbar">
        <span className="admin-filter-label">Date &amp; time</span>
        <select
          className="admin-select"
          value={dateField}
          onChange={(e) => setDateField(e.target.value as UserDateField)}
          aria-label="Date and time field"
        >
          {USER_DATE_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <select
          className="admin-select"
          value={range}
          onChange={(e) => changeRange(e.target.value as UserDateRange)}
          aria-label="Date and time range"
        >
          {USER_DATE_RANGES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {range === "custom" ? (
          <div className="admin-date-range">
            <input
              type="datetime-local"
              className="admin-date-input"
              aria-label="From date and time"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <span aria-hidden>to</span>
            <input
              type="datetime-local"
              className="admin-date-input"
              aria-label="To date and time"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
        ) : null}
        {range !== "all" ? (
          <>
            <span className="admin-filter-period">{describeUserDateBounds(range, dateBounds)}</span>
            <button type="button" className="admin-link-btn" onClick={clearDateFilter}>
              Clear date filter
            </button>
          </>
        ) : null}
      </div>

      {role === "driver" ? (
        <div className="admin-toolbar">
          <FilterTabs<Papers>
            value={papersOn}
            onChange={setPapers}
            options={[
              { value: "all", label: "All drivers", count: paperCounts ? PAPERS.reduce((sum, p) => sum + paperCounts[p], 0) : undefined },
              ...PAPERS.map((p) => ({ value: p, label: PAPERS_LABEL[p], count: paperCounts?.[p] })),
            ]}
          />
        </div>
      ) : null}

      {error ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : loading && !allUsers ? (
        <Spinner label="Loading users…" />
      ) : !allUsers || pageRows.length === 0 ? (
        <EmptyState>
          {query
            ? `No users match “${query}”.`
            : onlineOn
              ? onlineOn === "never"
                ? "Every driver here has come online."
                : "No driver here has come online."
            : toRide
              ? "Nobody here who went from Drive to Ride."
              : referrer
              ? "Nobody here with that code."
              : range !== "all"
              ? "No users in this date and time range."
              : papersOn !== "all"
                ? "No drivers here."
                : "No users yet."}
        </EmptyState>
      ) : (
        <>
          <TableWrap>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Referred by</th>
                  {role === "driver" ? <th>Came online</th> : null}
                  <th>WhatsApp / contact</th>
                  <th>Role</th>
                  <th>Device</th>
                  <th className="num">Rides</th>
                  <th className="num">{role === "driver" ? "Earned" : "Spent"}</th>
                  <th className="num">Wallet</th>
                  <th>
                    <button
                      type="button"
                      className={`admin-sort${joinedSorting ? " active" : ""}`}
                      onClick={toggleJoinedSort}
                      aria-label="Sort by joined date and time"
                    >
                      Joined
                      <span className="admin-sort-arrow" aria-hidden>
                        {joinedSorting ? (sort === "oldest" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  </th>
                  {role === "driver" ? <th>Papers sent</th> : null}
                  <th>
                    <button
                      type="button"
                      className={`admin-sort${lastRideSorting ? " active" : ""}`}
                      onClick={toggleLastRideSort}
                      aria-label="Sort by last ride date and time"
                    >
                      Last ride
                      <span className="admin-sort-arrow" aria-hidden>
                        {lastRideSorting ? (sort === "lastRideOldest" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((u, i) => (
                  <tr key={u.id ?? `row-${i}`} className={canOpen && u.id ? "admin-row-link" : undefined}>
                    <td>
                      {canOpen && u.id ? (
                        <Link href={`/admin/dashboard/users/${u.id}`} className="admin-user-cell">
                          <span className="admin-avatar sm">{initialsOf(u.name, "?")}</span>
                          <span className="admin-user-cell-text">
                            <strong>{displayName(u)}</strong>
                            {u.vehicle ? <em>{u.vehicle}</em> : u.username ? <em>@{u.username}</em> : null}
                          </span>
                        </Link>
                      ) : (
                        <span className="admin-user-cell">
                          <span className="admin-avatar sm">{initialsOf(u.name, "?")}</span>
                          <span className="admin-user-cell-text">
                            <strong>{displayName(u)}</strong>
                            {u.vehicle ? <em>{u.vehicle}</em> : u.username ? <em>@{u.username}</em> : null}
                          </span>
                        </span>
                      )}
                    </td>
                    <td>
                      {u.referredBy ? (
                        <span className="admin-stack">
                          {canOpen && u.referredBy.referrerId && u.referredBy.referrerName !== "Wheelers" ? (
                            <Link href={`/admin/dashboard/referrals/${u.referredBy.referrerId}`}>{u.referredBy.referrerName ?? "—"}</Link>
                          ) : (
                            <span>{u.referredBy.referrerName ?? "—"}</span>
                          )}
                          <em>{u.referredBy.code}</em>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    {role === "driver" ? (
                      <td style={{ whiteSpace: "nowrap" }}>
                        {u.driverFirstOnlineAt && u.driverLastOnlineAt ? (
                          <span className="admin-stack" title={`First online ${dateTime(u.driverFirstOnlineAt)}`}>
                            <span>{dateTime(u.driverLastOnlineAt)}</span>
                            <em>{formatNumber(u.driverOnlineHours ?? 0)} h in all</em>
                          </span>
                        ) : u.driverFirstOnlineAt === undefined ? (
                          "—"
                        ) : (
                          <em className="admin-sub">Never</em>
                        )}
                      </td>
                    ) : null}
                    <td>
                      {/* Most riders arrive through WhatsApp and never set an
                          email, so the number is the identity — lead with it. */}
                      <span className="admin-stack">
                        <span className="admin-phone">{u.phone ? <Seen>{u.phone}</Seen> : "No number"}</span>
                        {u.email ? <em><Seen>{u.email}</Seen></em> : <em>WhatsApp only</em>}
                      </span>
                    </td>
                    <td>
                      {u.isDriver ? (
                        <span className="admin-stack">
                          <span className={statusBadgeClass(u.driverStatus)}>{humanise(u.driverStatus)}</span>
                          <em>{driverVerificationWords(u.driverKycStatus)}</em>
                          {toRideOf(u) === "went" && u.driveToRide?.wentAt ? (
                            <em className="admin-to-ride" title={`First signed in on the rider side ${dateTime(u.driveToRide.wentAt)}`}>
                              Went to Ride
                            </em>
                          ) : null}
                        </span>
                      ) : (
                        <span className="admin-stack">
                          <span className={statusBadgeClass(u.riderKycStatus === "VERIFIED" ? "VERIFIED" : "")}>
                            {u.riderKycStatus === "VERIFIED" ? "Verified rider" : "Rider"}
                          </span>
                          {toRideOf(u) === "moved" && u.driveToRide?.movedAt ? (
                            <em className="admin-to-ride" title={`Signed up to drive; moved to a rider ${dateTime(u.driveToRide.movedAt)}`}>
                              Moved from Drive
                            </em>
                          ) : null}
                        </span>
                      )}
                    </td>
                    <td>
                      {u.device ? (
                        <span className="admin-stack">
                          <span>{u.device.platform === "ios" ? "iPhone" : u.device.platform === "android" ? "Android" : u.device.platform ?? "—"}</span>
                          <em>{[u.device.model, u.device.source === "app" ? "app" : "web"].filter(Boolean).join(" · ")}</em>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="num">
                      {u.isDriver ? (
                        <>
                          {formatNumber(u.driverTotalRides ?? 0)}
                          {u.driverRating ? <em className="admin-sub"> ★ {u.driverRating.toFixed(1)}</em> : null}
                        </>
                      ) : (
                        <>
                          {formatNumber(u.ridesCompleted)}
                          {u.ridesCancelled > 0 ? (
                            <em className="admin-sub"> · {formatNumber(u.ridesCancelled)} cancelled</em>
                          ) : null}
                        </>
                      )}
                    </td>
                    <td className="num">
                      {u.isDriver ? formatNaira(u.driverEarningsNgn ?? 0) : formatNaira(u.totalSpentNgn)}
                    </td>
                    <td className="num">{formatNaira(u.walletBalanceNgn)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{dateTime(u.createdAt)}</td>
                    {role === "driver" ? <td style={{ whiteSpace: "nowrap" }}>{u.driverPapersSentAt ? dateTime(u.driverPapersSentAt) : "Not sent"}</td> : null}
                    <td style={{ whiteSpace: "nowrap" }}>{u.lastRideAt ? dateTime(u.lastRideAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>

          <Pagination offset={offset} limit={PAGE_SIZE} total={total} onChange={setOffset} />
        </>
      )}
    </>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<Spinner label="Loading users…" />}>
      <UsersDirectory />
    </Suspense>
  );
}
