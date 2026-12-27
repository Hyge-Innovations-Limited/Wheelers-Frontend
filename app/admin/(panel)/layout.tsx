"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { adminJson, clearSession, endSession, fetchAlertCounts, sessionExpiresAt } from "@/lib/admin-api";
import { ACCOUNT_PAGE, AdminSessionProvider, SUPPORT_HOME, SUPPORT_PAGES, adminMay, switchForPage, type AdminSessionUser, type AdminSwitch } from "@/lib/admin-session";
import { ScreenGuard } from "@/components/admin/screen-guard";
import { SeenLayer } from "@/components/admin/seen-mark";
import { AskAccess } from "@/components/admin/ask-access";
import { ADMIN_APP_PUSH_EVENT, adminApp, adminPushKey, askAppForPush, registerAppPush, unregisterAppPush } from "@/lib/admin-app";
import "../../../styles/admin.css";

type AdminUser = Partial<AdminSessionUser> & { username: string; name: string };

function Icon({ name }: { name: string }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case "drivers":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          <path d="M21 21v-2a4 4 0 0 0-3-3.87" />
        </svg>
      );
    case "riders":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
        </svg>
      );
    case "group":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.2" />
          <circle cx="16.5" cy="9.5" r="2.6" />
          <path d="M3.5 20v-1.6A3.9 3.9 0 0 1 7.4 14.5h3.2a3.9 3.9 0 0 1 3.9 3.9V20" />
          <path d="M20.5 20v-1.4a3.2 3.2 0 0 0-2.6-3.1" />
        </svg>
      );
    case "team":
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" />
          <path d="M9.5 12.5l1.8 1.8 3.6-3.8" />
        </svg>
      );
    case "health":
      return (
        <svg {...props}>
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
          <path d="M3.5 12h4l2-3 3 6 2-3h6" />
        </svg>
      );
    case "stellar":
      return (
        <svg {...props}>
          <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z" />
        </svg>
      );
    case "rides":
      return (
        <svg {...props}>
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      );
    case "fees":
      return (
        <svg {...props}>
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      );
    case "activity":
      return (
        <svg {...props}>
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      );
    case "alerts":
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "map":
      return (
        <svg {...props}>
          <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
          <circle cx="12" cy="10" r="2.4" />
        </svg>
      );
    case "referrals":
      return (
        <svg {...props}>
          <rect x="3" y="8" width="18" height="13" rx="1.5" />
          <path d="M12 8v13M3 12.5h18" />
          <path d="M12 8c-1.5-3.5-5.5-4-5.5-1.5S10 8 12 8zM12 8c1.5-3.5 5.5-4 5.5-1.5S14 8 12 8z" />
        </svg>
      );
    case "mail":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </svg>
      );
    case "logout":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    default:
      return null;
  }
}

// "Riders" is gone: it was only ever a top-10 leaderboard, and lives in the user
// directory now. "Activity" is back as a different page: what people tried in
// the app and what stopped them, for everyone, with no id to paste.
// `needs`: a switch an owner sets per admin on Team (lib/admin-session); owners always have it.
const NAV_ITEMS: Array<{ href: string; label: string; icon: string; ownerOnly?: boolean; blogOnly?: boolean; badge?: string; needs?: AdminSwitch }> = [
  { href: "/admin/dashboard", label: "Overview", icon: "dashboard" },
  { href: "/admin/dashboard/live-map", label: "Live map", icon: "map" },
  { href: "/admin/dashboard/users", label: "Users", icon: "riders", needs: "users" },
  { href: "/admin/dashboard/referrals", label: "Referrals", icon: "referrals" },
  { href: "/admin/dashboard/rides", label: "Rides", icon: "rides" },
  { href: "/admin/dashboard/recordings", label: "Trip recordings", icon: "rides", needs: "trip-recordings" },
  { href: "/admin/dashboard/chats", label: "Chats", icon: "activity", ownerOnly: true },
  { href: "/admin/dashboard/fees", label: "Fees", icon: "fees" },
  { href: "/admin/dashboard/data", label: "Data", icon: "rides" },
  { href: "/admin/dashboard/studio", label: "Studio", icon: "dashboard", needs: "studio" },
  { href: "/admin/dashboard/stellar", label: "Stellar", icon: "stellar", needs: "stellar" },
  { href: "/admin/dashboard/group-rides", label: "Group rides", icon: "group" },
  { href: "/admin/dashboard/drivers", label: "Drivers", icon: "drivers" },
  { href: "/admin/dashboard/crypto-kyc", label: "Crypto checks", icon: "team", needs: "crypto-kyc" },
  { href: "/admin/dashboard/feed", label: "Feed", icon: "activity", needs: "feed" },
  { href: "/admin/dashboard/blog", label: "Blog", icon: "activity", blogOnly: true },
  { href: "/admin/dashboard/alerts", label: "Alerts", icon: "alerts", badge: "alerts", needs: "alerts" },
  { href: "/admin/dashboard/support", label: "Support", icon: "activity", badge: "support" },
  { href: "/admin/dashboard/mail", label: "Mail", icon: "mail", needs: "mail" },
  { href: "/admin/dashboard/campaigns", label: "Campaigns", icon: "alerts", needs: "campaigns" },
  { href: "/admin/dashboard/activity", label: "Activity", icon: "activity", needs: "activity" },
  { href: "/admin/dashboard/usage", label: "Usage", icon: "activity", needs: "usage-health" },
  { href: "/admin/dashboard/health", label: "Health", icon: "health", needs: "usage-health" },
  { href: "/admin/dashboard/team", label: "Team", icon: "team", badge: "flags", ownerOnly: true },
  { href: ACCOUNT_PAGE, label: "Account", icon: "team" },
];

// Feed, Stellar, Usage and Health, Activity, Alerts, the Studio and Mail are not shown at all to an
// admin without them; Trip recordings and Users stay in the menu and ask for access on the page
// (Timi, 10 Dec 2026).
const HIDDEN_WHEN_OFF: AdminSwitch[] = ["feed", "stellar", "usage-health", "activity", "alerts", "studio", "crypto-kyc", "mail", "campaigns"];

// The support desk's own sidebar: the inbox, what people tried in the app, and the look-ups.
const SUPPORT_NAV: typeof NAV_ITEMS = [
  { href: "/admin/dashboard/support", label: "Inbox", icon: "activity", badge: "support" },
  { href: "/admin/dashboard/mail", label: "Mail", icon: "mail", needs: "mail" },
  { href: "/admin/dashboard/activity", label: "Activity", icon: "alerts" },
  { href: "/admin/desk", label: "People & trips", icon: "riders" },
  { href: "/admin/dashboard/users", label: "Users", icon: "riders", needs: "users" },
  { href: "/admin/dashboard/recordings", label: "Trip recordings", icon: "rides", needs: "trip-recordings" },
  { href: "/admin/dashboard/chats", label: "Chats", icon: "activity" },
  { href: ACCOUNT_PAGE, label: "Account", icon: "team" },
];

export default function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // On a phone the sidebar is a drawer behind the menu button in the top bar.
  const [navOpen, setNavOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [ready, setReady] = useState(false);
  const isSupport = admin?.role === "SUPPORT";
  /**
   * Emergency alerts waiting on a human.
   *
   * Polled from the layout rather than the alerts page, because the whole point
   * is that an operator sitting on the Overview screen finds out someone
   * pressed the button — without having to think to go and look.
   */
  const [liveAlerts, setLiveAlerts] = useState(0);
  const [supportWaiting, setSupportWaiting] = useState(0);
  // Owners: flagged team events (screenshots, blocked downloads) in the last day.
  const [teamFlags, setTeamFlags] = useState(0);
  const mayAlerts = adminMay(admin ? { role: admin.role ?? "STAFF", access: admin.access } : null, "alerts");

  useEffect(() => {
    const token = localStorage.getItem("wheelers_admin_token");
    const userStr = localStorage.getItem("wheelers_admin_user");

    if (!token || !userStr) {
      router.replace("/admin/login");
      return;
    }

    try {
      setAdmin(JSON.parse(userStr));
    } catch {
      router.replace("/admin/login");
      return;
    }

    setReady(true);
  }, [router]);

  // Two hours from login, out: on the dot while the tab is open, and the
  // moment a tab that slept through it comes back.
  useEffect(() => {
    if (!ready) return;
    const expiresAt = sessionExpiresAt();
    if (expiresAt === null) return;
    const check = () => {
      if (Date.now() >= expiresAt) endSession();
    };
    check();
    const timer = setTimeout(check, Math.max(0, expiresAt - Date.now()) + 500);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    const poll = async () => {
      try {
        // Emergency alerts are not part of the support desk, nor for an admin without Alerts.
        if (!isSupport && mayAlerts) {
          const counts = await fetchAlertCounts();
          if (!cancelled) setLiveAlerts(counts.live);
        }
      } catch {
        // A failed poll leaves the last known count alone.
      }
      try {
        // Chats waiting for an answer from support.
        const support = await adminJson<{ counts: { waiting: number } }>("/admin/support/conversations?countsOnly=1");
        if (!cancelled) setSupportWaiting(support.counts.waiting);
      } catch {
        // A failed poll leaves the last known count alone. Zeroing the badge on
        // a network blip would be worse than showing a slightly stale number.
      }
    };

    void poll();
    const timer = setInterval(() => void poll(), 20_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ready, isSupport, mayAlerts]);

  // Who is signed in, from the server: the role decides what is shown.
  const loadMe = useCallback(() => {
    adminJson<AdminSessionUser>("/admin/me")
      .then((me) => {
        const saved = JSON.stringify(me);
        if (localStorage.getItem("wheelers_admin_user") === saved) return;
        setAdmin(me);
        localStorage.setItem("wheelers_admin_user", saved);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!ready) return;
    loadMe();
  }, [ready, loadMe]);

  // Non-owners: look again every 20 seconds, so an owner's yes (or the hour ending) shows without a refresh.
  const role = admin?.role;
  useEffect(() => {
    if (!ready || !role || role === "OWNER") return;
    const timer = setInterval(loadMe, 20_000);
    return () => clearInterval(timer);
  }, [ready, role, loadMe]);

  const isOwner = admin?.role === "OWNER";
  const may = (area: AdminSwitch) => adminMay(admin ? { role: admin.role ?? "STAFF", access: admin.access } : null, area);

  // Support has only its desk (and its area pages): any other page goes back to the inbox.
  // A page in an area switched off for this admin shows the ask instead (below), or for
  // Feed and Stellar goes home. The server refuses them anyway.
  const pageArea = !isOwner && admin ? switchForPage(pathname) : null;
  const offArea = pageArea && !may(pageArea) ? pageArea : null;
  const hidden = offArea !== null && HIDDEN_WHEN_OFF.includes(offArea);
  const locked = hidden ? null : offArea;
  // The authenticator app to set up, or a reset password to change: Account only until done.
  const mustFixAccount = admin?.mustSetUpAuthenticator === true || admin?.mustChangePassword === true;
  useEffect(() => {
    if (ready && mustFixAccount && pathname !== ACCOUNT_PAGE) router.replace(ACCOUNT_PAGE);
  }, [ready, mustFixAccount, pathname, router]);

  useEffect(() => {
    if (!ready || !admin || isOwner) return;
    if (hidden) { router.replace(isSupport ? SUPPORT_HOME : "/admin/dashboard"); return; }
    if (switchForPage(pathname)) return;
    if (isSupport && !SUPPORT_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`))) router.replace(SUPPORT_HOME);
  }, [ready, admin, isOwner, isSupport, hidden, pathname, router]);

  useEffect(() => {
    if (!ready || !isOwner) return;
    let cancelled = false;
    // Flagged events, and support waiting for a yes to see a balance.
    const poll = () => adminJson<{ last24h: number; balanceRequests?: number; accessRequests?: number }>("/admin/team/flags")
      .then((r) => { if (!cancelled) setTeamFlags(r.last24h + (r.balanceRequests ?? 0) + (r.accessRequests ?? 0)); })
      .catch(() => undefined);
    void poll();
    const timer = setInterval(() => void poll(), 60_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [ready, isOwner]);

  // Inside the Wheelers Admin app: ask for notifications once, and register the phone's token. Now,
  // and on every wheelers-app-push (the app's marker can land after this runs, and a token can come
  // later). The account must be set up first (the server refuses).
  const adminKey = adminPushKey(admin);
  useEffect(() => {
    if (!ready || !adminKey || mustFixAccount) return;
    const onApp = () => {
      if (!adminApp()) return;
      askAppForPush();
      void registerAppPush(adminKey);
    };
    onApp();
    window.addEventListener(ADMIN_APP_PUSH_EVENT, onApp);
    return () => window.removeEventListener(ADMIN_APP_PUSH_EVENT, onApp);
  }, [ready, adminKey, mustFixAccount]);

  const [signingOut, setSigningOut] = useState(false);
  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    // The phone stops getting this admin's notifications first, while the session still works.
    await unregisterAppPush();
    clearSession();
    router.replace("/admin/login");
  }

  if (!ready) {
    return (
      <div className="admin-login-page">
        <div className="admin-spinner-wrap">
          <div className="admin-spinner"></div>
        </div>
      </div>
    );
  }

  const isActive = (href: string) =>
    pathname === href || (href !== "/admin/dashboard" && pathname.startsWith(href))
    || (href === "/admin/dashboard/drivers" && (pathname.startsWith("/admin/dashboard/driver-papers") || pathname.startsWith("/admin/dashboard/vehicle-changes")));

  return (
    <div className={`admin-layout${navOpen ? " nav-open" : ""}`}>
      {/* Phones only (see admin.css): the brand, the alert count and a menu button. */}
      <header className="admin-topbar">
        <button
          type="button"
          className="admin-menu-btn"
          aria-label={navOpen ? "Close menu" : "Open menu"}
          aria-expanded={navOpen}
          onClick={() => setNavOpen((open) => !open)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            {navOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
        <span className="admin-topbar-brand">
          <img src="/wheelers-mark.svg" alt="" width={28} height={28} />
          Wheelers
        </span>
        {liveAlerts > 0 && !isSupport ? (
          <Link href="/admin/dashboard/alerts" className="admin-topbar-alerts" onClick={() => setNavOpen(false)}>
            {liveAlerts > 99 ? "99+" : liveAlerts} alerts
          </Link>
        ) : null}
      </header>
      <div className="admin-nav-overlay" onClick={() => setNavOpen(false)} aria-hidden />

      <aside className="admin-sidebar">
        <div className="admin-sidebar-logo">
          <img src="/wheelers-mark.svg" alt="" width={34} height={34} />
          <h1>Wheelers</h1>
        </div>

        <nav className="admin-sidebar-nav">
          {(isSupport ? SUPPORT_NAV : NAV_ITEMS.filter((item) => (!item.ownerOnly || isOwner) && (!item.blogOnly || admin?.canBlog))).filter((item) => !item.needs || may(item.needs) || !HIDDEN_WHEN_OFF.includes(item.needs)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-nav-link ${isActive(item.href) ? "active" : ""}`}
              onClick={() => setNavOpen(false)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.badge === "alerts" && liveAlerts > 0 ? (
                <span className="admin-nav-badge">
                  {liveAlerts > 99 ? "99+" : liveAlerts}
                </span>
              ) : null}
              {item.badge === "support" && supportWaiting > 0 ? (
                <span className="admin-nav-badge">{supportWaiting > 9 ? "9+" : supportWaiting}</span>
              ) : null}
              {item.badge === "flags" && teamFlags > 0 ? (
                <span className="admin-nav-badge">
                  {teamFlags > 99 ? "99+" : teamFlags}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user">
            <div className="admin-avatar">
              {admin?.name?.charAt(0).toUpperCase()}
            </div>
            <div className="admin-user-info">
              <span className="admin-user-name">{admin?.name}</span>
              {/* Everyone reads "Admin": roles are not shown to the people who have them. */}
              <span className="admin-user-role">Admin</span>
            </div>
          </div>
          <button onClick={() => void handleLogout()} className="admin-logout-btn" disabled={signingOut}>
            <Icon name="logout" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <AdminSessionProvider
        value={{
          admin: admin ? { id: admin.id ?? null, username: admin.username, name: admin.name, role: admin.role ?? "STAFF", markCode: admin.markCode ?? null, watermark: admin.watermark === true, canBlog: admin.canBlog === true, access: admin.access, grants: admin.grants, pending: admin.pending, authenticator: admin.authenticator, mustSetUpAuthenticator: admin.mustSetUpAuthenticator, mustChangePassword: admin.mustChangePassword } : null,
          isOwner,
          isSupport,
          refresh: loadMe,
        }}
      >
        <main className="admin-main">{hidden ? null : locked ? <AskAccess area={locked} /> : children}</main>
      </AdminSessionProvider>
      <ScreenGuard markCode={admin?.markCode ?? null} />
      <SeenLayer name={admin?.watermark === true ? admin.name?.trim() || admin.username || null : null} />
    </div>
  );
}
