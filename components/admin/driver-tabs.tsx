"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Driver KYC and Driver papers are one menu item, Drivers, with these two tabs (Timi, 10 Dec 2026). */
const TABS = [
  { href: "/admin/dashboard/drivers", label: "KYC" },
  { href: "/admin/dashboard/driver-papers", label: "Papers" },
  { href: "/admin/dashboard/vehicle-changes", label: "New cars" },
];

export function DriverTabs() {
  const pathname = usePathname();
  return (
    <div className="admin-range-tabs" role="tablist" aria-label="Drivers" style={{ marginBottom: 14 }}>
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} role="tab" aria-selected={pathname === t.href} className={`admin-range-tab${pathname === t.href ? " active" : ""}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}
