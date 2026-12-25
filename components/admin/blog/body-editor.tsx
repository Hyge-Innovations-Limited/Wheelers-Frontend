"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import type { BlogNode } from "@/lib/blog";
import { safeHref, youtubeId } from "@/lib/blog-links";
import { uploadPhoto, uploadVideo, VIDEO_ACCEPT, VIDEO_TOO_MANY, VIDEOS_PER_POST, videoProblem } from "./api";
import { OwnVideo, Photo, RideButton, TOO_MANY_VIDEOS_EVENT, Video, videoCount } from "./nodes";

function Tool({ on, label, title, onClick, disabled }: { on?: boolean; label: React.ReactNode; title: string; onClick: () => void; disabled?: boolean }) {
  // mousedown keeps the writer's place in the text.
  return <button type="button" className={`be-tool${on ? " on" : ""}`} title={title} aria-label={title} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{label}</button>;
}

/** A block of ours, after what is selected (never in its place), with a line under it to go on writing. */
function insertBlock(editor: Editor, type: string, attrs: Record<string, unknown>) {
  const { selection, doc } = editor.state;
  let at = selection instanceof NodeSelection ? selection.to : selection.$to.after(1);
  // An empty line is used up, not left above it.
  const line = selection.empty && selection.$from.depth === 1 && selection.$from.parent.type.name === "paragraph" && selection.$from.parent.content.size === 0;
  const chain = editor.chain().focus();
  if (line) { at = selection.$from.before(1); chain.deleteRange({ from: at, to: selection.$from.after(1) }); }
  else if (at > doc.content.size) at = doc.content.size;
  chain.insertContentAt(at, [{ type, attrs }, { type: "paragraph" }]).setTextSelection(at + 2).run();
}

function Toolbar({ editor, onPhoto, busy, onVideo, sending }: { editor: Editor; onPhoto: () => void; busy: boolean; onVideo: () => void; sending: number | null }) {
  const [ask, setAsk] = useState<null | "link" | "video">(null);
  const [value, setValue] = useState("");
  const [bad, setBad] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }), b: e.isActive("bold"), i: e.isActive("italic"), u: e.isActive("underline"),
      ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), q: e.isActive("blockquote"), link: e.isActive("link"), undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  const open = (what: "link" | "video") => { setAsk(what); setBad(false); setValue(what === "link" ? String(editor.getAttributes("link").href ?? "") : ""); };
  const done = () => {
    if (ask === "link") {
      const typed = value.trim();
      if (!typed) { c().extendMarkRange("link").unsetLink().run(); setAsk(null); return; }
      const href = safeHref(/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(typed) ? `https://${typed}` : typed);
      if (!href) { setBad(true); return; }
      if (editor.state.selection.empty && !s.link) c().insertContent({ type: "text", text: typed, marks: [{ type: "link", attrs: { href } }] }).run();
      else c().extendMarkRange("link").setLink({ href }).run();
    } else {
      const id = youtubeId(value);
      if (!id) { setBad(true); return; }
      insertBlock(editor, "youtube", { videoId: id });
    }
    setAsk(null);
  };
  return (
    <div className="be-bar">
      <div className="be-tools" role="toolbar" aria-label="Format">
        <Tool on={s.h2} label="H2" title="Heading" onClick={() => c().toggleHeading({ level: 2 }).run()} />
        <Tool on={s.h3} label="H3" title="Small heading" onClick={() => c().toggleHeading({ level: 3 }).run()} />
        <Tool on={s.b} label={<b>B</b>} title="Bold" onClick={() => c().toggleBold().run()} />
        <Tool on={s.i} label={<i>I</i>} title="Italic" onClick={() => c().toggleItalic().run()} />
        <Tool on={s.u} label={<u>U</u>} title="Underline" onClick={() => c().toggleUnderline().run()} />
        <Tool on={s.ul} label="• List" title="Bullet list" onClick={() => c().toggleBulletList().run()} />
        <Tool on={s.ol} label="1. List" title="Numbered list" onClick={() => c().toggleOrderedList().run()} />
        <Tool on={s.q} label="Quote" title="Quote" onClick={() => c().toggleBlockquote().run()} />
        <Tool on={s.link} label="Link" title="Link" onClick={() => open("link")} />
        <Tool label={busy ? "Adding…" : "Photo"} title="Add a photo" disabled={busy} onClick={onPhoto} />
        <Tool label={sending === null ? "Video" : `Video ${sending}%`} title="Add a video (MP4, MOV or WebM, up to 100 MB, 2 a post)" disabled={sending !== null} onClick={onVideo} />
        <Tool label="YouTube" title="Add a YouTube video" onClick={() => open("video")} />
        <Tool label="Ride button" title="Add a Ride with Wheelers button" onClick={() => insertBlock(editor, "rideButton", { label: "Ride with Wheelers" })} />
        <Tool label="Line" title="Dividing line" onClick={() => c().setHorizontalRule().run()} />
        <Tool label="Undo" title="Undo" disabled={!s.undo} onClick={() => c().undo().run()} />
        <Tool label="Redo" title="Redo" disabled={!s.redo} onClick={() => c().redo().run()} />
      </div>
      {ask ? (
        <div className="be-ask">
          <input autoFocus value={value} placeholder={ask === "link" ? "https://…" : "YouTube link"} aria-label={ask === "link" ? "Link" : "YouTube link"}
            onChange={(e) => { setValue(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } if (e.key === "Escape") setAsk(null); }} />
          <button type="button" className="admin-btn-primary" onClick={done}>{ask === "link" && s.link && !value.trim() ? "Remove" : "Add"}</button>
          <button type="button" className="admin-btn-ghost" onClick={() => setAsk(null)}>Cancel</button>
          {bad ? <span className="be-bad">{ask === "link" ? "That isn't a link." : "That isn't a YouTube link."}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The post's words. `seed` changes when another version is loaded; typing never resets it. */
export function BodyEditor({ body, seed, onChange, onError }: { body: BlogNode; seed: number; onChange: (body: BlogNode) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  // A paste or copy that would make a third video is refused by the editor, which says so here.
  useEffect(() => {
    const tell = () => onError(VIDEO_TOO_MANY);
    window.addEventListener(TOO_MANY_VIDEOS_EVENT, tell);
    return () => window.removeEventListener(TOO_MANY_VIDEOS_EVENT, tell);
  }, [onError]);
  const changeRef = useRef(onChange);
  const addRef = useRef<(files: File[]) => void>(() => undefined);
  useEffect(() => { changeRef.current = onChange; }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https" } }),
      Placeholder.configure({ placeholder: "Write the post…" }),
      Photo, Video, RideButton,
      OwnVideo,
    ],
    content: body,
    editorProps: {
      attributes: { class: "be-words", "aria-label": "Post" },
      handlePaste: (_view, event) => {
        const photos = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!photos.length) return false;
        addRef.current(photos);
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        const photos = moved ? [] : [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!photos.length) return false;
        event.preventDefault();
        addRef.current(photos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => changeRef.current(e.getJSON() as BlogNode),
  });

  const add = async (files: File[]) => {
    if (!editor || !files.length) return;
    setBusy(true);
    try {
      for (const file of files.slice(0, 10)) {
        const image = await uploadPhoto(file);
        insertBlock(editor, "image", { ...image, alt: "", caption: "" });
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : "The photo was not added.");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { addRef.current = (files) => void add(files); });

  const pickVideo = () => {
    if (editor && videoCount(editor.state.doc) >= VIDEOS_PER_POST) { onError(VIDEO_TOO_MANY); return; }
    videoRef.current?.click();
  };
  const addVideo = async (file: File | undefined) => {
    if (!editor || !file) return;
    const problem = videoProblem(file);
    if (problem) { onError(problem); return; }
    if (videoCount(editor.state.doc) >= VIDEOS_PER_POST) { onError(VIDEO_TOO_MANY); return; }
    setSending(0);
    try {
      const { id } = await uploadVideo(file, setSending);
      insertBlock(editor, "video", { id, caption: "" });
    } catch (error) {
      onError(error instanceof Error ? error.message : "The video was not added.");
    } finally {
      setSending(null);
    }
  };

  const seen = useRef(seed);
  useEffect(() => {
    if (!editor || seen.current === seed) return;
    seen.current = seed;
    editor.commands.setContent(body, { emitUpdate: false });
  }, [editor, seed, body]);

  if (!editor) return <div className="be" />;
  return (
    <div className="be">
      <Toolbar editor={editor} busy={busy} onPhoto={() => fileRef.current?.click()} onVideo={pickVideo} sending={sending} />
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={videoRef} type="file" accept={VIDEO_ACCEPT} hidden onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ""; }} />
      <EditorContent editor={editor} />
    </div>
  );
}
