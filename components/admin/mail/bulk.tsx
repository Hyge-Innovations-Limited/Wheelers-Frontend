"use client";

import { useEffect, useMemo, useState } from "react";

import { adminJson } from "@/lib/admin-api";
import { useAdminData } from "@/components/admin/use-admin-data";
import { EmptyState, ErrorState, Spinner } from "@/components/admin/ui";
import { longWhen, mailPost, shortWhen, type BoxId, type BulkCounts, type BulkFilter, type BulkPeople, type BulkPersonRow, type BulkPreview, type BulkSelection, type BulkSend, type BulkShow, type PickPerson } from "./api";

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

/** The Many tab, left side: the sends, newest first; one opened, its people with filters and a search. */
export function ManyList({ box, sendId, personId, onSend, onPerson, onNote }: {
  box: BoxId; sendId: string | null; personId: string | null;
  onSend: (id: string | null) => void; onPerson: (id: string) => void; onNote: (text: string, bad?: boolean) => void;
}) {
  const sends = useAdminData<{ sends: BulkSend[] }>(`/admin/mail/${box}/bulk`, [], { refreshMs: 10_000 });
  const send = sendId ? sends.data?.sends.find((s) => s.id === sendId) ?? null : null;
  if (sendId) {
    if (!sends.data) return sends.error ? <ErrorState error={sends.error} onRetry={sends.refresh} /> : <Spinner label="Loading" />;
    if (!send) return <div className="ml-many-head"><button type="button" className="admin-btn-ghost" onClick={() => onSend(null)}>All sends</button><div className="ml-hint">That send is not here any more.</div></div>;
    return <PeopleList key={send.id} box={box} send={send} personId={personId} onBack={() => onSend(null)} onPerson={onPerson} onNote={onNote} refreshSends={sends.refresh} />;
  }
  if (sends.error && !sends.data) return <ErrorState error={sends.error} onRetry={sends.refresh} />;
  if (!sends.data) return <Spinner label="Loading" />;
  if (sends.data.sends.length === 0) return <EmptyState>Nothing sent to many yet.</EmptyState>;
  return (
    <>
      {sends.data.sends.map((s) => (
        <button key={s.id} type="button" className="ml-row" onClick={() => onSend(s.id)}>
          <div className="ml-row-top">
            <span className="ml-who">{s.subject}</span>
            <span className="ml-when">{shortWhen(s.createdAt)}</span>
          </div>
          <div className="ml-subject"><StatusBadge s={s} /> {plural(s.total, "person", "people")}</div>
          <div className="ml-preview">{figures(s)}</div>
        </button>
      ))}
    </>
  );
}

const STATUS: Record<BulkSend["status"], [string, string]> = { SENDING: ["Sending", "orange"], DONE: ["Done", "green"], STOPPED: ["Stopped", "gray"] };
function StatusBadge({ s }: { s: BulkSend }) {
  const [label, tone] = STATUS[s.status];
  return <span className={`admin-badge ${tone}`}>{label}</span>;
}
const figures = (s: BulkSend) => [
  `${s.sent.toLocaleString("en")} sent`,
  ...(s.tracked ? [`${(s.opened ?? 0).toLocaleString("en")} opened`, `${(s.clicked ?? 0).toLocaleString("en")} tapped`] : []),
  ...(s.failed ? [`${s.failed.toLocaleString("en")} failed`] : []),
].join(" · ");

const TABS: Array<[BulkShow, string, keyof BulkCounts, boolean]> = [
  ["all", "All", "all", false], ["opened", "Opened", "opened", true], ["clicked", "Tapped", "clicked", true], ["not_opened", "Not opened", "notOpened", true], ["failed", "Failed", "failed", false],
];

function PeopleList({ box, send, personId, onBack, onPerson, onNote, refreshSends }: {
  box: BoxId; send: BulkSend; personId: string | null; onBack: () => void; onPerson: (id: string) => void;
  onNote: (text: string, bad?: boolean) => void; refreshSends: () => void;
}) {
  const [show, setShow] = useState<BulkShow>("all");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    const next = typed.trim();
    if (next === q) return;
    const t = setTimeout(() => setQ(next), 300);
    return () => clearTimeout(t);
  }, [typed, q]);
  const { data, error, refresh } = useAdminData<BulkPeople>(`/admin/mail/${box}/bulk/${send.id}/people?show=${show}&q=${encodeURIComponent(q)}`, [], { refreshMs: send.status === "SENDING" ? 10_000 : 30_000 });
  const stop = async () => {
    try { await mailPost(`/${box}/bulk/${send.id}/stop`, {}); onNote("Stopped. Nobody else gets it."); } catch (e) { onNote(e instanceof Error ? e.message : "That did not work.", true); }
    setStopping(false); refreshSends(); refresh();
  };
  const counts = data?.counts;
  const tabs = TABS.filter(([, , , tracked]) => !tracked || send.tracked);
  return (
    <>
      <div className="ml-many-head">
        <button type="button" className="admin-btn-ghost" onClick={onBack}>All sends</button>
        <div className="ml-subject"><strong>{send.subject}</strong></div>
        <div className="ml-hint"><StatusBadge s={send} /> {longWhen(send.createdAt)} · by {send.byName}</div>
        <div className="ml-bar" aria-hidden><span style={{ width: `${send.total ? Math.round(((send.sent + send.failed) / send.total) * 100) : 0}%` }} /></div>
        {send.pausedReason && send.status === "SENDING" ? <div className="ml-hint ml-bad">{send.pausedReason}</div> : null}
        {send.status === "SENDING" ? (
          <div className="ml-pick-row">
            {stopping
              ? <><button type="button" className="admin-btn-ghost" onClick={() => void stop()}>Yes, stop it</button><button type="button" className="ml-link" onClick={() => setStopping(false)}>Keep sending</button></>
              : <button type="button" className="ml-link" onClick={() => setStopping(true)}>Stop sending</button>}
          </div>
        ) : null}
        <div className="ml-tabs" role="group" aria-label="Show">
          {tabs.map(([key, label, count]) => (
            <button key={key} type="button" className={`admin-range-tab${show === key ? " active" : ""}`} onClick={() => setShow(key)}>
              {label}{counts ? ` ${counts[count].toLocaleString("en")}` : ""}
            </button>
          ))}
        </div>
        <input className="ml-search ml-search-full" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search name or email" aria-label="Search people" />
      </div>
      {error && !data ? <ErrorState error={error} onRetry={refresh} /> : null}
      {!data && !error ? <Spinner label="Loading" /> : null}
      {data && data.people.length === 0 ? <EmptyState>{q ? "Nobody matches." : "Nobody here."}</EmptyState> : null}
      {data?.people.map((p) => (
        <button key={p.id} type="button" className={`ml-row${personId === p.id ? " on" : ""}`} onClick={() => onPerson(p.id)}>
          <div className="ml-row-top">
            <span className="ml-who">{p.name || p.email}</span>
            <span className={`ml-when${p.status === "FAILED" ? " ml-bad" : ""}`}>{personStatus(p, send.tracked, true)}</span>
          </div>
          {p.name ? <div className="ml-preview">{p.email}</div> : null}
        </button>
      ))}
      {data && data.people.length >= 1000 ? <div className="ml-pages"><span>The first 1,000. Search to find someone.</span></div> : null}
    </>
  );
}

/** What happened with one person's copy, short (a list row) or in full. */
export function personStatus(p: BulkPersonRow, tracked: boolean | undefined, short = false): string {
  const at = short ? shortWhen : longWhen;
  if (p.status === "FAILED") return short ? "Failed" : `Failed: ${p.error ?? "it could not be sent."}`;
  if (p.status !== "SENT") return "Not sent yet";
  if (!tracked) return short ? "Sent" : `Sent ${longWhen(p.sentAt)}`;
  if (p.clickedAt) return `Tapped ${at(p.clickedAt)}`;
  if (p.openedAt) return `Opened ${at(p.openedAt)}${!short && p.openCount > 1 ? ` · ${p.openCount} times` : ""}`;
  return "Not opened";
}
