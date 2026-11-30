const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

/** A blog photo, at a link that never changes: read once from the API and kept by the CDN. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = /^([0-9a-f-]{36})\.jpg$/.exec(file)?.[1];
  const missing = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (!id) return missing();
  try {
    const photo = await fetch(`${API_BASE}/blog/images/${id}`, { cache: "no-store" });
    if (!photo.ok || !photo.body || !(photo.headers.get("content-type") ?? "").startsWith("image/jpeg")) return missing();
    return new Response(photo.body, {
      headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable", "x-content-type-options": "nosniff" },
    });
  } catch {
    return missing();
  }
}
