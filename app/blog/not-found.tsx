import Link from "next/link";

export default function BlogNotFound() {
  return (
    <div className="wb-note">
      <h1 className="wh-h2">This post isn&apos;t here</h1>
      <Link href="/blog" className="wh-btn wh-btn-mono wh-btn-dark">All posts</Link>
    </div>
  );
}
