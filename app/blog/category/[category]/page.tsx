import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostList } from "@/components/blog/views";
import { BLOG_CATEGORIES, categoryLabel, readPosts } from "@/lib/blog";

export const revalidate = 60;
export const dynamicParams = false;
export function generateStaticParams() { return BLOG_CATEGORIES.map((c) => ({ category: c.key })); }

type Props = { params: Promise<{ category: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  return { title: `${categoryLabel(category)} | Blog`, alternates: { canonical: `/blog/category/${category}` } };
}

export default async function BlogCategory({ params }: Props) {
  const { category } = await params;
  if (!BLOG_CATEGORIES.some((c) => c.key === category)) notFound();
  const { posts, pages } = await readPosts(category, 1);
  return <PostList posts={posts} category={category} page={1} pages={pages} />;
}
