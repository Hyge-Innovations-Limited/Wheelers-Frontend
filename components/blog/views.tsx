import Link from "next/link";
import LandingFooter from "@/components/landing/LandingFooter";
import LandingNav from "@/components/landing/LandingNav";
import { BLOG_CATEGORIES, blogDate, blogImage, categoryLabel, type BlogCard, type BlogNode } from "@/lib/blog";
import { BlogBody } from "./blog-body";
import { Share } from "./share";

/** The blog's pages. The admin's preview draws these same parts, so what it shows is what goes out. */
export function BlogFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="wb">
      <LandingNav home="/" />
      <main className="wb-main">{children}</main>
      <LandingFooter home="/" />
    </div>
  );
}

function Cover({ id, alt, eager }: { id: string | null; alt: string; eager?: boolean }) {
  if (!id) return <span className="wb-cover wb-cover-none" aria-hidden="true"><span className="wh-wordmark wh-wordmark--lg" /></span>;
  return (
    <span className="wb-cover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={blogImage(id)} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" />
    </span>
  );
}

export function PostCard({ post }: { post: BlogCard }) {
  return (
    <Link href={`/blog/${post.slug}`} className="wb-card">
      <Cover id={post.coverId} alt={post.coverAlt} />
      <span className="wb-card-words">
        <span className="wb-meta">{categoryLabel(post.category)} · {blogDate(post.publishedAt)}</span>
        <strong>{post.title}</strong>
        <span className="wb-card-sum">{post.summary}</span>
      </span>
    </Link>
  );
}

export function PostList({ posts, category, page, pages }: { posts: BlogCard[]; category: string | null; page: number; pages: number }) {
  const path = category ? `/blog/category/${category}` : "/blog";
  const pageHref = (n: number) => (n === 1 ? path : category ? `${path}/${n}` : `/blog/page/${n}`);
  return (
    <div className="wh-container wb-list">
      <h1>{category ? categoryLabel(category) : "Blog"}</h1>
      <nav className="wb-cats" aria-label="Categories">
        <Link href="/blog" aria-current={category ? undefined : "page"}>All</Link>
        {BLOG_CATEGORIES.map((c) => <Link key={c.key} href={`/blog/category/${c.key}`} aria-current={category === c.key ? "page" : undefined}>{c.label}</Link>)}
      </nav>
      {posts.length === 0 ? <p className="wb-none">Nothing here yet.</p> : <div className="wb-grid">{posts.map((p) => <PostCard key={p.slug} post={p} />)}</div>}
      {pages > 1 ? (
        <nav className="wb-pages" aria-label="Pages">
          {page > 1 ? <Link href={pageHref(page - 1)} rel="prev">Newer</Link> : <span />}
          <span>{page} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} rel="next">Older</Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}

export function PostArticle({ post, related, url }: {
  post: { title: string; category: string; coverId: string | null; coverAlt: string; publishedAt: string; minutes: number; summary: string; body: BlogNode };
  related: BlogCard[];
  url: string;
}) {
  return (
    <>
      <article className="wb-post">
        <header>
          <p className="wb-meta"><Link href={`/blog/category/${post.category}`}>{categoryLabel(post.category)}</Link> · {blogDate(post.publishedAt)} · {post.minutes} min read</p>
          <h1>{post.title}</h1>
          <p className="wb-by">By Wheelers</p>
        </header>
        {post.coverId ? <Cover id={post.coverId} alt={post.coverAlt} eager /> : null}
        <BlogBody body={post.body} />
        <Share url={url} title={post.title} />
      </article>
      {related.length ? (
        <section className="wh-container wb-related">
          <h2>Read next</h2>
          <div className="wb-grid">{related.map((p) => <PostCard key={p.slug} post={p} />)}</div>
        </section>
      ) : null}
    </>
  );
}
