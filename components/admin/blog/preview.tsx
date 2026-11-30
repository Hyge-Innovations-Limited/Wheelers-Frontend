"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BlogFrame, PostArticle } from "@/components/blog/views";
import { blogImage, type BlogNode } from "@/lib/blog";
import { blogFont } from "@/lib/blog-font";
import "../../../styles/landing.css";
import "../../../styles/blog.css";
import type { Fields } from "./api";

/**
 * The post exactly as it will be: the site's own parts drawn into a blank frame with the page's styles, so a phone's
 * width is a phone's width. (The site refuses to be framed by address, its own pages too, so nothing is loaded.)
 */
function Frame({ width, children }: { width: number; children: React.ReactNode }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // A computer's page is a computer's width, drawn smaller to fit.
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const box = stage.current;
    if (!box) return;
    const watch = new ResizeObserver(() => setScale(Math.min(1, box.clientWidth / width)));
    watch.observe(box);
    return () => watch.disconnect();
  }, [width]);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const doc = ref.current?.contentDocument;
    if (!doc) return;
    const copy = () => {
      doc.head.querySelectorAll("[data-copied]").forEach((el) => el.remove());
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => {
        const made = el.cloneNode(true) as HTMLElement;
        if (made instanceof HTMLLinkElement) made.href = (el as HTMLLinkElement).href;
        made.setAttribute("data-copied", "");
        doc.head.appendChild(made);
      });
    };
    doc.documentElement.lang = "en";
    const base = doc.createElement("base");
    base.href = `${window.location.origin}/`;
    doc.head.appendChild(base);
    const view = doc.createElement("meta");
    view.name = "viewport";
    view.content = "width=device-width, initial-scale=1";
    doc.head.appendChild(view);
    // The wheel along the top follows the admin's own scrolling, not this page's.
    const still = doc.createElement("style");
    still.textContent = ".wh-steer-trail,.wh-steer-wheel{display:none!important}";
    doc.head.appendChild(still);
    copy();
    doc.body.style.margin = "0";
    const box = doc.createElement("div");
    doc.body.appendChild(box);
    // Links lead nowhere here.
    doc.addEventListener("click", (event) => { const el = event.target as Element | null; if (el?.closest?.("a")) event.preventDefault(); }, true);
    const made = setTimeout(() => setRoot(box), 0);
    const watch = new MutationObserver(copy);
    watch.observe(document.head, { childList: true });
    return () => { clearTimeout(made); watch.disconnect(); };
  }, []);
  return (
    <>
      <div ref={stage} className="be-fit">
        <iframe ref={ref} title="Preview" className="be-frame" style={{ width, height: `${78 / scale}vh`, transform: `scale(${scale})`, marginBottom: `${78 - 78 / scale}vh`, marginRight: (scale - 1) * width }} />
      </div>
      {root ? createPortal(children, root) : null}
    </>
  );
}

const words = (n: BlogNode): string => (n.type === "text" ? n.text ?? "" : (n.content ?? []).map(words).join(" "));

export function Preview({ fields, publishedAt, siteUrl }: { fields: Fields; publishedAt: string | null; siteUrl: string }) {
  const [on, setOn] = useState<"phone" | "desktop" | "links">("phone");
  const [now] = useState(() => new Date().toISOString());
  const body = fields.body;
  const text = words(body).replace(/\s+/g, " ").trim();
  const minutes = Math.max(1, Math.round(text.split(" ").filter(Boolean).length / 220));
  const summary = fields.summary.trim() || (text.length > 155 ? `${text.slice(0, 154)}…` : text);
  const slug = fields.slug || "your-post";
  const url = `${siteUrl}/blog/${slug}`;
  const host = siteUrl.replace(/^https?:\/\//, "");
  const title = fields.title || "Your title";
  return (
    <div className="be-preview">
      <div className="admin-range-tabs" role="group" aria-label="Preview as">
        {([["phone", "Phone"], ["desktop", "Desktop"], ["links", "Google & WhatsApp"]] as const).map(([key, label]) => (
          <button key={key} type="button" className={`admin-range-tab${on === key ? " active" : ""}`} onClick={() => setOn(key)}>{label}</button>
        ))}
      </div>
      {on === "links" ? (
        <div className="be-links">
          <div className="be-google">
            <span className="be-google-url">{host} › blog › {slug}</span>
            <span className="be-google-title">{title} | Wheelers</span>
            <span className="be-google-sum">{summary}</span>
          </div>
          <div className="be-wa">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {fields.coverId ? <img src={blogImage(fields.coverId)} alt="" /> : null}
            <strong>{title}</strong>
            <span>{summary}</span>
            <small>{host}</small>
          </div>
        </div>
      ) : (
        <div className="be-stage">
          <Frame key={on} width={on === "phone" ? 390 : 1280}>
            <div className={`wh ${blogFont.variable}`}>
              <BlogFrame>
                <PostArticle
                  post={{ title, category: fields.category, coverId: fields.coverId, coverAlt: fields.coverAlt, publishedAt: publishedAt ?? now, minutes, summary, body }}
                  related={[]}
                  url={url}
                />
              </BlogFrame>
            </div>
          </Frame>
        </div>
      )}
    </div>
  );
}
