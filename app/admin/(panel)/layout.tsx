"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { adminJson, clearSession, endSession, fetchAlertCounts, sessionExpiresAt } from "@/lib/admin-api";
import { ACCOUNT_PAGE, AdminSessionProvider, SUPPORT_HOME, SUPPORT_PAGES, adminMay, switchForPage, type AdminSessionUser, type AdminSwitch } from "@/lib/admin-session";
import { ScreenGuard } from "@/components/admin/screen-guard";
import { SeenLayer } from "@/components/admin/seen-mark";
import { AskAccess } from "@/components/admin/ask-access";
import { arrangeNav, loadNavLayout, moveNav, saveNavLayout, type NavDrop, type NavLayout } from "@/lib/admin-nav";
import { ADMIN_APP_PUSH_EVENT, adminApp, adminPushKey, askAppForPush, registerAppPush, unregisterAppPush } from "@/lib/admin-app";
import "../../../styles/admin.css";

type AdminUser = Partial<AdminSessionUser> & { username: string; name: string };

// One line icon per menu item, all in the same 24px outline style.
const ICONS: Record<string, React.ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </>
  ),
  map: (
    <>
      <path d="M14.1 5.55a2 2 0 0 0 1.8 0l3.65-1.83A1 1 0 0 1 21 4.62v12.76a1 1 0 0 1-.55.9l-4.55 2.27a2 2 0 0 1-1.8 0l-4.2-2.1a2 2 0 0 0-1.8 0l-3.65 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9L8.1 3.45a2 2 0 0 1 1.8 0z" />
      <path d="M15 5.76v15" />
      <path d="M9 3.24v15" />
    </>
  ),
  users: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M8 2v2M16 2v2" />
      <circle cx="12" cy="11" r="3" />
      <path d="M7 22v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" />
    </>
  ),
  referrals: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13" />
      <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>
  ),
  rides: (
    <>
      <path d="M19 17h2a1 1 0 0 0 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4a1 1 0 0 0 1 1h2" />
      <circle cx="7" cy="17" r="2" />
      <path d="M9 17h6" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  recordings: (
    <>
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="M16 13l5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.75-.43L16 10.5" />
    </>
  ),
  chats: (
    <>
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />
      <path d="M8 12h.01M12 12h.01M16 12h.01" />
    </>
  ),
  fees: (
    <>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  data: (
    <>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5" />
      <path d="M3 12a9 3 0 0 0 18 0" />
    </>
  ),
  studio: (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <path d="M18 17V9M13 17V5M8 17v-3" />
    </>
  ),
  stellar: (
    <>
      <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z" />
      <path d="M19 3v4M17 5h4" />
    </>
  ),
  group: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  drivers: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 14v7M10 12H3.5M14 12h6.5" />
    </>
  ),
  verify: (
    <>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" />
      <path d="M9.5 12.5l1.8 1.8 3.6-3.8" />
    </>
  ),
  feed: (
    <>
      <path d="M4 11a9 9 0 0 1 9 9" />
      <path d="M4 4a16 16 0 0 1 16 16" />
      <circle cx="5" cy="19" r="1" />
    </>
  ),
  blog: (
    <>
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.4 2.6a1 1 0 0 1 3 3l-9 9a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z" />
    </>
  ),
  alerts: (
    <>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  support: (
    <>
      <path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z" />
      <path d="M21 16v2a4 4 0 0 1-4 4h-5" />
    </>
  ),
  inbox: (
    <>
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  campaigns: (
    <>
      <path d="M3 11l18-5v12L3 14v-3z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </>
  ),
  activity: <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />,
  usage: (
    <>
      <path d="M12 14l4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </>
  ),
  health: (
    <>
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
      <path d="M3.5 12h4l2-3 3 6 2-3h6" />
    </>
  ),
  team: (
    <>
      <circle cx="9" cy="7" r="4" />
      <path d="M10 15H6a4 4 0 0 0-4 4v2" />
      <circle cx="18" cy="15" r="3" />
      <path d="M21.7 16.4l-.9-.3M15.2 13.9l-.9-.3M16.6 18.7l.3-.9M19.1 12.2l.3-.9M19.6 18.7l-.4-1M16.8 12.3l-.4-1M14.3 16.6l1-.4M20.7 13.8l1-.4" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="10" r="3" />
      <path d="M7 20.66V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.66" />
    </>
  ),
  desk: (
    <>
      <circle cx="10" cy="7" r="4" />
      <path d="M10.3 15H7a4 4 0 0 0-4 4v2" />
      <circle cx="17" cy="17" r="3" />
      <path d="M21 21l-1.9-1.9" />
    </>
  ),
  others: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </>
  ),
};

function Icon({ name }: { name: string }) {
  const shape = ICONS[name];
  if (!shape) return null;
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {shape}
    </svg>
  );
}

// "Riders" is gone: it was only ever a top-10 leaderboard, and lives in the user
// directory now. "Activity" is back as a different page: what people tried in
// the app and what stopped them, for everyone, with no id to paste.
// `needs`: a switch an owner sets per admin on Team (lib/admin-session); owners always have it.
const NAV_ITEMS: Array<{ href: string; label: string; icon: string; ownerOnly?: boolean; blogOnly?: boolean; badge?: string; needs?: AdminSwitch }> = [
  { href: "/admin/dashboard", label: "Overview", icon: "dashboard" },
  { href: "/admin/dashboard/live-map", label: "Live map", icon: "map" },
  { href: "/admin/dashboard/users", label: "Users", icon: "users", needs: "users" },
  { href: "/admin/dashboard/referrals", label: "Referrals", icon: "referrals" },
  { href: "/admin/dashboard/rides", label: "Rides", icon: "rides" },
  { href: "/admin/dashboard/recordings", label: "Trip recordings", icon: "recordings", needs: "trip-recordings" },
  { href: "/admin/dashboard/chats", label: "Chats", icon: "chats", ownerOnly: true },
  { href: "/admin/dashboard/fees", label: "Fees", icon: "fees" },
  { href: "/admin/dashboard/data", label: "Data", icon: "data" },
  { href: "/admin/dashboard/studio", label: "Studio", icon: "studio", needs: "studio" },
  { href: "/admin/dashboard/stellar", label: "Stellar", icon: "stellar", needs: "stellar" },
  { href: "/admin/dashboard/group-rides", label: "Group rides", icon: "group" },
  { href: "/admin/dashboard/drivers", label: "Drivers", icon: "drivers" },
  { href: "/admin/dashboard/crypto-kyc", label: "Crypto checks", icon: "verify", needs: "crypto-kyc" },
  { href: "/admin/dashboard/feed", label: "Feed", icon: "feed", needs: "feed" },
  { href: "/admin/dashboard/blog", label: "Blog", icon: "blog", blogOnly: true },
  { href: "/admin/dashboard/alerts", label: "Alerts", icon: "alerts", badge: "alerts", needs: "alerts" },
  { href: "/admin/dashboard/support", label: "Support", icon: "support", badge: "support" },
  { href: "/admin/dashboard/mail", label: "Mail", icon: "mail", needs: "mail" },
  { href: "/admin/dashboard/campaigns", label: "Campaigns", icon: "campaigns", needs: "campaigns" },
  { href: "/admin/dashboard/activity", label: "Activity", icon: "activity", needs: "activity" },
  { href: "/admin/dashboard/usage", label: "Usage", icon: "usage", needs: "usage-health" },
  { href: "/admin/dashboard/health", label: "Health", icon: "health", needs: "usage-health" },
  { href: "/admin/dashboard/team", label: "Team", icon: "team", badge: "flags", ownerOnly: true },
  { href: ACCOUNT_PAGE, label: "Account", icon: "account" },
];

// Feed, Stellar, Usage and Health, Activity, Alerts, the Studio and Mail are not shown at all to an
// admin without them; Trip recordings and Users stay in the menu and ask for access on the page
// (Timi, 10 Dec 2026).
const HIDDEN_WHEN_OFF: AdminSwitch[] = ["feed", "stellar", "usage-health", "activity", "alerts", "studio", "crypto-kyc", "mail", "campaigns"];

// The support desk's own sidebar: the inbox, what people tried in the app, and the look-ups.
const SUPPORT_NAV: typeof NAV_ITEMS = [
  { href: "/admin/dashboard/support", label: "Inbox", icon: "inbox", badge: "support" },
  { href: "/admin/dashboard/mail", label: "Mail", icon: "mail", needs: "mail" },
  { href: "/admin/dashboard/activity", label: "Activity", icon: "activity" },
  { href: "/admin/desk", label: "People & trips", icon: "desk" },
  { href: "/admin/dashboard/users", label: "Users", icon: "users", needs: "users" },
  { href: "/admin/dashboard/recordings", label: "Trip recordings", icon: "recordings", needs: "trip-recordings" },
  { href: "/admin/dashboard/chats", label: "Chats", icon: "chats" },
  { href: ACCOUNT_PAGE, label: "Account", icon: "account" },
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

  // The menu as this admin arranged it (lib/admin-nav): dragged up and down, or into Others.
  const navItems = (isSupport ? SUPPORT_NAV : NAV_ITEMS.filter((item) => (!item.ownerOnly || isOwner) && (!item.blogOnly || admin?.canBlog)))
    .filter((item) => !item.needs || may(item.needs) || !HIDDEN_WHEN_OFF.includes(item.needs));
  const navUser = admin?.username;
  // What this admin moved this visit; before that (or for another admin signing in) what the browser kept.
  const [navMoved, setNavMoved] = useState<{ user: string | undefined; layout: NavLayout } | null>(null);
  const navLayout = navMoved && navMoved.user === navUser ? navMoved.layout : loadNavLayout(navUser);
  const [othersOpen, setOthersOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  // Where the dragged item would land: before this href, "others", or "end" (the bottom of the menu).
  const [dropAt, setDropAt] = useState<string | null>(null);
  const dropNav = (drop: NavDrop) => {
    if (!dragging) return;
    const next = moveNav(navItems, navLayout, dragging, drop);
    setNavMoved({ user: navUser, layout: next });
    saveNavLayout(navUser, next);
    if (drop.to === "others") setOthersOpen(true);
    setDragging(null);
    setDropAt(null);
  };

  // Phones: press and hold an item (a moment), then move the finger to drag it; a quick swipe still scrolls.
  const navRef = useRef<HTMLElement | null>(null);
  const dropNavRef = useRef(dropNav);
  useEffect(() => { dropNavRef.current = dropNav; });
  const touchRef = useRef<{ href: string; x: number; y: number; timer: ReturnType<typeof setTimeout> | null; active: boolean; drop: NavDrop | null } | null>(null);
  const skipClickRef = useRef(false);
  const startTouchDrag = (href: string, e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) return;
    const state = { href, x: t.clientX, y: t.clientY, timer: null as ReturnType<typeof setTimeout> | null, active: false, drop: null as NavDrop | null };
    state.timer = setTimeout(() => {
      state.active = true;
      setDragging(href);
      navigator.vibrate?.(10);
    }, 350);
    touchRef.current = state;
  };
  useEffect(() => {
    const nav = navRef.current;
    if (!ready || !nav) return;
    const end = (e: TouchEvent, cancelled: boolean) => {
      const state = touchRef.current;
      touchRef.current = null;
      if (!state) return;
      if (state.timer) clearTimeout(state.timer);
      if (!state.active) return;
      // The hold was a drag, not a tap: no page opens.
      skipClickRef.current = true;
      setTimeout(() => { skipClickRef.current = false; }, 400);
      if (e.cancelable) e.preventDefault();
      if (!cancelled && state.drop) dropNavRef.current(state.drop);
      else { setDragging(null); setDropAt(null); }
    };
    const move = (e: TouchEvent) => {
      const state = touchRef.current;
      const t = e.touches[0];
      if (!state || !t) return;
      if (!state.active) {
        // Moved before the hold: a scroll. Let it be.
        if (Math.hypot(t.clientX - state.x, t.clientY - state.y) > 8) { if (state.timer) clearTimeout(state.timer); touchRef.current = null; }
        return;
      }
      e.preventDefault();
      const box = nav.getBoundingClientRect();
      if (t.clientY < box.top + 40) nav.scrollTop -= 8;
      else if (t.clientY > box.bottom - 40) nav.scrollTop += 8;
      const el = document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>("[data-nav-href],[data-nav-drop]");
      const zone = el?.dataset.navDrop;
      const over = el?.dataset.navHref;
      if (zone === "others") { state.drop = { to: "others" }; setDropAt("others"); }
      else if (zone === "end") { state.drop = { to: "main" }; setDropAt("end"); }
      else if (over) { state.drop = { to: el?.dataset.navPlace === "others" ? "others" : "main", before: over }; setDropAt(over); }
      else { state.drop = null; setDropAt(null); }
    };
    const onEnd = (e: TouchEvent) => end(e, false);
    const onCancel = (e: TouchEvent) => end(e, true);
    nav.addEventListener("touchmove", move, { passive: false });
    nav.addEventListener("touchend", onEnd, { passive: false });
    nav.addEventListener("touchcancel", onCancel);
    return () => {
      nav.removeEventListener("touchmove", move);
      nav.removeEventListener("touchend", onEnd);
      nav.removeEventListener("touchcancel", onCancel);
    };
  }, [ready]);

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

  const { main, others } = arrangeNav(navItems, navLayout);
  // Open when tapped, while something is dragged onto it, or when the page open is inside it.
  const othersShown = othersOpen || others.some((item) => isActive(item.href));
  const badgeFor = (item: (typeof NAV_ITEMS)[number]) =>
    item.badge === "alerts" ? liveAlerts : item.badge === "support" ? supportWaiting : item.badge === "flags" ? teamFlags : 0;
  // A badge inside Others shows on Others too, so an alert is never tucked away.
  const othersBadge = others.reduce((sum, item) => sum + badgeFor(item), 0);
  const navLink = (item: (typeof NAV_ITEMS)[number], place: NavDrop["to"]) => {
    const count = badgeFor(item);
    const cap = item.badge === "support" ? 9 : 99;
    return (
      <Link
        key={item.href}
        href={item.href}
        draggable
        data-nav-href={item.href}
        data-nav-place={place}
        onTouchStart={(e) => startTouchDrag(item.href, e)}
        onContextMenu={(e) => { if (touchRef.current) e.preventDefault(); }}
        onDragStart={(e) => { e.dataTransfer.setData("text/plain", item.href); e.dataTransfer.effectAllowed = "move"; setDragging(item.href); }}
        onDragEnd={() => { setDragging(null); setDropAt(null); }}
        onDragOver={(e) => { if (!dragging) return; e.preventDefault(); setDropAt(item.href); }}
        onDrop={(e) => { e.preventDefault(); dropNav({ to: place, before: item.href }); }}
        className={`admin-nav-link ${isActive(item.href) ? "active" : ""}${dragging === item.href ? " dragging" : ""}${dropAt === item.href && dragging !== item.href ? " drop-before" : ""}`}
        onClick={(e) => {
          if (skipClickRef.current) { e.preventDefault(); return; }
          setNavOpen(false);
        }}
      >
        <Icon name={item.icon} />
        <span>{item.label}</span>
        {count > 0 ? <span className="admin-nav-badge">{count > cap ? `${cap}+` : count}</span> : null}
      </Link>
    );
  };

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

        <nav className="admin-sidebar-nav" ref={navRef}>
          {main.map((item) => navLink(item, "main"))}
          {dragging ? (
            <div
              data-nav-drop="end"
              className={`admin-nav-drop-end${dropAt === "end" ? " on" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDropAt("end"); }}
              onDrop={(e) => { e.preventDefault(); dropNav({ to: "main" }); }}
            />
          ) : null}
          <button
            type="button"
            data-nav-drop="others"
            className={`admin-nav-link admin-nav-others${dropAt === "others" ? " drop-on" : ""}${othersShown ? " open" : ""}`}
            aria-expanded={othersShown}
            onClick={() => setOthersOpen((open) => !open)}
            onDragOver={(e) => { e.preventDefault(); setDropAt("others"); }}
            onDrop={(e) => { e.preventDefault(); dropNav({ to: "others" }); }}
          >
            <Icon name="others" />
            <span>Others</span>
            {othersBadge > 0 ? <span className="admin-nav-badge">{othersBadge > 99 ? "99+" : othersBadge}</span> : null}
            <svg className="admin-nav-chevron" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
          {othersShown ? (
            <div className="admin-nav-sub">
              {others.map((item) => navLink(item, "others"))}
              {others.length === 0 ? <div className="admin-nav-hint">Drag pages here</div> : null}
            </div>
          ) : null}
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
