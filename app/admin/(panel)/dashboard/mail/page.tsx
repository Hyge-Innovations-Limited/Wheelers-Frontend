"use client";

import { useEffect, useState } from "react";

import { EmptyState, ErrorState, PageHeader, RefreshButton, Spinner } from "@/components/admin/ui";
import { useAdminData } from "@/components/admin/use-admin-data";
import {
  downloadFile, fileSize, fullWho, longWhen, mailPost, safeHtml, shortWhen, who,
  type BoxId, type Boxes, type BulkPerson, type BulkSend, type Message, type Person, type Thread, type ThreadList, type View,
} from "@/components/admin/mail/api";
import { BulkCompose, ManyList, personStatus } from "@/components/admin/mail/bulk";
import { adminMay, useAdminSession } from "@/lib/admin-session";
import "../../../../../styles/mail-admin.css";

/** support@ and hello@: read, reply, write. Owners, and admins an owner gave Mail on Team. */
const FOLDERS: Array<[View, string]> = [["inbox", "Inbox"], ["sent", "Sent"], ["many", "Many"], ["junk", "Junk"], ["trash", "Trash"]];

export default function MailPage() {
  const { admin } = useAdminSession();
  const allowed = adminMay(admin, "mail");
  const [box, setBox] = useState<BoxId | null>(null);
  const [folder, setFolder] = useState<View>("inbox");
  // Many: the send opened, and the person in it.
  const [manySend, setManySend] = useState<string | null>(null);
  const [manyPerson, setManyPerson] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [many, setMany] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => {
    const next = typed.trim();
    if (next === q) return;
    const t = setTimeout(() => { setQ(next); setFrom(0); setOpen(null); }, 300);
    return () => clearTimeout(t);
  }, [typed, q]);

  const boxes = useAdminData<Boxes>(allowed ? "/admin/mail" : null, [], { refreshMs: 30_000 });
  const current = boxes.data?.boxes.find((b) => b.id === box) ?? boxes.data?.boxes[0] ?? null;
  const listPath = current && !current.error && folder !== "many" ? `/admin/mail/${current.id}/threads?folder=${folder}&q=${encodeURIComponent(q)}&from=${from}` : null;
  const list = useAdminData<ThreadList>(listPath, [], { refreshMs: 30_000 });
  const thread = useAdminData<Thread>(current && open ? `/admin/mail/${current.id}/threads/${encodeURIComponent(open)}` : null);

  // Opened: read.
  useEffect(() => {
    if (!current || !thread.data || thread.data.threadId !== open) return;
    if (!thread.data.messages.some((m) => !m.seen && !m.mine)) return;
    mailPost(`/${current.id}/threads/${encodeURIComponent(open)}/read`, { read: true }).then(() => { list.refresh(); boxes.refresh(); }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data, open]);

  if (!allowed) return null;
  if (boxes.error && !boxes.data) return (<><PageHeader title="Mail" /><ErrorState error={boxes.error} onRetry={boxes.refresh} /></>);
  if (!boxes.data) return (<><PageHeader title="Mail" /><Spinner label="Loading mail" /></>);
  if (!boxes.data.connected || !current) return (<><PageHeader title="Mail" /><EmptyState>Mail is not connected on this server yet.</EmptyState></>);

  const done = (text: string) => { setNote({ text }); list.refresh(); boxes.refresh(); };
  const act = async (path: string, body: unknown, after: string, close = true) => {
    setNote(null);
    try {
      await mailPost(`/${current.id}/threads/${encodeURIComponent(open ?? "")}${path}`, body);
      if (close) setOpen(null);
      done(after);
      if (!close) thread.refresh();
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "That did not work.", bad: true });
    }
  };

  const last = list.data ? Math.min(list.data.total, list.data.from + list.data.threads.length) : 0;
  const reading = composing || (folder === "many" ? Boolean(manyPerson) : Boolean(open));

  return (
    <>
      <PageHeader
        title="Mail"
        actions={<><RefreshButton onClick={() => { boxes.refresh(); if (folder !== "many") list.refresh(); if (open) thread.refresh(); }} busy={list.loading} /><button type="button" className="admin-btn-primary" disabled={!boxes.data.canSend} onClick={() => { setOpen(null); setComposing(true); setNote(null); }}>Write</button></>}
      />
      {note ? <div className={`ml-note${note.bad ? " bad" : ""}`} role="status">{note.text}</div> : null}
      <div className="ml-head">
        <div className="admin-range-tabs" role="group" aria-label="Mailbox">
          {boxes.data.boxes.map((b) => (
            <button key={b.id} type="button" className={`admin-range-tab${current.id === b.id ? " active" : ""}`} onClick={() => { setBox(b.id); setFrom(0); setOpen(null); setComposing(false); setManySend(null); setManyPerson(null); }}>{b.address}{b.unread ? ` ${b.unread}` : ""}</button>
          ))}
        </div>
        <div className="admin-range-tabs" role="group" aria-label="Folder">
          {FOLDERS.map(([key, label]) => (
            <button key={key} type="button" className={`admin-range-tab${folder === key ? " active" : ""}`} onClick={() => { setFolder(key); setFrom(0); setOpen(null); setComposing(false); setManySend(null); setManyPerson(null); }}>{label}</button>
          ))}
        </div>
        {folder === "many" ? null : <input className="ml-search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search" aria-label="Search mail" />}
      </div>

      {current.error ? <div className="ml-note bad">{current.error}</div> : (
        <div className={`ml-cols${reading ? " reading" : ""}`}>
          <div className="ml-list">
            {folder === "many" ? (
              <ManyList key={current.id} box={current.id} sendId={manySend} personId={manyPerson}
                onSend={(id) => { setManySend(id); setManyPerson(null); setComposing(false); }}
                onPerson={(id) => { setManyPerson(id); setComposing(false); setNote(null); }}
                onNote={(text, bad) => setNote({ text, bad })} />
            ) : null}
            {folder !== "many" && list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refresh} /> : null}
            {!list.data && list.loading ? <Spinner label="Loading" /> : null}
            {list.data && list.data.threads.length === 0 ? <EmptyState>{q ? "Nothing matches." : "Nothing here."}</EmptyState> : null}
            {list.data?.threads.map((t) => (
              <button key={t.threadId} type="button" className={`ml-row${t.unread ? " unread" : ""}${open === t.threadId ? " on" : ""}`} onClick={() => { setOpen(t.threadId); setComposing(false); setNote(null); }}>
                <div className="ml-row-top">
                  <span className="ml-who">{folder === "sent" ? `To ${t.to.map(who).join(", ")}` : t.from.map(who).join(", ")}</span>
                  {t.count > 1 ? <span className="ml-count">{t.count}</span> : null}
                  {t.hasAttachment ? <svg className="ml-clip" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="Has a file"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9" /></svg> : null}
                  <span className="ml-when">{shortWhen(t.receivedAt)}</span>
                </div>
                <div className="ml-subject">{t.subject || "(no subject)"}</div>
                {t.preview ? <div className="ml-preview">{t.preview}</div> : null}
              </button>
            ))}
            {list.data && list.data.total > list.data.pageSize ? (
              <div className="ml-pages">
                <button type="button" className="admin-btn-ghost" disabled={from === 0} onClick={() => setFrom(Math.max(0, from - list.data!.pageSize))}>Newer</button>
                <span>{list.data.from + 1}–{last} of {list.data.total}</span>
                <button type="button" className="admin-btn-ghost" disabled={last >= list.data.total} onClick={() => setFrom(from + list.data!.pageSize)}>Older</button>
              </div>
            ) : null}
          </div>

          <div className="ml-read">
            {composing ? (
              <>
                <div className="admin-range-tabs ml-mode" role="group" aria-label="Write to">
                  <button type="button" className={`admin-range-tab${!many ? " active" : ""}`} onClick={() => setMany(false)}>One email</button>
                  <button type="button" className={`admin-range-tab${many ? " active" : ""}`} onClick={() => setMany(true)}>Many people</button>
                </div>
                {many ? (
                  <BulkCompose box={current.id} address={current.address} onBack={() => setComposing(false)} onSent={(total) => { setComposing(false); setFolder("many"); setManySend(null); setManyPerson(null); setFrom(0); done(`Sending to ${total.toLocaleString("en")} ${total === 1 ? "person" : "people"}. Follow it in Many.`); }} />
                ) : (
                  <Compose box={current.id} address={current.address} onBack={() => setComposing(false)} onSent={(to) => { setComposing(false); done(`Sent to ${to.join(", ")}.`); }} />
                )}
              </>
            ) : folder === "many" ? (
              <ManyRead key={`${current.id}|${manySend}|${manyPerson}`} box={current.id} address={current.address} canSend={boxes.data.canSend} sendId={manySend} personId={manyPerson}
                onBack={() => setManyPerson(null)} onNote={(text, bad) => setNote({ text, bad })} />
            ) : !open ? (
              <EmptyState>Pick a conversation.</EmptyState>
            ) : thread.error && !thread.data ? (
              <><button type="button" className="admin-btn-ghost ml-back" onClick={() => setOpen(null)}>Back</button><ErrorState error={thread.error} onRetry={thread.refresh} /></>
            ) : !thread.data || thread.data.threadId !== open ? (
              <Spinner label="Opening" />
            ) : (
              <>
                <button type="button" className="admin-btn-ghost ml-back" onClick={() => setOpen(null)}>Back</button>
                <h2 className="ml-title">{thread.data.subject || "(no subject)"}</h2>
                <div className="ml-acts">
                  {folder !== "sent" ? <button type="button" className="admin-btn-ghost" onClick={() => void act("/read", { read: false }, "Marked unread.")}>Mark unread</button> : null}
                  {folder === "inbox" ? <button type="button" className="admin-btn-ghost" onClick={() => void act("/move", { to: "junk" }, "Moved to Junk.")}>Junk</button> : null}
                  {folder === "junk" || folder === "trash" ? <button type="button" className="admin-btn-ghost" onClick={() => void act("/move", { to: "inbox" }, "Moved to the Inbox.")}>{folder === "junk" ? "Not junk" : "Restore"}</button> : null}
                  {folder === "inbox" || folder === "junk" ? <button type="button" className="admin-btn-ghost" onClick={() => void act("/move", { to: "trash" }, "Moved to Trash.")}>Delete</button> : null}
                </div>
                {thread.data.messages.map((m) => <MessageView key={m.id} box={current.id} m={m} onFail={(text) => setNote({ text, bad: true })} />)}
                {folder !== "trash" ? (
                  <Reply key={open} address={current.address} canSend={boxes.data.canSend} send={(text) => mailPost<{ to: Person[] }>(`/${current.id}/threads/${encodeURIComponent(open)}/reply`, { text })} onSent={(to) => { done(`Reply sent to ${to.join(", ")}.`); thread.refresh(); }} />
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function MessageView({ box, m, onFail }: { box: BoxId; m: Message; onFail: (text: string) => void }) {
  const [look, setLook] = useState(!m.text && Boolean(m.html));
  return (
    <div className="ml-msg">
      <div className="ml-msg-head">
        <strong>{m.from.map(fullWho).join(", ") || "Unknown"}</strong>
        {m.account ? (
          m.account.userId
            ? <a className={`admin-badge ${m.account.role === "driver" ? "blue" : "green"}`} href={`/admin/dashboard/users/${m.account.userId}`} target="_blank" rel="noopener">{m.account.role === "driver" ? "Driver" : "Rider"}{m.account.name ? ` · ${m.account.name}` : ""}</a>
            : <span className={`admin-badge ${m.account.role === "driver" ? "blue" : "green"}`}>{m.account.role === "driver" ? "Driver" : "Rider"}{m.account.name ? ` · ${m.account.name}` : ""}</span>
        ) : null}
        {m.mine ? <span className="admin-badge gray">{m.sentBy && m.sentBy !== "api-key" ? `Sent by ${m.sentBy}` : "Sent"}</span> : null}
        <span className="ml-when">{longWhen(m.date)}</span>
      </div>
      <div className="ml-msg-to">To {m.to.map(fullWho).join(", ") || "—"}{m.cc.length ? ` · Cc ${m.cc.map(fullWho).join(", ")}` : ""}</div>
      {look && m.html ? (
        <iframe className="ml-frame" title="Email" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={safeHtml(m.html)} />
      ) : (
        <div className="ml-body">{m.text ?? ""}</div>
      )}
      {m.text && m.html ? <button type="button" className="ml-link" onClick={() => setLook(!look)}>{look ? "Show as text" : "Show the email's own look"}</button> : null}
      {m.attachments.length ? (
        <div className="ml-files">
          {m.attachments.map((f) => (
            <button key={f.blobId} type="button" className="ml-file" onClick={() => downloadFile(box, f).catch((e) => onFail(e instanceof Error ? e.message : "Could not get that file."))}>{f.name} · {fileSize(f.size)}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Reply({ address, canSend, send, onSent, label = "Reply" }: { address: string; canSend: boolean; send: (text: string) => Promise<{ to: Person[] }>; onSent: (to: string[]) => void; label?: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!canSend) return <div className="ml-reply"><div className="ml-send-row">Sending is off on this server.</div></div>;
  const go = async () => {
    setBusy(true); setFailed(null);
    try {
      const { to } = await send(text);
      setText("");
      onSent(to.map(who));
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ml-reply">
      <textarea className="ml-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} maxLength={20_000} />
      {failed ? <div className="admin-login-error">{failed}</div> : null}
      <div className="ml-send-row">
        <button type="button" className="admin-btn-primary" disabled={busy || !text.trim()} onClick={() => void go()}>{busy ? "Sending…" : "Send reply"}</button>
        <span>From {address}</span>
      </div>
    </div>
  );
}

function Compose({ box, address, onBack, onSent }: { box: BoxId; address: string; onBack: () => void; onSent: (to: string[]) => void }) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setFailed(null);
    try {
      const out = await mailPost<{ to: Person[] }>(`/${box}/send`, { to, subject, text });
      onSent(out.to.map(who));
    } catch (err) {
      setFailed(err instanceof Error ? err.message : "That did not work.");
      setBusy(false);
    }
  };
  return (
    <form className="ml-reply" style={{ borderTop: 0, paddingTop: 0 }} onSubmit={(e) => void go(e)}>
      <button type="button" className="admin-btn-ghost ml-back" onClick={onBack}>Back</button>
      <h2 className="ml-title">New email</h2>
      <label className="ml-field">To<input id="mail-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@example.com" autoComplete="off" inputMode="email" /></label>
      <label className="ml-field">Subject<input id="mail-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} /></label>
      <label className="ml-field">Message<textarea id="mail-text" className="ml-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={20_000} /></label>
      {failed ? <div className="admin-login-error">{failed}</div> : null}
      <div className="ml-send-row">
        <button type="submit" className="admin-btn-primary" disabled={busy}>{busy ? "Sending…" : "Send"}</button>
        <button type="button" className="admin-btn-ghost" onClick={onBack}>Cancel</button>
        <span>From {address}</span>
      </div>
    </form>
  );
}

/**
 * The Many tab, right side. A send: the message as it was written. A person: what happened with their copy, the copy
 * as they got it (looking at it here counts nothing), their conversation with us, and a reply to them.
 */
function ManyRead({ box, address, canSend, sendId, personId, onBack, onNote }: {
  box: BoxId; address: string; canSend: boolean; sendId: string | null; personId: string | null;
  onBack: () => void; onNote: (text: string, bad?: boolean) => void;
}) {
  const sends = useAdminData<{ sends: BulkSend[] }>(sendId && !personId ? `/admin/mail/${box}/bulk` : null);
  const one = useAdminData<BulkPerson>(sendId && personId ? `/admin/mail/${box}/bulk/${sendId}/people/${personId}` : null);
  const threadId = one.data?.threadId ?? null;
  const thread = useAdminData<Thread>(threadId ? `/admin/mail/${box}/threads/${encodeURIComponent(threadId)}` : null);
  const [look, setLook] = useState(true);

  if (!sendId) return <EmptyState>Pick a send.</EmptyState>;
  if (!personId) {
    const s = sends.data?.sends.find((x) => x.id === sendId);
    if (!s) return sends.error ? <ErrorState error={sends.error} onRetry={sends.refresh} /> : <Spinner label="Opening" />;
    const pct = (n: number | null | undefined) => (s.sent ? `${Math.round(((n ?? 0) / s.sent) * 100)}%` : "0%");
    return (
      <>
        <h2 className="ml-title">{s.subject}</h2>
        <div className="ml-stats">
          <div><strong>{s.sent.toLocaleString("en")}</strong><span>of {s.total.toLocaleString("en")} sent</span></div>
          {s.tracked ? <div><strong>{pct(s.opened)}</strong><span>{(s.opened ?? 0).toLocaleString("en")} opened</span></div> : null}
          {s.tracked ? <div><strong>{pct(s.clicked)}</strong><span>{(s.clicked ?? 0).toLocaleString("en")} tapped</span></div> : null}
          <div><strong>{s.failed.toLocaleString("en")}</strong><span>failed</span></div>
        </div>
        {s.tracked ? <div className="ml-hint">Opens are a rough guide: some mail apps load the picture by themselves. Taps are exact.</div> : null}
      </>
    );
  }

  if (one.error && !one.data) return <><button type="button" className="admin-btn-ghost ml-back" onClick={onBack}>Back</button><ErrorState error={one.error} onRetry={one.refresh} /></>;
  if (!one.data) return <Spinner label="Opening" />;
  const { person: p, copy, tracked } = one.data;
  const theirs = (thread.data?.messages ?? []).filter((m) => !m.bulk);
  const sent = (to: string[]) => { onNote(`Sent to ${to.join(", ")}.`); one.refresh(); thread.refresh(); };
  return (
    <>
      <button type="button" className="admin-btn-ghost ml-back" onClick={onBack}>Back</button>
      <h2 className="ml-title">{p.name || p.email}</h2>
      <div className="ml-msg-to">
        {p.email}
        {p.userId ? <> · <a href={`/admin/dashboard/users/${p.userId}`} target="_blank" rel="noopener">Their account</a></> : null}
      </div>
      <div className={`ml-hint${p.status === "FAILED" ? " ml-bad" : ""}`} style={{ margin: "8px 0 4px" }}>{personStatus(p, tracked)}</div>
      {p.status === "SENT" && p.sentAt ? <div className="ml-hint">Sent {longWhen(p.sentAt)}{tracked && p.clickedAt && p.openedAt ? ` · opened ${longWhen(p.openedAt)}` : ""}</div> : null}

      <div className="ml-msg">
        <div className="ml-msg-head"><strong>The email they got</strong></div>
        <div className="ml-msg-to">{copy.subject}</div>
        {look ? (
          <iframe className="ml-frame ml-frame-short" title="The email they got" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={safeHtml(copy.html)} />
        ) : (
          <div className="ml-body">{copy.text}</div>
        )}
        <button type="button" className="ml-link" onClick={() => setLook(!look)}>{look ? "Show as text" : "Show the email's own look"}</button>
      </div>

      {threadId && !thread.data && !thread.error ? <Spinner label="Loading their replies" /> : null}
      {thread.error && !thread.data ? <ErrorState error={thread.error} onRetry={thread.refresh} /> : null}
      {theirs.map((m) => <MessageView key={m.id} box={box} m={m} onFail={(text) => onNote(text, true)} />)}

      {p.status === "FAILED" ? null : threadId ? (
        <Reply key={threadId} address={address} canSend={canSend} label={`Reply to ${p.name?.split(" ")[0] || p.email}`}
          send={(text) => mailPost<{ to: Person[] }>(`/${box}/threads/${encodeURIComponent(threadId)}/reply`, { text })} onSent={sent} />
      ) : (
        <Reply key={p.id} address={address} canSend={canSend} label={`Reply to ${p.name?.split(" ")[0] || p.email}`}
          send={(text) => mailPost<{ to: Person[] }>(`/${box}/send`, { to: p.email, subject: /^\s*re\s*:/i.test(copy.subject) ? copy.subject : `Re: ${copy.subject}`, text })} onSent={sent} />
      )}
    </>
  );
}
