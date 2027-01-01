/**
 * The admin sidebar as each admin arranges it (Timi, 1 Jan 2027): drag items up and down, or into "Others", a group
 * that opens like a sub-menu. Kept in this browser, per admin. Pages added later, and pages an admin gains, show in
 * their usual place; pages they no longer have simply drop out.
 */
export type NavLayout = { order: string[]; others: string[] };

export type NavDrop = { to: "main" | "others"; before?: string };

const EMPTY: NavLayout = { order: [], others: [] };

function clean(value: unknown): NavLayout {
  if (!value || typeof value !== "object") return EMPTY;
  const raw = value as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { order: list(raw.order), others: list(raw.others) };
}

/** The saved order placed over the menu: unknown items go right after the item before them in the usual menu. */
function ordered<T extends { href: string }>(items: T[], saved: string[]): T[] {
  const byHref = new Map(items.map((item) => [item.href, item]));
  const out: T[] = [];
  const seen = new Set<string>();
  for (const href of saved) {
    const item = byHref.get(href);
    if (item && !seen.has(href)) { out.push(item); seen.add(href); }
  }
  items.forEach((item, index) => {
    if (seen.has(item.href)) return;
    const before = items.slice(0, index).reverse().find((prev) => seen.has(prev.href));
    const at = before ? out.findIndex((x) => x.href === before.href) + 1 : 0;
    out.splice(at, 0, item);
    seen.add(item.href);
  });
  return out;
}

/** The menu split into what shows and what sits in Others, each in the admin's order. */
export function arrangeNav<T extends { href: string }>(items: T[], layout: NavLayout): { main: T[]; others: T[] } {
  const inOthers = new Set(layout.others);
  const all = ordered(items, layout.order);
  return {
    main: all.filter((item) => !inOthers.has(item.href)),
    others: ordered(items.filter((item) => inOthers.has(item.href)), layout.others),
  };
}

/** One item dragged to a place: before another item, or at the end of the menu or of Others. */
export function moveNav<T extends { href: string }>(items: T[], layout: NavLayout, href: string, drop: NavDrop): NavLayout {
  if (drop.before === href) return layout;
  const { main, others } = arrangeNav(items, layout);
  if (!items.some((item) => item.href === href)) return layout;
  const mainHrefs = main.map((item) => item.href).filter((h) => h !== href);
  const otherHrefs = others.map((item) => item.href).filter((h) => h !== href);
  const target = drop.to === "main" ? mainHrefs : otherHrefs;
  const at = drop.before ? target.indexOf(drop.before) : -1;
  target.splice(at >= 0 ? at : target.length, 0, href);
  // Items hidden for this admin today keep their saved place for when they come back.
  const visible = new Set(items.map((item) => item.href));
  const keptOthers = layout.others.filter((h) => !visible.has(h));
  return { order: [...mainHrefs, ...otherHrefs], others: [...otherHrefs, ...keptOthers] };
}

const key = (username: string) => `wheelers_admin_nav:${username.trim().toLowerCase()}`;

export function loadNavLayout(username: string | undefined): NavLayout {
  if (!username || typeof localStorage === "undefined") return EMPTY;
  try {
    return clean(JSON.parse(localStorage.getItem(key(username)) ?? "null"));
  } catch {
    return EMPTY;
  }
}

export function saveNavLayout(username: string | undefined, layout: NavLayout): void {
  if (!username || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key(username), JSON.stringify(layout));
  } catch {
    // A full or blocked storage keeps the menu as it is for this visit.
  }
}
