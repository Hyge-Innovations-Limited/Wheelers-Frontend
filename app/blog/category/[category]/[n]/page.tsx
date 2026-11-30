import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PostList } from "@/components/blog/views";
import { BLOG_CATEGORIES, categoryLabel, readPosts } from "@/lib/blog";

export const revalidate = 60;
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ category: string; n: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, n } = await params;
  return { title: `${categoryLabel(category)}, page ${n} | Blog`, alternates: { canonical: `/blog/category/${category}/${n}` } };
}

export default async function BlogCategoryN({ params }: Props) {
  const { category, n } = await params;
  if (!BLOG_CATEGORIES.some((c) => c.key === category) || !/^[1-9]\d{0,2}$/.test(n)) notFound();
  if (n === "1") permanentRedirect(`/blog/category/${category}`);
  const { posts, pages } = await readPosts(category, Number(n));
  if (posts.length === 0) notFound();
  return <PostList posts={posts} category={category} page={Number(n)} pages={pages} />;
}
