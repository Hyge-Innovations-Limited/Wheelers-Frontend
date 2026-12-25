
/** The blog, as the API sends it (Wheelers-Backend http/blog.route.ts): only what is published and due. */

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

export type BlogNode = { type: string; attrs?: Record<string, unknown>; content?: BlogNode[]; text?: string; marks?: Array<{ type: string; attrs?: Record<string, unknown> }> };
export interface BlogCard { title: string; slug: string; summary: string; category: string; coverId: string | null; coverAlt: string; publishedAt: string }
export interface BlogPostFull extends BlogCard { body: BlogNode; updatedAt: string; minutes: number }
export interface BlogPage { posts: BlogCard[]; total: number; page: number; pages: number }

export const BLOG_CATEGORIES = [
  { key: "riders", label: "Riders" },
  { key: "drivers", label: "Drivers" },
  { key: "news", label: "News" },
  { key: "lagos", label: "Lagos" },
] as const;
export const categoryLabel = (key: string) => BLOG_CATEGORIES.find((c) => c.key === key)?.label ?? "News";

export const BLOG_TAG = "blog";
/** A scheduled post shows within this many seconds of its time; publishing from the admin refreshes at once. */
export const BLOG_REVALIDATE = 60;

/** A photo's link on this site: never changes, kept by the CDN. */
export const blogImage = (id: string) => `/blog/media/${id}.jpg`;
/** A video's link: straight to the API (it sends the browser on to the file), never through this site's server. */
export const blogVideo = (id: string) => `${API_BASE}/blog/videos/${id}`;
export const blogDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
export const isSlug = (slug: string) => slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

async function read<T>(path: string): Promise<{ status: number; body: T & { code?: string } }> {
  const res = await fetch(`${API_BASE}${path}`, { next: { revalidate: BLOG_REVALIDATE, tags: [BLOG_TAG] } });
  return { status: res.status, body: (await res.json()) as T & { code?: string } };
}
/** Building the site never waits on the API: a page with nothing to show is filled in a minute later. */
const building = () => process.env.NEXT_PHASE === "phase-production-build";

/** Throws when the API cannot be read, so the page already kept goes on being shown. */
export async function readPosts(category: string | null, page: number): Promise<BlogPage> {
  try {
    const { status, body } = await read<BlogPage>(`/blog/posts?page=${page}${category ? `&category=${category}` : ""}`);
    if (status !== 200 || !Array.isArray(body.posts)) throw new Error(`blog list: ${status}`);
    return body;
  } catch (error) {
    if (building()) return { posts: [], total: 0, page, pages: 1 };
    throw error;
  }
}

export async function readPost(slug: string): Promise<{ post: BlogPostFull; related: BlogCard[] } | { movedTo: string } | null> {
  const { status, body } = await read<{ post?: BlogPostFull; related?: BlogCard[]; movedTo?: string }>(`/blog/posts/${slug}`);
  if (status === 404 && body.code === "POST_NOT_FOUND") return null;
  if (status !== 200) throw new Error(`blog post: ${status}`);
  if (body.movedTo) return { movedTo: body.movedTo };
  return { post: body.post!, related: body.related ?? [] };
}

/** For the sitemap: an unreachable API leaves it without posts, never without the site. */
export async function readSlugs(): Promise<Array<{ slug: string; publishedAt: string }>> {
  try {
    const { status, body } = await read<{ slugs: Array<{ slug: string; publishedAt: string }> }>("/blog/slugs");
    return status === 200 && Array.isArray(body.slugs) ? body.slugs : [];
  } catch {
    return [];
  }
}

