"use client";

import { useMemo, useState } from "react";

import {
  Badge,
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
import { useAdminData, useDebounced } from "@/components/admin/use-admin-data";
import { adminJson, buildQuery } from "@/lib/admin-api";
import { formatDateTime, formatNaira, formatNumber } from "@/lib/admin-format";
import { adminMay, useAdminSession } from "@/lib/admin-session";

type CampaignStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "ENDED";
type Audience = { type: "ALL_DRIVERS" | "APPROVED_DRIVERS"; requirePhone?: boolean };

type Campaign = {
  id: string;
  slug: string;
  name: string;
  status: CampaignStatus;
  pushTitle: string;
  pushBody: string;
  smsBody: string;
  inAppTitle: string;
  inAppBody: string;
  popupEyebrow: string;
  popupHeadline: string;
  popupBody: string;
  popupSubline: string;
  popupRewardText: string;
  popupQuestText: string;
  popupCtaLabel: string;
  popupDismissLabel: string;
  questTitle: string;
  questDescription: string;
  rewardAmountNgn: number;
  requiredHours: number;
  requiredDays: number;
  startsAt: string;
  endsAt: string;
  audience: Audience;
  launchedAt: string | null;
  launchedByName: string | null;
  launchStatus: string;
  launchStartedAt: string | null;
  launchFinishedAt: string | null;
  recipientCount?: number;
  enrollmentCount?: number;
  dismissalCount?: number;
};

type Overview = {
  campaign: Campaign;
  stats: {
    totalRecipients: number;
    audienceSize: number;
    sms: { sent: number; failed: number; pending: number; skipped: number };
    push: { queued: number; failed: number; pending: number; skipped: number };
    inApp: { queued: number; failed: number; pending: number; skipped: number };
    failures: number;
    enrolled: number;
    qualified: number;
    rewardsPaid: number;
    rewardsPaidNgn: number;
    popupDismissed: number;
    onlineToday: number;
  };
  preview: {
    push: { title: string; body: string; data: Record<string, string> };
    sms: { body: string; senderPrefix: string };
    inApp: { title: string; body: string; category: string };
    popup: {
      eyebrow: string; headline: string; body: string; subline: string;
      rewardText: string; questText: string; ctaLabel: string; dismissLabel: string;
    };
  };
};

type DriverRow = {
  id: string;
  driverId: string;
  userId: string;
  name: string | null;
  phone: string | null;
  sms: { status: string; error: string | null; sentAt: string | null };
  push: { status: string; error: string | null; notificationId: string | null };
  inApp: { status: string; notificationId: string | null };
  processedAt: string | null;
  quest: {
    enrolled: boolean;
    daysQualified: number;
    requiredDays: number;
    requiredHours: number;
    onlineTodaySeconds: number;
    qualified: boolean;
    rewardStatus: string;
    rewardPaidAt: string | null;
    rewardError: string | null;
    days: Array<{ day: string; onlineSeconds: number; qualifyingSeconds: number }>;
  } | null;
};

type DriversResponse = {
  campaign: Campaign;
  total: number;
  limit: number;
  offset: number;
  rows: DriverRow[];
  filters: Record<string, number>;
};

const LIMIT = 50;

function lagosDay(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Date(d.getTime() + 3600_000).toISOString().slice(0, 10);
}

const STATUS_TONE: Record<string, string> = {
  DRAFT: "admin-badge gray",
  ACTIVE: "admin-badge green",
  PAUSED: "admin-badge orange",
  ENDED: "admin-badge gray",
};

const CHANNEL_TONE: Record<string, string> = {
  SENT: "admin-badge green",
  QUEUED: "admin-badge blue",
  PENDING: "admin-badge gray",
  SKIPPED: "admin-badge gray",
  FAILED: "admin-badge red",
};

async function sendAdmin(path: string, method: "POST" | "PATCH", body?: unknown): Promise<unknown> {
  return adminJson<unknown>(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function ChannelCell({ status, error, at }: { status: string; error?: string | null; at?: string | null }) {
  return (
    <div style={{ display: "grid", gap: 3 }}>
      <Badge className={CHANNEL_TONE[status] ?? "admin-badge gray"}>{status}</Badge>
      {error ? <span style={{ color: "var(--adm-red, #c62828)", fontSize: 11.5 }} title={error}>{error}</span> : null}
      {at && status === "SENT" ? <span className="admin-sub">{formatDateTime(at)}</span> : null}
    </div>
  );
}

function minutes(seconds: number): string {
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export default function CampaignsPage() {
  const { admin } = useAdminSession();
  const allowed = adminMay(admin, "campaigns");
  const list = useAdminData<{ campaigns: Campaign[] }>("/admin/campaigns");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmLaunch, setConfirmLaunch] = useState(false);
  const [draft, setDraft] = useState<Campaign | null>(null);

  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const q = useDebounced(search.trim());

  const activeId = selectedId ?? list.data?.campaigns[0]?.id ?? null;

  const overview = useAdminData<Overview>(
    activeId ? `/admin/campaigns/${activeId}` : null,
    [activeId],
    { refreshMs: activeId ? 5000 : 0 },
  );

  const driversPath = activeId
    ? `/admin/campaigns/${activeId}/drivers${buildQuery({ filter: filter === "all" ? undefined : filter, q, limit: LIMIT, offset })}`
    : null;
  const drivers = useAdminData<DriversResponse>(driversPath, [activeId, filter, q, offset], {
    refreshMs: activeId ? 5000 : 0,
  });

  const campaign = overview.data?.campaign ?? list.data?.campaigns.find((c) => c.id === activeId) ?? null;
  const stats = overview.data?.stats;
  const preview = overview.data?.preview;

  const filterOptions = useMemo(() => {
    const counts = drivers.data?.filters ?? {};
    const rows: Array<{ value: string; label: string }> = [
      { value: "all", label: "All drivers" },
      { value: "failed", label: "Any failure" },
      { value: "sms_failed", label: "SMS failed" },
      { value: "push_failed", label: "Push failed" },
      { value: "no_phone", label: "No phone" },
      { value: "no_device", label: "No device" },
      { value: "qualified", label: "Quest qualified" },
      { value: "paid", label: "Reward paid" },
    ];
    return rows.map((row) => ({ ...row, count: counts[row.value] ?? (row.value === "all" ? drivers.data?.total : undefined) }));
  }, [drivers.data]);

  const createCampaign = async () => {
    setBusy("create");
    setActionError(null);
    setNotice(null);
    try {
      const result = await sendAdmin("/admin/campaigns", "POST", { name: "Gen-Z Fest", slug: `gen-z-fest-${Date.now().toString(36)}` });
      const created = (result as { campaign?: Campaign }).campaign;
      if (created) setSelectedId(created.id);
      list.refresh();
      setNotice("Campaign draft created. Review the copy, dates and reward, then activate or launch.");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not create the campaign.");
    } finally {
      setBusy(null);
    }
  };

  const runAction = async (key: string, path: string, method: "POST" | "PATCH", body?: unknown, success?: string) => {
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      await sendAdmin(path, method, body);
      setNotice(success ?? "Saved.");
      setConfirmLaunch(false);
      setDraft(null);
      list.refresh();
      overview.refresh();
      drivers.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "That did not work.");
      overview.refresh();
      list.refresh();
    } finally {
      setBusy(null);
    }
  };

  if (!allowed) {
    return (
      <>
        <PageHeader title="Campaigns" subtitle="Driver activation campaigns and online quests" />
        <EmptyState>You do not have access to Campaigns. Ask an owner to switch it on for you on the Team page.</EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle="Driver activation campaigns: SMS + push, in-app popup, and online quest rewards."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <RefreshButton busy={list.loading || overview.loading || drivers.loading} onClick={() => { list.refresh(); overview.refresh(); drivers.refresh(); }} />
            {list.data && list.data.campaigns.length === 0 ? (
              <button type="button" className="admin-btn-primary" disabled={busy === "create"} onClick={() => void createCampaign()}>
                {busy === "create" ? "Creating…" : "Create Gen-Z Fest campaign"}
              </button>
            ) : null}
          </div>
        }
      />

      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refresh} /> : null}
      {!list.data && !list.error ? <Spinner label="Loading campaigns…" /> : null}

      {list.data && list.data.campaigns.length > 0 ? (
        <div className="admin-card" style={{ padding: 12, marginBottom: 16, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="admin-sub" style={{ marginRight: 4 }}>Campaigns:</span>
          {list.data.campaigns.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setSelectedId(item.id); setFilter("all"); setSearch(""); setOffset(0); setConfirmLaunch(false); setDraft(null); }}
              className={item.id === activeId ? "admin-btn-primary" : "admin-btn-ghost"}
              style={{ padding: "7px 12px" }}
            >
              {item.name} · {item.status}
            </button>
          ))}
        </div>
      ) : null}

      {notice ? <div className="admin-card" style={{ padding: 12, marginBottom: 14, borderLeft: "3px solid var(--adm-green, #00a86b)" }}>{notice}</div> : null}
      {actionError ? <div className="admin-card" style={{ padding: 12, marginBottom: 14, borderLeft: "3px solid var(--adm-red, #c62828)", color: "var(--adm-red, #c62828)" }}>{actionError}</div> : null}

      {overview.error && !overview.data ? <ErrorState error={overview.error} onRetry={overview.refresh} /> : null}
      {!campaign ? null : (
        <>
          <Card
            title={
              <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                {campaign.name}
                <Badge className={STATUS_TONE[campaign.status] ?? "admin-badge gray"}>{campaign.status}</Badge>
                {campaign.launchedAt ? <Badge className={campaign.launchStatus === "PARTIAL" ? "admin-badge orange" : "admin-badge green"}>{campaign.launchStatus}</Badge> : null}
              </span>
            }
            right={
              <span>
                {lagosDay(campaign.startsAt)} → {lagosDay(campaign.endsAt)} · {campaign.requiredHours}h/day for {campaign.requiredDays} days · {formatNaira(campaign.rewardAmountNgn)}
              </span>
            }
          >
            <div className="admin-card-body" style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {campaign.status !== "ACTIVE" ? (
                  <button type="button" className="admin-btn-primary" disabled={busy !== null} onClick={() => void runAction("activate", `/admin/campaigns/${campaign.id}/activate`, "POST", undefined, "Campaign activated. The popup and quest are now live.")}>
                    {busy === "activate" ? "Activating…" : "Activate campaign"}
                  </button>
                ) : (
                  <button type="button" className="admin-btn-ghost" disabled={busy !== null} onClick={() => void runAction("deactivate", `/admin/campaigns/${campaign.id}/deactivate`, "POST", undefined, "Campaign paused. Popup and quest are hidden from drivers.")}>
                    {busy === "deactivate" ? "Deactivating…" : "Deactivate campaign"}
                  </button>
                )}
                {!campaign.launchedAt ? (
                  <button type="button" className="admin-btn-primary" disabled={busy !== null} onClick={() => setConfirmLaunch(true)}>
                    Launch SMS + Push
                  </button>
                ) : null}
                {!campaign.launchedAt && !draft ? (
                  <button type="button" className="admin-btn-ghost" onClick={() => setDraft({ ...campaign })}>
                    Edit configuration
                  </button>
                ) : null}
                <span className="admin-sub">
                  Audience: {campaign.audience?.type === "ALL_DRIVERS" ? "All drivers" : "Approved drivers"}
                  {campaign.audience?.requirePhone ? " with phone" : ""}
                  {stats ? ` · ${formatNumber(stats.audienceSize)} ${campaign.launchedAt ? "recipients" : "eligible"}` : ""}
                </span>
              </div>

              {confirmLaunch ? (
                <div className="admin-card" style={{ padding: 16, border: "1px solid var(--adm-orange, #f0913f)", display: "grid", gap: 10 }}>
                  <strong>Launch this campaign now?</strong>
                  <span>
                    This sends ONE SMS, push and in-app notification to {stats ? formatNumber(stats.audienceSize) : "the selected audience"}.
                    It can only be launched once and cannot be undone. Nothing is sent until you confirm.
                  </span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="admin-btn-primary"
                      disabled={busy === "launch"}
                      onClick={() => void runAction("launch", `/admin/campaigns/${campaign.id}/launch`, "POST", { confirm: true }, "Campaign launch queued. Delivery progress appears below.")}
                    >
                      {busy === "launch" ? "Launching…" : "Yes, launch once"}
                    </button>
                    <button type="button" className="admin-btn-ghost" disabled={busy === "launch"} onClick={() => setConfirmLaunch(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {campaign.launchedAt ? (
                <div className="admin-sub">
                  Launched {formatDateTime(campaign.launchedAt)} by {campaign.launchedByName ?? "admin"}
                  {campaign.launchStartedAt ? ` · started ${formatDateTime(campaign.launchStartedAt)}` : ""}
                  {campaign.launchFinishedAt ? ` · finished ${formatDateTime(campaign.launchFinishedAt)}` : " · sending…"}
                </div>
              ) : null}

              {draft ? (
                <div className="admin-card" style={{ padding: 16, display: "grid", gap: 12 }}>
                  <strong>Edit campaign configuration (before launch)</strong>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Push title
                      <input className="admin-input" value={draft.pushTitle} maxLength={100} onChange={(e) => setDraft({ ...draft, pushTitle: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>SMS body (160 max)
                      <input className="admin-input" value={draft.smsBody} maxLength={160} onChange={(e) => setDraft({ ...draft, smsBody: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Start date (Lagos)
                      <input type="date" className="admin-input" value={lagosDay(draft.startsAt)} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value ? new Date(`${e.target.value}T00:00:00+01:00`).toISOString() : draft.startsAt })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>End date (Lagos)
                      <input type="date" className="admin-input" value={lagosDay(draft.endsAt)} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value ? new Date(`${e.target.value}T23:59:59+01:00`).toISOString() : draft.endsAt })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Quest title
                      <input className="admin-input" value={draft.questTitle} onChange={(e) => setDraft({ ...draft, questTitle: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Quest description
                      <input className="admin-input" value={draft.questDescription} onChange={(e) => setDraft({ ...draft, questDescription: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Reward (₦)
                      <input type="number" min={1} className="admin-input" value={draft.rewardAmountNgn} onChange={(e) => setDraft({ ...draft, rewardAmountNgn: Number(e.target.value) })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Required hours per day
                      <input type="number" min={1} max={24} className="admin-input" value={draft.requiredHours} onChange={(e) => setDraft({ ...draft, requiredHours: Number(e.target.value) })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Required days
                      <input type="number" min={1} max={60} className="admin-input" value={draft.requiredDays} onChange={(e) => setDraft({ ...draft, requiredDays: Number(e.target.value) })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Audience
                      <select className="admin-input" value={draft.audience?.type ?? "APPROVED_DRIVERS"} onChange={(e) => setDraft({ ...draft, audience: { ...draft.audience, type: e.target.value as Audience["type"] } })}>
                        <option value="APPROVED_DRIVERS">Approved drivers</option>
                        <option value="ALL_DRIVERS">All drivers</option>
                      </select>
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Push body
                      <textarea className="admin-input" rows={2} maxLength={300} value={draft.pushBody} onChange={(e) => setDraft({ ...draft, pushBody: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Popup headline
                      <input className="admin-input" value={draft.popupHeadline} onChange={(e) => setDraft({ ...draft, popupHeadline: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Popup body
                      <input className="admin-input" value={draft.popupBody} onChange={(e) => setDraft({ ...draft, popupBody: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Popup reward line
                      <input className="admin-input" value={draft.popupRewardText} onChange={(e) => setDraft({ ...draft, popupRewardText: e.target.value })} />
                    </label>
                    <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>Popup quest line
                      <input className="admin-input" value={draft.popupQuestText} onChange={(e) => setDraft({ ...draft, popupQuestText: e.target.value })} />
                    </label>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="admin-btn-primary"
                      disabled={busy === "save"}
                      onClick={() => void runAction(
                        "save",
                        `/admin/campaigns/${campaign.id}`,
                        "PATCH",
                        {
                          name: draft.name,
                          pushTitle: draft.pushTitle,
                          pushBody: draft.pushBody,
                          smsBody: draft.smsBody,
                          inAppTitle: draft.inAppTitle,
                          inAppBody: draft.inAppBody,
                          popupEyebrow: draft.popupEyebrow,
                          popupHeadline: draft.popupHeadline,
                          popupBody: draft.popupBody,
                          popupSubline: draft.popupSubline,
                          popupRewardText: draft.popupRewardText,
                          popupQuestText: draft.popupQuestText,
                          popupCtaLabel: draft.popupCtaLabel,
                          popupDismissLabel: draft.popupDismissLabel,
                          questTitle: draft.questTitle,
                          questDescription: draft.questDescription,
                          rewardAmountNgn: draft.rewardAmountNgn,
                          requiredHours: draft.requiredHours,
                          requiredDays: draft.requiredDays,
                          startsAt: lagosDay(draft.startsAt),
                          endsAt: lagosDay(draft.endsAt),
                          audience: draft.audience,
                        },
                        "Campaign configuration saved.",
                      )}
                    >
                      {busy === "save" ? "Saving…" : "Save configuration"}
                    </button>
                    <button type="button" className="admin-btn-ghost" disabled={busy === "save"} onClick={() => setDraft(null)}>Cancel</button>
                  </div>
                </div>
              ) : null}
            </div>
          </Card>

          <div style={{ height: 16 }} />

          {stats ? (
            <>
              <SectionLabel>Overview</SectionLabel>
              <StatGrid>
                <StatCard label="Audience" value={formatNumber(stats.totalRecipients || stats.audienceSize)} hint={campaign.launchedAt ? `${formatNumber(stats.totalRecipients)} recipients` : `${formatNumber(stats.audienceSize)} eligible drivers`} />
                <StatCard label="SMS sent" value={formatNumber(stats.sms.sent)} tone="green" hint={`${formatNumber(stats.sms.failed)} failed · ${formatNumber(stats.sms.pending)} waiting`} />
                <StatCard label="Push queued" value={formatNumber(stats.push.queued)} tone="blue" hint={`${formatNumber(stats.push.failed)} failed · ${formatNumber(stats.push.pending)} waiting`} />
                <StatCard label="In-app queued" value={formatNumber(stats.inApp.queued)} hint={`${formatNumber(stats.inApp.failed)} failed · ${formatNumber(stats.inApp.pending)} waiting`} />
              </StatGrid>
              <StatGrid>
                <StatCard label="Delivery failures" value={formatNumber(stats.failures)} tone={stats.failures > 0 ? "red" : undefined} hint="SMS, push or in-app — see failures below" />
                <StatCard label="Quest enrolled" value={formatNumber(stats.enrolled)} hint={`${formatNumber(stats.onlineToday)} online today`} />
                <StatCard label="Qualified" value={formatNumber(stats.qualified)} tone="green" hint={`${formatNumber(stats.rewardsPaid)} rewards paid · ${formatNaira(stats.rewardsPaidNgn)}`} />
                <StatCard label="Popup dismissed" value={formatNumber(stats.popupDismissed)} hint="Drivers who chose Maybe Later" />
              </StatGrid>
            </>
          ) : null}

          {preview ? (
            <>
              <SectionLabel>Notification and popup preview</SectionLabel>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
                <Card title="Push notification" padded>
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ borderRadius: 12, padding: 12, background: "#1b1b1f", color: "#fff", display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: 13 }}>{preview.push.title}</strong>
                      <span style={{ fontSize: 12.5, lineHeight: 1.4, opacity: 0.9 }}>{preview.push.body}</span>
                    </div>
                    <span className="admin-sub">Data: {JSON.stringify(preview.push.data)}</span>
                  </div>
                </Card>
                <Card title="SMS" padded>
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ borderRadius: 12, padding: 12, background: "#f4f0ec", fontSize: 12.5, lineHeight: 1.45 }}>
                      <strong>{preview.sms.senderPrefix}</strong>{preview.sms.body}
                    </div>
                    <span className="admin-sub">
                      {preview.sms.senderPrefix.length + preview.sms.body.length} / 160 characters
                    </span>
                  </div>
                </Card>
                <Card title="In-app notification" padded>
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ borderRadius: 12, padding: 12, border: "1px solid #e6e1dc", display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: 13 }}>{preview.inApp.title}</strong>
                      <span style={{ fontSize: 12.5, lineHeight: 1.4 }}>{preview.inApp.body}</span>
                      <span className="admin-sub">category: {preview.inApp.category}</span>
                    </div>
                  </div>
                </Card>
                <Card title="Driver app popup" padded>
                  <div style={{ borderRadius: 16, padding: 16, background: "linear-gradient(135deg,#17130f,#3b1d0b)", color: "#fff", display: "grid", gap: 6 }}>
                    <span style={{ fontSize: 11, letterSpacing: 0.8, color: "#ffb347", fontWeight: 700 }}>{preview.popup.eyebrow}</span>
                    <strong style={{ fontSize: 19 }}>{preview.popup.headline}</strong>
                    <span style={{ fontSize: 11.5, lineHeight: 1.35 }}>{preview.popup.body}</span>
                    <span style={{ fontSize: 11.5, lineHeight: 1.35 }}>{preview.popup.subline}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: "#ffb347", marginTop: 4 }}>{preview.popup.rewardText}</span>
                    <span style={{ fontSize: 11, opacity: 0.85 }}>{preview.popup.questText}</span>
                    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                      <span style={{ flex: 1, textAlign: "center", background: "#f0913f", color: "#17130f", fontWeight: 700, fontSize: 10.5, padding: "7px 0", borderRadius: 8 }}>{preview.popup.ctaLabel}</span>
                      <span style={{ padding: "7px 8px", fontSize: 10.5, opacity: 0.8 }}>{preview.popup.dismissLabel}</span>
                    </div>
                  </div>
                </Card>
              </div>
              <div style={{ height: 16 }} />
            </>
          ) : null}
        </>
      )}

      {campaign ? (
        <>
          <SectionLabel right={drivers.data ? `${formatNumber(drivers.data.total)} drivers` : undefined}>Driver tracking</SectionLabel>
          <div className="admin-toolbar" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <SearchInput value={search} onChange={(value) => { setSearch(value); setOffset(0); }} placeholder="Search driver name, phone or id…" />
          </div>
          <FilterTabs
            options={filterOptions as Array<{ value: string; label: string; count?: number }>}
            value={filter}
            onChange={(value) => { setFilter(value); setOffset(0); }}
          />
          {drivers.error && !drivers.data ? <ErrorState error={drivers.error} onRetry={drivers.refresh} /> : null}
          {!drivers.data && !drivers.error ? <Spinner label="Loading driver tracking…" /> : null}
          {drivers.data ? (
            <Card>
              {drivers.data.rows.length === 0 ? (
                <EmptyState>
                  {campaign.launchedAt ? "No drivers match this filter." : "No recipients yet. Launch the campaign to send SMS, push and in-app notifications, then track every driver here."}
                </EmptyState>
              ) : (
                <TableWrap>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Driver</th>
                        <th>Phone</th>
                        <th>SMS</th>
                        <th>Push</th>
                        <th>In-app</th>
                        <th>Quest progress</th>
                        <th>Reward</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drivers.data.rows.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.name ?? "Unnamed driver"}</strong>
                            <div className="admin-sub mono">{row.driverId.slice(0, 8)}</div>
                          </td>
                          <td>{row.phone ? row.phone : <span style={{ color: "var(--adm-red, #c62828)" }}>No phone</span>}</td>
                          <td><ChannelCell status={row.sms.status} error={row.sms.error} at={row.sms.sentAt} /></td>
                          <td><ChannelCell status={row.push.status} error={row.push.error} /></td>
                          <td><ChannelCell status={row.inApp.status} /></td>
                          <td>
                            {row.quest ? (
                              <div style={{ display: "grid", gap: 2 }}>
                                <span>{row.quest.daysQualified}/{row.quest.requiredDays} days at {row.quest.requiredHours}h</span>
                                <span className="admin-sub">Today {minutes(row.quest.onlineTodaySeconds)} online</span>
                              </div>
                            ) : (
                              <span className="admin-sub">Not enrolled yet</span>
                            )}
                          </td>
                          <td>
                            {row.quest ? (
                              <div style={{ display: "grid", gap: 3 }}>
                                <Badge className={row.quest.rewardStatus === "PAID" ? "admin-badge green" : row.quest.rewardStatus === "FAILED" ? "admin-badge red" : row.quest.qualified ? "admin-badge blue" : "admin-badge gray"}>
                                  {row.quest.rewardStatus === "PAID" ? "Paid" : row.quest.qualified ? row.quest.rewardStatus : "Not qualified"}
                                </Badge>
                                {row.quest.rewardPaidAt ? <span className="admin-sub">{formatDateTime(row.quest.rewardPaidAt)}</span> : null}
                                {row.quest.rewardError ? <span style={{ color: "var(--adm-red, #c62828)", fontSize: 11.5 }} title={row.quest.rewardError}>{row.quest.rewardError}</span> : null}
                              </div>
                            ) : <span className="admin-sub">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )}
              <Pagination offset={drivers.data.offset} limit={drivers.data.limit} total={drivers.data.total} onChange={setOffset} />
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}
