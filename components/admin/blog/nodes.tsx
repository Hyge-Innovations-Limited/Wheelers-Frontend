"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { blogImage } from "@/lib/blog";

/** The blocks of our own: a photo we hold, a YouTube video, and the ride button. Nothing else is read from pasted HTML. */

const Remove = ({ onClick }: { onClick: () => void }) => <button type="button" className="be-remove" onClick={onClick} aria-label="Remove">✕</button>;

function PhotoView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={`be-block${selected ? " on" : ""}`} data-drag-handle>
      <Remove onClick={deleteNode} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={blogImage(String(node.attrs.id))} alt={String(node.attrs.alt ?? "")} />
      <div className="be-fields">
        <input value={String(node.attrs.alt ?? "")} maxLength={200} placeholder="Describe the photo" aria-label="Describe the photo" onChange={(e) => updateAttributes({ alt: e.target.value })} />
        <input value={String(node.attrs.caption ?? "")} maxLength={300} placeholder="Caption (optional)" aria-label="Caption" onChange={(e) => updateAttributes({ caption: e.target.value })} />
      </div>
    </NodeViewWrapper>
  );
}
function VideoView({ node, deleteNode, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={`be-block${selected ? " on" : ""}`} data-drag-handle>
      <Remove onClick={deleteNode} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${String(node.attrs.videoId)}/hqdefault.jpg`} alt="YouTube video" />
      <span className="be-tag">YouTube</span>
    </NodeViewWrapper>
  );
}
function RideView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={`be-block be-ride${selected ? " on" : ""}`} data-drag-handle>
      <Remove onClick={deleteNode} />
      <input value={String(node.attrs.label ?? "")} maxLength={60} aria-label="Button words" onChange={(e) => updateAttributes({ label: e.target.value })} />
      <span className="be-tag">Opens WhatsApp</span>
    </NodeViewWrapper>
  );
}

const ours = { group: "block", atom: true, draggable: true, selectable: true } as const;
const attr = (name: string, initial: unknown = "") => ({ default: initial, parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? initial, renderHTML: (a: Record<string, unknown>) => (a[name] == null || a[name] === "" ? {} : { [`data-${name}`]: a[name] }) });
const numberAttr = (name: string) => ({ ...attr(name, null), parseHTML: (el: HTMLElement) => Number(el.getAttribute(`data-${name}`)) || null });

export const Photo = Node.create({
  name: "image", ...ours,
  addAttributes() { return { id: attr("id"), alt: attr("alt"), caption: attr("caption"), width: numberAttr("width"), height: numberAttr("height") }; },
  parseHTML() { return [{ tag: "div[data-wb=image]" }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-wb": "image" })]; },
  addNodeView() { return ReactNodeViewRenderer(PhotoView); },
});
export const Video = Node.create({
  name: "youtube", ...ours,
  addAttributes() { return { videoId: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-video") ?? "", renderHTML: (a: Record<string, unknown>) => ({ "data-video": a.videoId }) } }; },
  parseHTML() { return [{ tag: "div[data-wb=youtube]" }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-wb": "youtube" })]; },
  addNodeView() { return ReactNodeViewRenderer(VideoView); },
});
export const RideButton = Node.create({
  name: "rideButton", ...ours,
  addAttributes() { return { label: attr("label", "Ride with Wheelers") }; },
  parseHTML() { return [{ tag: "div[data-wb=ride]" }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-wb": "ride" })]; },
  addNodeView() { return ReactNodeViewRenderer(RideView); },
});
