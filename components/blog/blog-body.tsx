import { Fragment, type ReactNode } from "react";
import { blogImage, blogVideo, type BlogNode } from "@/lib/blog";
import { safeHref } from "@/lib/blog-links";
import { WHATSAPP_URL } from "@/lib/landing-links";

/**
 * A post's blocks, drawn. The same list the server keeps (Wheelers-Backend blog/blog-body.ts): anything else draws
 * nothing, and words are only ever words, never HTML. Used by the live page and the admin's preview alike.
 */
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : undefined);

function Words({ node }: { node: BlogNode }): ReactNode {
  if (node.type === "hardBreak") return <br />;
  if (node.type !== "text") return null;
  let out: ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") out = <strong>{out}</strong>;
    else if (mark.type === "italic") out = <em>{out}</em>;
    else if (mark.type === "underline") out = <u>{out}</u>;
    else if (mark.type === "strike") out = <s>{out}</s>;
    else if (mark.type === "link") {
      const href = safeHref(mark.attrs?.href);
      if (href) out = /^https?:/.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{out}</a> : <a href={href}>{out}</a>;
    }
  }
  return out;
}

const inline = (nodes?: BlogNode[]) => (nodes ?? []).map((n, i) => <Fragment key={i}><Words node={n} /></Fragment>);

function Block({ node }: { node: BlogNode }): ReactNode {
  const a = node.attrs ?? {};
  switch (node.type) {
    case "paragraph": return node.content?.length ? <p>{inline(node.content)}</p> : null;
    case "heading": return a.level === 3 ? <h3>{inline(node.content)}</h3> : <h2>{inline(node.content)}</h2>;
    case "bulletList": return <ul><Blocks nodes={node.content} /></ul>;
    case "orderedList": return <ol><Blocks nodes={node.content} /></ol>;
    case "listItem": return <li><Blocks nodes={node.content} /></li>;
    case "blockquote": return <blockquote><Blocks nodes={node.content} /></blockquote>;
    case "horizontalRule": return <hr />;
    case "image": {
      const id = str(a.id);
      if (!/^[0-9a-f-]{36}$/.test(id)) return null;
      return (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={blogImage(id)} alt={str(a.alt)} width={num(a.width)} height={num(a.height)} loading="lazy" decoding="async" />
          {str(a.caption) ? <figcaption>{str(a.caption)}</figcaption> : null}
        </figure>
      );
    }
    case "video": {
      const id = str(a.id);
      if (!/^[0-9a-f-]{36}$/.test(id)) return null;
      return (
        <figure>
          <video src={blogVideo(id)} controls preload="metadata" playsInline />
          {str(a.caption) ? <figcaption>{str(a.caption)}</figcaption> : null}
        </figure>
      );
    }
    case "youtube": {
      const id = str(a.videoId);
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
      return (
        <div className="wb-video">
          <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      );
    }
    case "rideButton":
      return <p className="wb-ride"><a href={WHATSAPP_URL} className="wh-btn wh-btn-mono wh-btn-wa" target="_blank" rel="noopener noreferrer">{str(a.label) || "Ride with Wheelers"}</a></p>;
    default: return null;
  }
}

function Blocks({ nodes }: { nodes?: BlogNode[] }): ReactNode {
  return (nodes ?? []).map((n, i) => <Block key={i} node={n} />);
}

export function BlogBody({ body }: { body: BlogNode }) {
  return <div className="wb-body"><Blocks nodes={body.content} /></div>;
}
