import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PostArticle } from "@/components/blog/views";
import { blogImage, isSlug, readPost } from "@/lib/blog";
import { getSiteUrl } from "@/lib/site-url";

export const revalidate = 60;
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

async function find(params: Props["params"]) {
  const { slug } = await params;
  if (!isSlug(slug)) notFound();
  const found = await readPost(slug);
  if (!found) notFound();
  if ("movedTo" in found) permanentRedirect(`/blog/${found.movedTo}`);
  return found;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { post } = await find(params);
  const url = `/blog/${post.slug}`;
  const images = post.coverId ? [{ url: blogImage(post.coverId), alt: post.coverAlt || post.title }] : undefined;
  return {
    title: post.title,
    description: post.summary,
    alternates: { canonical: url },
    openGraph: { type: "article", title: post.title, description: post.summary, url, siteName: "Wheelers", publishedTime: post.publishedAt, modifiedTime: post.updatedAt, images },
    twitter: { card: "summary_large_image", title: post.title, description: post.summary, images: images?.map((i) => i.url) },
  };
}

export default async function BlogPost({ params }: Props) {
  const { post, related } = await find(params);
  const site = getSiteUrl();
  const url = `${site}/blog/${post.slug}`;
  const data = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    mainEntityOfPage: url,
    ...(post.coverId ? { image: `${site}${blogImage(post.coverId)}` } : {}),
    author: { "@type": "Organization", name: "Wheelers", url: site },
    publisher: { "@type": "Organization", name: "Wheelers", logo: { "@type": "ImageObject", url: `${site}/wheelers-wordmark.png` } },
  };
  return (
    <>
      {/* "<" escaped: a title can never end the script. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
      <PostArticle post={post} related={related} url={url} />
    </>
  );
}
