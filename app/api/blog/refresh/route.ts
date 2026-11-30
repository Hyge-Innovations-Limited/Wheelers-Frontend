import { revalidatePath, revalidateTag } from "next/cache";
import { BLOG_TAG } from "@/lib/blog";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

/** After Publish, Update or Unpublish in the admin: the blog's kept pages are read again. Only for an admin who may write the blog. */
export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  if (!/^Bearer [\w.-]{20,2000}$/.test(auth)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const allowed = await fetch(`${API_BASE}/admin/blog/allowed`, { headers: { authorization: auth }, cache: "no-store" });
    if (!allowed.ok) return Response.json({ error: "Unauthorized" }, { status: 401 });
  } catch {
    return Response.json({ error: "Try again." }, { status: 502 });
  }
  revalidateTag(BLOG_TAG, { expire: 0 });
  revalidatePath("/blog", "layout");
  revalidatePath("/sitemap.xml");
  return Response.json({ refreshed: true });
}
