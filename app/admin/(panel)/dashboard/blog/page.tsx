"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Card, EmptyState, ErrorState, PageHeader, RefreshButton, Spinner, TableWrap } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";
import { blogPost, lagosTime, type FullPost, type ListedPost } from "@/components/admin/blog/api";
import { categoryLabel } from "@/lib/blog";
import { useAdminSession } from "@/lib/admin-session";
import "../../../../../styles/blog-admin.css";

/** The blog's posts: drafts, scheduled, live. Owners, and staff an owner let in (Team). */
const TABS = [["all", "All"], ["drafts", "Drafts"], ["scheduled", "Scheduled"], ["live", "Live"]] as const;
type Tab = (typeof TABS)[number][0];
interface Data { counts: Record<Tab, number>; posts: ListedPost[] }

export default function BlogPostsPage() {
  const { admin } = useAdminSession();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  const { data, error, loading, refresh } = useAdminData<Data>(admin?.canBlog ? `/admin/blog?status=${tab}&q=${encodeURIComponent(q)}` : null, [tab, q], { refreshMs: 30_000 });

  if (admin && !admin.canBlog) {
    return (
      <>
        <PageHeader title="Page not found" />
        <EmptyState>This page doesn&apos;t exist.</EmptyState>
      </>
    );
  }

  const start = async () => {
    setBusy(true); setFailed(null);
    try {
      const { post } = await blogPost<{ post: FullPost }>("");
      router.push(`/admin/dashboard/blog/${post.id}`);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "That did not work.");
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Blog"
        actions={<><RefreshButton onClick={refresh} busy={loading} /><button type="button" className="admin-btn-primary" disabled={busy} onClick={() => void start()}>{busy ? "Opening…" : "New post"}</button></>}
      />
      {failed ? <div className="admin-login-error" style={{ marginBottom: 12 }}>{failed}</div> : null}
      <div className="be-list-head">
        <div className="admin-range-tabs" role="group" aria-label="Posts">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" className={`admin-range-tab${tab === key ? " active" : ""}`} onClick={() => setTab(key)}>{label}{data ? ` ${data.counts[key]}` : ""}</button>
          ))}
        </div>
        <input className="be-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search" aria-label="Search posts" />
      </div>
      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && loading ? <Spinner label="Loading posts" /> : null}
      {data ? (
        <Card>
          {data.posts.length === 0 ? <EmptyState>{q ? "No post matches." : "No posts here."}</EmptyState> : (
            <TableWrap>
              <table className="admin-table">
                <thead><tr><th>Post</th><th>Status</th><th>Category</th><th>Last change</th><th>Link</th></tr></thead>
                <tbody>
                  {data.posts.map((p) => (
                    <tr key={p.id}>
                      <td><a href={`/admin/dashboard/blog/${p.id}`} onClick={(e) => { e.preventDefault(); router.push(`/admin/dashboard/blog/${p.id}`); }}><strong>{p.title || "Untitled"}</strong></a></td>
                      <td>
                        <span className={`admin-badge ${p.status === "live" ? "green" : p.status === "scheduled" ? "blue" : "gray"}`}>{p.status === "live" ? "Live" : p.status === "scheduled" ? "Scheduled" : "Draft"}</span>
                        {p.status !== "draft" && p.publishedAt ? <div className="be-small">{lagosTime(p.publishedAt)}</div> : null}
                        {p.changed ? <div className="be-small be-orange">Changes not live</div> : null}
                      </td>
                      <td>{categoryLabel(p.category)}</td>
                      <td>{lagosTime(p.updatedAt)}<div className="be-small">{p.updatedByName}</div></td>
                      <td>{p.status === "live" && p.liveSlug ? <a href={`/blog/${p.liveSlug}`} target="_blank" rel="noreferrer">View</a> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      ) : null}
    </>
  );
}
