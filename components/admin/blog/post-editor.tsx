"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, ErrorState, Spinner } from "@/components/admin/ui";
import { AdminApiError } from "@/lib/admin-api";
import { BLOG_CATEGORIES, blogImage } from "@/lib/blog";
import { slugFrom } from "@/lib/blog-links";
import { blogGet, blogPost, dropLocal, fromLagosInput, keepLocal, lagosTime, readLocal, refreshSite, StaleError, toLagosInput, uploadPhoto, type Fields, type FullPost } from "./api";
import { BodyEditor } from "./body-editor";
import { Preview } from "./preview";

type Save = "saved" | "waiting" | "saving" | "failed" | "stale";
interface Version { id: string; published: boolean; live: boolean; title: string; byName: string; createdAt: string }

const pick = (p: Fields): Fields => ({ title: p.title, slug: p.slug, summary: p.summary, category: p.category, coverId: p.coverId, coverAlt: p.coverAlt, body: p.body });
const AUTOSAVE_MS = 1500;

export function PostEditor({ id }: { id: string }) {
  const router = useRouter();
  const [post, setPost] = useState<FullPost | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [seed, setSeed] = useState(0);
  const [save, setSave] = useState<Save>("saved");
  const [message, setMessage] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [slugTaken, setSlugTaken] = useState(false);
  const [view, setView] = useState<"write" | "preview">("write");
  const [other, setOther] = useState<string | null>(null);
  const [stale, setStale] = useState<StaleError | null>(null);
  const [kept, setKept] = useState<Fields | null>(null);
  const [busy, setBusy] = useState(false);
  const [scheduling, setScheduling] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [siteUrl, setSiteUrl] = useState("https://wheelersng.com");

  // What is on screen and what the server has, for the saver (which runs between renders).
  const fieldsRef = useRef<Fields | null>(null);
  const baseRef = useRef(0);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const staleRef = useRef(false);
  const gone = useRef(false);
  const ownSlug = useRef(false);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);

  const show = useCallback((p: FullPost) => {
    baseRef.current = p.draftNumber;
    dirty.current = false;
    staleRef.current = false;
    fieldsRef.current = pick(p);
    ownSlug.current = Boolean(p.liveSlug) || (p.slug !== "" && p.slug !== slugFrom(p.title));
    setPost(p); setFields(pick(p)); setSave("saved"); setStale(null); setSeed((n) => n + 1);
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { post: p } = await blogGet<{ post: FullPost }>(`/${id}`);
      show(p);
      const local = readLocal(id);
      if (local && JSON.stringify(local.fields) !== JSON.stringify(pick(p))) setKept(local.fields);
      else dropLocal(id);
    } catch (e) {
      setLoadError(e);
    }
  }, [id, show]);
  useEffect(() => {
    const t = setTimeout(() => { setSiteUrl(window.location.origin); void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  /** Sends what is on screen; true when the server has all of it. One at a time, in order. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    while (inFlight.current) await inFlight.current;
    if (!dirty.current || !fieldsRef.current) return !staleRef.current;
    if (staleRef.current || gone.current) return false;
    const sent = fieldsRef.current;
    dirty.current = false;
    setSave("saving");
    const run = (async () => {
      try {
        const done = await blogPost<{ post: FullPost; slugTaken: boolean }>(`/${id}/save`, { base: baseRef.current, ...sent });
        baseRef.current = done.post.draftNumber;
        setSlugTaken(done.slugTaken);
        setPost(done.post);
        if (!dirty.current) { dropLocal(id); setSave("saved"); }
        return true;
      } catch (e) {
        dirty.current = true;
        if (e instanceof StaleError) { staleRef.current = true; setStale(e); setSave("stale"); }
        else {
          setSave("failed");
          if (!(e instanceof AdminApiError && e.status === 404)) timer.current = setTimeout(() => void flushRef.current(), 8000);
          else { gone.current = true; setMessage({ ok: false, text: "This post was deleted. Your words are kept on this computer." }); }
        }
        return false;
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, [id]);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const change = useCallback((part: Partial<Fields>) => {
    const now = fieldsRef.current;
    if (!now) return;
    const next = { ...now, ...part };
    if (part.title !== undefined && !ownSlug.current) next.slug = slugFrom(part.title);
    fieldsRef.current = next;
    dirty.current = true;
    setFields(next);
    keepLocal(id, baseRef.current, next);
    if (staleRef.current) return;
    setSave((s) => (s === "saving" ? s : "waiting"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), AUTOSAVE_MS);
  }, [id]);

  // Leaving with words not saved: the browser asks; inside the admin they are sent.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => { if (dirty.current || inFlight.current) event.preventDefault(); };
    window.addEventListener("beforeunload", ask);
    return () => { window.removeEventListener("beforeunload", ask); void flushRef.current(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  // Who else has it open.
  useEffect(() => {
    let stopped = false;
    const ping = () => blogPost<{ other: string | null }>(`/${id}/editing`).then((r) => { if (!stopped) setOther(r.other); }).catch(() => undefined);
    void ping();
    const t = setInterval(() => void ping(), 20_000);
    return () => { stopped = true; clearInterval(t); };
  }, [id]);

  if (loadError && !post) return <ErrorState error={loadError} onRetry={() => void load()} />;
  if (!post || !fields) return <Spinner label="Opening the post" />;

  const act = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setMessage(null);
    try { await what(); }
    catch (e) {
      if (e instanceof StaleError) { staleRef.current = true; setStale(e); setSave("stale"); }
      else setMessage({ ok: false, text: e instanceof Error ? e.message : "That did not work." });
    } finally { setBusy(false); }
  };

  const publish = (at?: string) => act(async () => {
    if (!(await flush())) { if (!staleRef.current) throw new Error("Not saved yet, so not published. Try again."); return; }
    const updating = post.status === "live";
    const { post: p } = await blogPost<{ post: FullPost }>(`/${id}/publish`, { base: baseRef.current, ...(at ? { at } : {}) });
    setPost(p); setScheduling(null); ownSlug.current = true;
    const link = `${siteUrl}/blog/${p.liveSlug}`;
    const fresh = await refreshSite();
    if (p.status === "scheduled") setMessage({ ok: true, text: `Goes live ${lagosTime(p.publishedAt!)}.` });
    else setMessage({ ok: true, text: `${updating ? "Updated" : "Live"}.${fresh ? "" : " The site shows it within a minute."}`, link });
  });

  const unpublish = () => act(async () => {
    if (!window.confirm(post.status === "scheduled" ? "Cancel the schedule?" : "Take this post off the site?")) return;
    const { post: p } = await blogPost<{ post: FullPost }>(`/${id}/unpublish`);
    setPost((now) => (now ? { ...now, ...p, body: now.body } : p));
    await refreshSite();
    setMessage({ ok: true, text: "It's a draft again." });
  });

  const remove = () => act(async () => {
    if (!window.confirm("Delete this draft?")) return;
    if (inFlight.current) await inFlight.current;
    gone.current = true; dirty.current = false;
    try { await blogPost(`/${id}/delete`); } catch (e) { gone.current = false; throw e; }
    dropLocal(id);
    router.push("/admin/dashboard/blog");
  });

  const openVersions = () => act(async () => { setVersions((await blogGet<{ versions: Version[] }>(`/${id}/versions`)).versions); });
  const restore = (v: Version) => act(async () => {
    if (!(await flush())) return;
    const { post: p } = await blogPost<{ post: FullPost }>(`/${id}/restore`, { base: baseRef.current, versionId: v.id });
    show(p); setVersions(null); dropLocal(id);
    setMessage({ ok: true, text: p.liveSlug ? "Back as a draft. Readers see it when you Update." : "Back as a draft." });
  });

  const takeTheirs = () => act(async () => { dropLocal(id); await load(); });
  const keepMine = () => act(async () => {
    if (!stale) return;
    baseRef.current = stale.draftNumber; staleRef.current = false; dirty.current = true; setStale(null);
    await flush();
  });
  const useKept = () => { if (!kept) return; fieldsRef.current = kept; setFields(kept); setSeed((n) => n + 1); setKept(null); change({}); };

  const addCover = async (file: File | undefined) => {
    if (!file) return;
    setCoverBusy(true); setMessage(null);
    try { change({ coverId: (await uploadPhoto(file)).id }); }
    catch (e) { setMessage({ ok: false, text: e instanceof Error ? e.message : "The photo was not added." }); }
    finally { setCoverBusy(false); }
  };

  const saveWords: Record<Save, string> = { saved: "Saved", waiting: "Saving…", saving: "Saving…", failed: "Not saved. Trying again…", stale: "Not saved" };
  const changed = post.changed || (post.status !== "draft" && save !== "saved");
  const main = post.status === "live" ? "Update" : post.status === "scheduled" ? "Publish now" : "Publish";

  return (
    <div className="be-page">
      <div className="be-top">
        <button type="button" className="admin-btn-ghost" onClick={() => void flush().then(() => router.push("/admin/dashboard/blog"))}>‹ Posts</button>
        <span className={`admin-badge ${post.status === "live" ? "green" : post.status === "scheduled" ? "blue" : "gray"}`}>{post.status === "live" ? "Live" : post.status === "scheduled" ? "Scheduled" : "Draft"}</span>
        <span className={`be-save${save === "failed" || save === "stale" ? " bad" : ""}`} role="status">{saveWords[save]}</span>
        <div className="be-acts">
          <button type="button" className="admin-btn-ghost" onClick={() => setView(view === "write" ? "preview" : "write")}>{view === "write" ? "Preview" : "Back to writing"}</button>
          {post.status !== "live" ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setScheduling(scheduling === null ? toLagosInput(new Date(Date.now() + 3600_000)) : null)}>{post.status === "scheduled" ? "Change time" : "Schedule"}</button> : null}
          <button type="button" className="admin-btn-primary" disabled={busy || Boolean(stale) || (post.status === "live" && !changed)} onClick={() => void publish()}>{busy ? "…" : main}</button>
        </div>
      </div>

      {other ? <div className="be-note">{other} has this post open.</div> : null}
      {stale ? (
        <div className="be-note bad">
          <span>{stale.message}</span>
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => void takeTheirs()}>Load theirs</button>
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => void keepMine()}>Keep mine</button>
        </div>
      ) : null}
      {kept ? (
        <div className="be-note">
          <span>This computer has words that were never saved.</span>
          <button type="button" className="admin-btn-ghost" onClick={useKept}>Use them</button>
          <button type="button" className="admin-btn-ghost" onClick={() => { dropLocal(id); setKept(null); }}>Discard</button>
        </div>
      ) : null}
      {message ? (
        <div className={`be-note${message.ok ? " good" : " bad"}`} role="status">
          <span>{message.text}</span>
          {message.link ? (<><a href={message.link} target="_blank" rel="noreferrer">{message.link.replace(/^https?:\/\//, "")}</a><button type="button" className="admin-btn-ghost" onClick={() => void navigator.clipboard?.writeText(message.link!).catch(() => undefined)}>Copy link</button></>) : null}
        </div>
      ) : null}
      {scheduling !== null ? (
        <div className="be-note">
          <label>Goes live (Lagos time) <input type="datetime-local" value={scheduling} onChange={(e) => setScheduling(e.target.value)} /></label>
          <button type="button" className="admin-btn-primary" disabled={busy || !fromLagosInput(scheduling)} onClick={() => { const at = fromLagosInput(scheduling); if (at) void publish(at); }}>Schedule</button>
          <button type="button" className="admin-btn-ghost" onClick={() => setScheduling(null)}>Cancel</button>
        </div>
      ) : null}

      {view === "preview" ? <Preview fields={fields} publishedAt={post.publishedAt} siteUrl={siteUrl} /> : null}
      {/* Kept mounted behind the preview: undo and the writer's place stay. */}
      <div className="be-cols" hidden={view === "preview"}>
        <div className="be-main">
          <textarea className="be-title" value={fields.title} rows={1} maxLength={120} placeholder="Title" aria-label="Title" onChange={(e) => change({ title: e.target.value.replace(/\n/g, " ") })} />
          <BodyEditor body={fields.body} seed={seed} onChange={(body) => change({ body })} onError={(text) => setMessage({ ok: false, text })} />
        </div>
        <aside className="be-side">
          <Card title="Cover photo" padded>
            {fields.coverId ? (
              <div className="be-cover">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={blogImage(fields.coverId)} alt="" />
                <input value={fields.coverAlt} maxLength={200} placeholder="Describe the photo" aria-label="Describe the cover photo" onChange={(e) => change({ coverAlt: e.target.value })} />
                <button type="button" className="admin-btn-ghost" onClick={() => change({ coverId: null, coverAlt: "" })}>Remove</button>
              </div>
            ) : null}
            <label className="admin-btn-ghost be-file">{coverBusy ? "Adding…" : fields.coverId ? "Change" : "Add a photo"}<input type="file" accept="image/*" disabled={coverBusy} onChange={(e) => { void addCover(e.target.files?.[0]); e.target.value = ""; }} /></label>
          </Card>
          <Card title="Details" padded>
            <div className="be-form">
              <label>Category
                <select value={fields.category} onChange={(e) => change({ category: e.target.value })}>{BLOG_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
              </label>
              <label>Summary <span className="be-small">{fields.summary.length}/200</span>
                <textarea value={fields.summary} rows={3} maxLength={200} placeholder="Shown on Google and WhatsApp" onChange={(e) => change({ summary: e.target.value })} />
              </label>
              <label>Link name
                <input value={fields.slug} maxLength={80} onChange={(e) => { ownSlug.current = true; change({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") }); }} onBlur={(e) => change({ slug: slugFrom(e.target.value) || slugFrom(fields.title) })} />
                <span className="be-small">/blog/{fields.slug || "…"}</span>
              </label>
              {slugTaken ? <span className="be-bad">Another post has that link name.</span> : null}
              {post.liveSlug && fields.slug !== post.liveSlug ? <span className="be-small">The old link will lead here.</span> : null}
            </div>
          </Card>
          <Card title="Post" padded>
            <div className="be-form">
              {post.status === "live" && post.liveSlug ? <a className="admin-btn-ghost" href={`/blog/${post.liveSlug}`} target="_blank" rel="noreferrer">View live</a> : null}
              <button type="button" className="admin-btn-ghost" onClick={() => (versions ? setVersions(null) : void openVersions())}>{versions ? "Hide versions" : "Versions"}</button>
              {versions ? (
                <ul className="be-versions">
                  {versions.length === 0 ? <li className="be-small">None yet.</li> : versions.map((v) => (
                    <li key={v.id}>
                      <span>{lagosTime(v.createdAt)}<span className="be-small"> · {v.byName}{v.live ? " · Live" : v.published ? " · Published" : ""}</span></span>
                      <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => void restore(v)}>Use this</button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {post.status === "draft" ? <button type="button" className="admin-btn-danger" disabled={busy} onClick={() => void remove()}>Delete draft</button> : <button type="button" className="admin-btn-danger" disabled={busy} onClick={() => void unpublish()}>{post.status === "scheduled" ? "Cancel schedule" : "Unpublish"}</button>}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
