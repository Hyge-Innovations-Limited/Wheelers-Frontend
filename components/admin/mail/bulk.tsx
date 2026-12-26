"use client";

import { useEffect, useMemo, useState } from "react";

import { adminJson } from "@/lib/admin-api";
import { useAdminData } from "@/components/admin/use-admin-data";
import { longWhen, mailPost, type BoxId, type BulkFilter, type BulkPreview, type BulkSelection, type BulkPersonRow, type BulkSend, type PickPerson } from "./api";

/** Email to many people: a group from Users, people ticked one by one, a CSV. Each person gets their own copy. */

const GROUPS: Array<[string, string]> = [["", "Nobody"], ["all", "Everyone"], ["driver", "Drivers"], ["rider", "Riders"]];
const PAPERS: Array<[string, string]> = [["", "Any papers"], ["none", "Papers not sent"], ["waiting", "Papers waiting"], ["verified", "Verified"], ["sent_back", "Papers sent back"]];
const DEVICES: Array<[string, string]> = [["", "Any phone"], ["android", "Android"], ["ios", "iPhone"], ["computer", "Computer"]];
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export function BulkCompose({ box, address, onBack, onSent }: { box: BoxId; address: string; onBack: () => void; onSent: (total: number) => void }) {
  const [group, setGroup] = useState("");
  const [papers, setPapers] = useState("");
  const [device, setDevice] = useState("");
  const [joinedFrom, setJoinedFrom] = useState("");
  const [joinedTo, setJoinedTo] = useState("");
  const [picked, setPicked] = useState<PickPerson[]>([]);
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const selection = useMemo<BulkSelection>(() => {
    const filter: BulkFilter | null = group ? { role: group as BulkFilter["role"], ...(group === "driver" && papers ? { papers } : {}), ...(device ? { device } : {}), ...(joinedFrom ? { joinedFrom } : {}), ...(joinedTo ? { joinedTo } : {}) } : null;
    return { filter, picked: picked.map((p) => p.email), csv: csv?.text ?? null };
  }, [group, papers, device, joinedFrom, joinedTo, picked, csv]);
  const empty = !selection.filter && selection.picked.length === 0 && !selection.csv;

  // How many it reaches, worked out by the server as the choices change.
  useEffect(() => {
    if (empty) return;
    let gone = false;
    const t = setTimeout(() => {
      mailPost<BulkPreview>(`/${box}/bulk/people`, selection)
        .then((p) => { if (!gone) { setPreview(p); setPreviewError(null); } })
        .catch((e) => { if (!gone) { setPreview(null); setPreviewError(e instanceof Error ? e.message : "Could not count them."); } });
    }, 400);
    return () => { gone = true; clearTimeout(t); };
  }, [box, selection, empty]);
  const shown = empty ? null : preview;

  const readCsv = async (file: File | undefined) => {
    setFailed(null);
    if (!file) return;
    if (file.size > 1_000_000) { setFailed("That file is over 1 MB. Split it in two."); return; }
    setCsv({ name: file.name, text: await file.text() });
  };

  const send = async () => {
    if (!shown) return;
    setBusy(true); setFailed(null);
    try {
      const out = await mailPost<{ total: number }>(`/${box}/bulk`, { ...selection, subject, text, expected: shown.count });
      onSent(out.total);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "That did not work.");
      setConfirming(false);
      setBusy(false);
    }
  };

  const ready = Boolean(shown && shown.count > 0 && !shown.tooMany && subject.trim() && text.trim());

  return (
    <div className="ml-reply" style={{ borderTop: 0, paddingTop: 0 }}>
      <button type="button" className="admin-btn-ghost ml-back" onClick={onBack}>Back</button>
      <h2 className="ml-title">Email many people</h2>

      <div className="ml-field">From Users
        <div className="ml-pick-row">
          <select id="bulk-group" value={group} onChange={(e) => { setGroup(e.target.value); setConfirming(false); }} aria-label="Group">{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {group === "driver" ? <select id="bulk-papers" value={papers} onChange={(e) => setPapers(e.target.value)} aria-label="Papers">{PAPERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : null}
          {group ? <select id="bulk-device" value={device} onChange={(e) => setDevice(e.target.value)} aria-label="Phone">{DEVICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : null}
        </div>
        {group ? (
          <div className="ml-pick-row">
            <label className="ml-inline">Joined from <input id="bulk-from" type="date" value={joinedFrom} onChange={(e) => setJoinedFrom(e.target.value)} /></label>
            <label className="ml-inline">to <input id="bulk-to" type="date" value={joinedTo} onChange={(e) => setJoinedTo(e.target.value)} /></label>
          </div>
        ) : null}
      </div>

      <PeoplePicker picked={picked} onChange={(p) => { setPicked(p); setConfirming(false); }} />

      <div className="ml-field">A list (CSV)
        <div className="ml-pick-row">
          <input id="bulk-csv" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => { void readCsv(e.target.files?.[0]); e.target.value = ""; setConfirming(false); }} />
          {csv ? <span className="ml-chip">{csv.name}<button type="button" aria-label="Remove the list" onClick={() => setCsv(null)}>×</button></span> : null}
        </div>
        <span className="ml-hint">One person a line: email, and a name if you have it.</span>
      </div>

      <div className="ml-reach" role="status">
        {empty ? "Pick who it goes to." : previewError ? <span className="ml-bad">{previewError}</span> : !shown ? "Counting…" : (
          <>
            <strong>{plural(shown.count, "person", "people")}</strong>
            {shown.tooMany ? <span className="ml-bad"> That is over {shown.max.toLocaleString("en")}. Pick a smaller group.</span> : null}
            {shown.sample.length ? <div className="ml-hint">{shown.sample.slice(0, 6).map((p) => p.name || p.email).join(", ")}{shown.count > Math.min(6, shown.sample.length) ? ` and ${plural(shown.count - Math.min(6, shown.sample.length), "other", "others")}` : ""}</div> : null}
            {shown.skippedCount ? (
              <details className="ml-skipped"><summary>{plural(shown.skippedCount, "line", "lines")} left out</summary>
                <ul>{shown.skipped.map((x, i) => <li key={i}>{x.line ? `Line ${x.line}: ` : ""}{x.value} — {x.reason}</li>)}</ul>
              </details>
            ) : null}
          </>
        )}
      </div>

      <label className="ml-field">Subject<input id="bulk-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} /></label>
      <label className="ml-field">Message<textarea id="bulk-text" className="ml-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={20_000} placeholder={"Hi {name},\n\n"} /></label>
      <span className="ml-hint">{"{name}"} becomes each person&apos;s first name, or &quot;there&quot; when we don&apos;t know it.</span>
      {failed ? <div className="admin-login-error">{failed}</div> : null}
      <div className="ml-send-row">
        {confirming && shown ? (
          <>
            <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => void send()}>{busy ? "Starting…" : `Yes, send to ${plural(shown.count, "person", "people")}`}</button>
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setConfirming(false)}>Not yet</button>
          </>
        ) : (
          <>
            <button type="button" className="admin-btn-primary" disabled={!ready} onClick={() => setConfirming(true)}>{shown && shown.count ? `Send to ${plural(shown.count, "person", "people")}` : "Send"}</button>
            <button type="button" className="admin-btn-ghost" onClick={onBack}>Cancel</button>
          </>
        )}
        <span>From {address}</span>
      </div>
    </div>
  );
}

function PeoplePicker({ picked, onChange }: { picked: PickPerson[]; onChange: (p: PickPerson[]) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PickPerson[]>([]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let gone = false;
    const t = setTimeout(() => {
      adminJson<{ people: PickPerson[] }>(`/admin/mail/people?q=${encodeURIComponent(term)}`).then((r) => { if (!gone) setFound(r.people); }).catch(() => undefined);
    }, 300);
    return () => { gone = true; clearTimeout(t); };
  }, [q]);
  const have = new Set(picked.map((p) => p.email));
  const list = q.trim().length < 2 ? [] : found.filter((p) => !have.has(p.email));
  return (
    <div className="ml-field">People
      <input id="bulk-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name, phone or email" autoComplete="off" />
      {list.length ? (
        <div className="ml-found">
          {list.map((p) => (
            <button key={p.email} type="button" className="ml-found-row" onClick={() => onChange([...picked, p])}>
              <span>{p.name || p.email}</span><span className="ml-hint">{p.isDriver ? "Driver" : "Rider"} · {p.email}</span>
            </button>
          ))}
        </div>
      ) : null}
      {picked.length ? (
        <div className="ml-pick-row">
          {picked.map((p) => <span key={p.email} className="ml-chip">{p.name || p.email}<button type="button" aria-label={`Remove ${p.name || p.email}`} onClick={() => onChange(picked.filter((x) => x.email !== p.email))}>×</button></span>)}
        </div>
      ) : null}
    </div>
  );
}

/** Sends to many people, newest first, with how far each is. Shown in Sent. */
export function BulkSends({ box, onNote }: { box: BoxId; onNote: (text: string, bad?: boolean) => void }) {
  const { data, refresh } = useAdminData<{ sends: BulkSend[] }>(`/admin/mail/${box}/bulk`, [], { refreshMs: 10_000 });
  const [open, setOpen] = useState<string | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const failed = useAdminData<{ failed: Array<{ email: string; name: string | null; error: string | null }> }>(open ? `/admin/mail/${box}/bulk/${open}/failed` : null);
  if (!data || data.sends.length === 0) return null;
  const stop = async (id: string) => {
    try { await mailPost(`/${box}/bulk/${id}/stop`, {}); onNote("Stopped. Nobody else gets it."); } catch (e) { onNote(e instanceof Error ? e.message : "That did not work.", true); }
    setStopping(null); refresh();
  };
  return (
    <div className="ml-sends">
      <div className="ml-sends-head">Sent to many</div>
      {data.sends.map((s) => (
        <div key={s.id} className="ml-send">
          <div className="ml-send-top">
            <strong className="ml-subject">{s.subject}</strong>
            <span className="ml-when">{longWhen(s.createdAt)}</span>
          </div>
          <div className="ml-bar" aria-hidden><span style={{ width: `${s.total ? Math.round(((s.sent + s.failed) / s.total) * 100) : 0}%` }} /></div>
          <div className="ml-hint">
            {s.status === "SENDING" ? `Sending: ${s.sent.toLocaleString("en")} of ${s.total.toLocaleString("en")}` : s.status === "STOPPED" ? `Stopped: ${s.sent.toLocaleString("en")} of ${s.total.toLocaleString("en")} sent` : `Sent to ${s.sent.toLocaleString("en")} of ${s.total.toLocaleString("en")}`}
            {` · by ${s.byName}`}
          </div>
          {s.tracked && s.sent > 0 ? (
            <div className="ml-hint">
              <strong className="ml-num">{pct(s.opened ?? 0, s.sent)}</strong> opened ({(s.opened ?? 0).toLocaleString("en")}) · <strong className="ml-num">{pct(s.clicked ?? 0, s.sent)}</strong> tapped the button ({(s.clicked ?? 0).toLocaleString("en")})
            </div>
          ) : null}
          {s.pausedReason && s.status === "SENDING" ? <div className="ml-hint ml-bad">{s.pausedReason}</div> : null}
          <div className="ml-pick-row">
            {s.tracked && s.sent > 0 ? <button type="button" className="ml-link" onClick={() => setWho(who === s.id ? null : s.id)}>{who === s.id ? "Hide people" : "Who opened it"}</button> : null}
            {s.failed ? <button type="button" className="ml-link" onClick={() => setOpen(open === s.id ? null : s.id)}>{plural(s.failed, "failed", "failed")}</button> : null}
            {s.status === "SENDING" ? (stopping === s.id
              ? <><button type="button" className="admin-btn-ghost" onClick={() => void stop(s.id)}>Yes, stop it</button><button type="button" className="ml-link" onClick={() => setStopping(null)}>Keep sending</button></>
              : <button type="button" className="ml-link" onClick={() => setStopping(s.id)}>Stop</button>) : null}
          </div>
          {who === s.id ? <SendPeople box={box} sendId={s.id} /> : null}
          {open === s.id && failed.data ? <ul className="ml-failed">{failed.data.failed.map((f) => <li key={f.email}>{f.email} — {f.error ?? "Failed"}</li>)}</ul> : null}
        </div>
      ))}
    </div>
  );
}

const pct = (n: number, of: number) => `${of ? Math.round((n / of) * 100) : 0}%`;
const SHOW: Array<[string, string]> = [["opened", "Opened"], ["clicked", "Tapped"], ["not_opened", "Not opened"], ["all", "Everyone"]];

/** Who a tracked send reached and what they did: opened (a rough guide; iPhones load the picture by themselves), tapped. */
function SendPeople({ box, sendId }: { box: BoxId; sendId: string }) {
  const [show, setShow] = useState("opened");
  const { data, error } = useAdminData<{ people: BulkPersonRow[] }>(`/admin/mail/${box}/bulk/${sendId}/people?show=${show}`, [], { refreshMs: 30_000 });
  return (
    <div className="ml-people">
      <div className="admin-range-tabs" role="group" aria-label="Show">
        {SHOW.map(([k, l]) => <button key={k} type="button" className={`admin-range-tab${show === k ? " active" : ""}`} onClick={() => setShow(k)}>{l}</button>)}
      </div>
      {error && !data ? <div className="ml-hint ml-bad">Could not load them.</div> : null}
      {data && data.people.length === 0 ? <div className="ml-hint">Nobody yet.</div> : null}
      {data?.people.length ? (
        <ul className="ml-people-list">
          {data.people.map((p) => (
            <li key={p.email}>
              <span className="ml-people-who">
                {p.userId ? <a href={`/admin/dashboard/users/${p.userId}`} target="_blank" rel="noopener">{p.name || p.email}</a> : (p.name || p.email)}
                {p.name ? <span className="ml-hint"> {p.email}</span> : null}
              </span>
              <span className="ml-hint">
                {p.status === "FAILED" ? `Failed: ${p.error ?? ""}` : p.status !== "SENT" ? "Not sent yet" : p.clickedAt ? `Tapped ${longWhen(p.clickedAt)}` : p.openedAt ? `Opened ${longWhen(p.openedAt)}${p.openCount > 1 ? ` · ${p.openCount} times` : ""}` : "Not opened"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
