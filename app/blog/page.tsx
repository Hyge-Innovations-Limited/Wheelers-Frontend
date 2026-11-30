import type { Metadata } from "next";
import { PostList } from "@/components/blog/views";
import { readPosts } from "@/lib/blog";

export const revalidate = 60;

const description = "News, tips and stories for riders and drivers in Lagos, from Wheelers.";
export const metadata: Metadata = {
  title: "Blog",
  description,
  alternates: { canonical: "/blog" },
  openGraph: { title: "Wheelers Blog", description, url: "/blog" },
  twitter: { title: "Wheelers Blog", description },
};

export default async function BlogHome() {
  const { posts, pages } = await readPosts(null, 1);
  return <PostList posts={posts} category={null} page={1} pages={pages} />;
}
