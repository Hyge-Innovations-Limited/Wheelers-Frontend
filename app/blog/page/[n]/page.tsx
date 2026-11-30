import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PostList } from "@/components/blog/views";
import { readPosts } from "@/lib/blog";

export const revalidate = 60;
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ n: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params;
  return { title: `Blog, page ${n}`, alternates: { canonical: `/blog/page/${n}` } };
}

export default async function BlogPageN({ params }: Props) {
  const { n } = await params;
  if (!/^[1-9]\d{0,2}$/.test(n)) notFound();
  if (n === "1") permanentRedirect("/blog");
  const { posts, pages } = await readPosts(null, Number(n));
  if (posts.length === 0) notFound();
  return <PostList posts={posts} category={null} page={Number(n)} pages={pages} />;
}
