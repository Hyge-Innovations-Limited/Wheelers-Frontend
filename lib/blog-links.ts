/** A link a reader may follow: a web page, an email, a phone number, or a page of this site (as the server checks: blog/blog-body.ts). */
export function safeHref(value: unknown): string | null {
  const href = typeof value === "string" ? value.trim() : "";
  if (!href || /[\s<>"'`\\]/.test(href)) return null;
  if (/^\/(?![/\\])/.test(href) || /^#[\w-]+$/.test(href)) return href;
  if (/^(mailto:[^@]+@[^@]+|tel:\+?[0-9()-]+)$/i.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** The video's ID from a YouTube link, or null. */
export function youtubeId(link: string): string | null {
  const found = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(link.trim());
  return found ? found[1]! : null;
}

/** "Why we ride (at night)!" → "why-we-ride-at-night" (as the server makes it). */
export function slugFrom(title: string): string {
  return title.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}
