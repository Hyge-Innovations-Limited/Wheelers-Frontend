"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Seen } from "@/components/admin/seen-mark";
import { dateTime } from "@/lib/date-time";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { AdminUserRow, PagedResponse } from "@/lib/admin-api";
import { adminDownload, buildQuery } from "@/lib/admin-api";
import {
  displayName,
  formatNaira,
  formatNumber,
  formatWhen,
  driverVerificationWords, humanise,
  initialsOf,
  statusBadgeClass,
} from "@/lib/admin-format";
import { useAdminData, useDebounced } from "@/components/admin/use-admin-data";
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
const PAPERS = ["verified", "waiting", "sent_back", "none"] as const;
const PAPERS_LABEL: Record<(typeof PAPERS)[number], string> = {
  verified: "Verified",
  waiting: "Not verified",
  sent_back: "Sent back",
  none: "No documents",
};
type UsersPage = PagedResponse<AdminUserRow> & { papers?: Record<(typeof PAPERS)[number], number> };
type Sort = "recent" | "rides" | "spend" | "name";

const SORTS: Array<{ value: Sort; label: string }> = [
  { value: "recent", label: "Newest" },
  { value: "rides", label: "Most rides" },
  { value: "spend", label: "Highest value" },
  { value: "name", label: "Name A–Z" },
];

const PAGE_SIZE = 25;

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
  const [sort, setSort] = useState<Sort>((params.get("sort") as Sort) || "recent");
  const [search, setSearch] = useState(params.get("q") ?? "");
  // People who have used this kind of device (the app or our web pages).
  const [device, setDevice] = useState<"" | "android" | "ios" | "computer">((params.get("device") as "android" | "ios" | "computer" | null) ?? "");
  const [offset, setOffset] = useState(0);
  const query = useDebounced(search);
  const [papers, setPapers] = useState<Papers>(() => {
    const raw = params.get("papers");
    return PAPERS.find((p) => p === raw) ?? "all";
  });
  // The documents tabs are for drivers only.
  const papersOn = role === "driver" ? papers : "all";

  // Searching or refiltering should start from page one, not page seven.
  useEffect(() => {
    setOffset(0);
  }, [query, role, sort, device, papersOn]);

  // Keep the URL shareable so an operator can send a filtered view to someone.
  useEffect(() => {
    const qs = buildQuery({
      role: role === "all" ? undefined : role,
      sort: sort === "recent" ? undefined : sort,
      q: query || undefined,
      device: device || undefined,
      papers: papersOn === "all" ? undefined : papersOn,
    });
    router.replace(`/admin/dashboard/users${qs}`, { scroll: false });
  }, [role, sort, query, device, papersOn, router]);

  const path = `/admin/users${buildQuery({
    role,
    sort,
    q: query,
    device: device || undefined,
    papers: papersOn === "all" ? undefined : papersOn,
    limit: PAGE_SIZE,
    offset,
  })}`;
  const { data, error, loading, refresh } = useAdminData<UsersPage>(path);
  const counts = data?.papers;

  // An owner allowed details (or the hour ended): load the rows again, with or without IDs.
  const hadDetails = useRef(canOpen);
  useEffect(() => {
    if (hadDetails.current === canOpen) return;
    hadDetails.current = canOpen;
    refresh();
  }, [canOpen, refresh]);

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={
          data
            ? `${formatNumber(data.total)} ${role === "all" ? "people" : role === "driver" ? "drivers" : "riders"}`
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
        <select className="admin-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {role === "driver" ? (
        <div className="admin-toolbar">
          <FilterTabs<Papers>
            value={papersOn}
            onChange={setPapers}
            options={[
              { value: "all", label: "All drivers", count: counts ? PAPERS.reduce((sum, p) => sum + counts[p], 0) : undefined },
              ...PAPERS.map((p) => ({ value: p, label: PAPERS_LABEL[p], count: counts?.[p] })),
            ]}
          />
        </div>
      ) : null}

      {error ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : loading && !data ? (
        <Spinner label="Loading users…" />
      ) : !data || data.items.length === 0 ? (
        <EmptyState>
          {query ? `No users match “${query}”.` : papersOn !== "all" ? "No drivers here." : "No users yet."}
        </EmptyState>
      ) : (
        <>
          <TableWrap>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>WhatsApp / contact</th>
                  <th>Role</th>
                  <th>Device</th>
                  <th className="num">Rides</th>
                  <th className="num">{role === "driver" ? "Earned" : "Spent"}</th>
                  <th className="num">Wallet</th>
                  <th>Joined</th>
                  {role === "driver" ? <th>Papers sent</th> : null}
                  <th>Last ride</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u, i) => (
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
                        </span>
                      ) : (
                        <span className={statusBadgeClass(u.riderKycStatus === "VERIFIED" ? "VERIFIED" : "")}>
                          {u.riderKycStatus === "VERIFIED" ? "Verified rider" : "Rider"}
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
                    <td>{u.lastRideAt ? formatWhen(u.lastRideAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>

          <Pagination offset={offset} limit={PAGE_SIZE} total={data.total} onChange={setOffset} />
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
