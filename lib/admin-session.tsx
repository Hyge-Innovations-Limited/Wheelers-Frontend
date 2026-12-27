"use client";

import { createContext, useContext } from "react";

export type AdminRole = "OWNER" | "STAFF" | "SUPPORT";

/** Where a support login lands, and the only pages it has: the inbox, Activity and the people and trip look-ups. */
export const SUPPORT_HOME = "/admin/dashboard/support";
export const SUPPORT_PAGES = ["/admin/dashboard/support", "/admin/dashboard/activity", "/admin/desk", "/admin/dashboard/recordings", "/admin/dashboard/chats", "/admin/dashboard/account"];

/** Account: the authenticator app and the password. Where an admin who must set one up is sent. */
export const ACCOUNT_PAGE = "/admin/dashboard/account";

export interface AdminSessionUser {
  id: string | null;
  username: string;
  name: string;
  role: AdminRole;
  /** The code in the hidden mark on every page, which traces a leaked screenshot back to this admin. */
  markCode: string | null;
  /** Sees the visible watermark with their name (server ADMIN_WATERMARK). Absent from an older server: no. */
  watermark?: boolean;
  /** May write the blog: owners, and staff an owner let in (Team). The server checks too. */
  canBlog: boolean;
  /** The areas an owner switched on or off for this admin (Team). Missing on an older saved login: the role's defaults. */
  access?: AdminAccess;
  /** What an owner allowed this admin for now (an hour; freeze or sign-out: one person, once). The area ones are already in `access`. */
  grants?: AccessGrant[];
  /** Asks still waiting for an owner. */
  pending?: AccessAsk[];
  /** The authenticator app is set up (sign-in and the locked pages ask for its code). */
  authenticator?: boolean;
  /** Must set the app up before anything else (the server's ADMIN_AUTHENTICATOR_REQUIRED). */
  mustSetUpAuthenticator?: boolean;
  /** A password reset on the server: a new one before anything else. */
  mustChangePassword?: boolean;
}

export interface AccessGrant { area: AdminSwitch; userId: string | null; expiresAt: string }
export interface AccessAsk { area: AdminSwitch; userId: string | null; askedAt: string }

/**
 * Areas an owner turns on or off per admin on the Team page (Timi, 9 Dec 2026).
 * The server refuses a switched-off area whatever the page does; the menu,
 * links and buttons only follow it.
 */
export type AdminSwitch = "users" | "user-details" | "user-actions" | "trip-recordings" | "feed" | "stellar" | "usage-health" | "activity" | "alerts" | "studio" | "downloads" | "crypto-kyc" | "mail" | "campaigns";
export type AdminAccess = Record<AdminSwitch, boolean>;

export const ADMIN_SWITCHES: Array<{ key: AdminSwitch; label: string }> = [
  { key: "users", label: "Users list" },
  { key: "user-details", label: "User IDs and details" },
  { key: "user-actions", label: "Freeze and sign out users" },
  { key: "trip-recordings", label: "Trip recordings" },
  { key: "feed", label: "Feed" },
  { key: "stellar", label: "Stellar" },
  { key: "usage-health", label: "Usage and Health" },
  { key: "activity", label: "Activity" },
  { key: "alerts", label: "Alerts" },
  { key: "studio", label: "Studio" },
  { key: "downloads", label: "Excel + Power BI downloads" },
  { key: "crypto-kyc", label: "Crypto checks" },
  { key: "mail", label: "Mail" },
  { key: "campaigns", label: "Campaigns" },
];

// What each role had before switches: the server's defaults (api-gateway admin/access.ts).
const ROLE_DEFAULTS: Record<"STAFF" | "SUPPORT", AdminAccess> = {
  STAFF: { users: true, "user-details": true, "user-actions": true, "trip-recordings": false, feed: true, stellar: true, "usage-health": true, activity: true, alerts: true, studio: false, downloads: false, "crypto-kyc": false, mail: true, campaigns: false },
  SUPPORT: { users: false, "user-details": false, "user-actions": false, "trip-recordings": true, feed: false, stellar: false, "usage-health": false, activity: true, alerts: false, studio: false, downloads: false, "crypto-kyc": false, mail: true, campaigns: false },
};

/** May this admin use that area? Owners always. */
export function adminMay(admin: Pick<AdminSessionUser, "role" | "access"> | null | undefined, area: AdminSwitch): boolean {
  if (!admin) return false;
  if (admin.role === "OWNER") return true;
  const defaults = ROLE_DEFAULTS[admin.role] ?? ROLE_DEFAULTS.STAFF;
  // A switch an older server does not send yet keeps the role's default, so nothing moves before the server is updated.
  return (admin.access?.[area] ?? defaults[area]) === true;
}

/** May this admin freeze or sign out this one person: the switch, or an owner allowed it for them. */
export function adminMayActOn(admin: Pick<AdminSessionUser, "role" | "access" | "grants"> | null | undefined, userId: string): boolean {
  if (adminMay(admin, "user-actions")) return true;
  return (admin?.grants ?? []).some((g) => g.area === "user-actions" && g.userId === userId && Date.parse(g.expiresAt) > Date.now());
}

/** Is this ask already waiting for an owner? */
export function adminIsWaiting(admin: Pick<AdminSessionUser, "pending"> | null | undefined, area: AdminSwitch, userId: string | null = null): boolean {
  return (admin?.pending ?? []).some((p) => p.area === area && (p.userId ?? null) === userId);
}

/** The area a dashboard page belongs to, or null when no switch covers it. */
export function switchForPage(pathname: string): AdminSwitch | null {
  if (pathname === "/admin/dashboard/users") return "users";
  if (pathname.startsWith("/admin/dashboard/users/")) return "user-details";
  if (pathname === "/admin/dashboard/feed" || pathname.startsWith("/admin/dashboard/feed/")) return "feed";
  if (pathname === "/admin/dashboard/stellar" || pathname.startsWith("/admin/dashboard/stellar/")) return "stellar";
  const under = (page: string) => pathname === page || pathname.startsWith(`${page}/`);
  if (under("/admin/dashboard/usage") || under("/admin/dashboard/health")) return "usage-health";
  if (under("/admin/dashboard/activity")) return "activity";
  if (under("/admin/dashboard/alerts")) return "alerts";
  if (under("/admin/dashboard/studio")) return "studio";
  if (under("/admin/dashboard/crypto-kyc")) return "crypto-kyc";
  if (under("/admin/dashboard/mail")) return "mail";
  if (under("/admin/dashboard/campaigns")) return "campaigns";
  return null;
}

/** An id for this browser, sent with each sign-in so the owners' Team page can tell a new device. */
export function adminDeviceId(): string | null {
  try {
    let id = localStorage.getItem("wheelers_admin_device");
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
      localStorage.setItem("wheelers_admin_device", id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * Who is signed in, for the pages that differ by role: owners see the Excel
 * download and the Team pages, staff do not; support sees only the support
 * desk, with masked numbers and no money. The server refuses each role the
 * same things, so this only decides what is shown.
 */
const AdminSessionContext = createContext<{ admin: AdminSessionUser | null; isOwner: boolean; isSupport: boolean; refresh: () => void }>({ admin: null, isOwner: false, isSupport: false, refresh: () => undefined });

export const AdminSessionProvider = AdminSessionContext.Provider;

export function useAdminSession() {
  return useContext(AdminSessionContext);
}
