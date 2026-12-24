"use client";

import { DocPeek } from "@/components/admin/doc-peek";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { adminFetch, getToken } from "@/lib/admin-api";
import { DriverChecksPanel } from "@/components/admin/driver-checks-panel";
import { DriverPapersPanel } from "@/components/admin/driver-papers-panel";
import { QUICK_REASONS, kycFieldLabel } from "@/lib/kyc-fields";
import { Marked, Seen } from "@/components/admin/seen-mark";
import { dateTime } from "@/lib/date-time";

interface FieldStatus {
  status: "approved" | "rejected";
  reason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

interface DriverDetail {
  driverId: string;
  userId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  kycStatus: string;
  /** When each step happened (Timi, 23 Dec 2026). Missing from an older server. */
  dates?: {
    joinedAt: string | null;
    startedAt: string | null;
    firstSubmittedAt: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    approvedAt: string | null;
  };
  /** Every round sent for review and what was decided, newest first. */
  reviews?: Array<{ submittedAt: string; reviewedAt: string | null; outcome: string; reviewedBy: string | null }>;
  submission: {
    status: string;
    submittedAt: string | null;
    ninSentAt?: string | null;
    licenceSentAt?: string | null;
    selfieSentAt?: string | null;
    /** Same order as vehicleImageUrls. */
    vehicleImageSentAt?: Array<string | null>;
    vehicleMake: string | null;
    vehicleModel: string | null;
    vehiclePlate: string | null;
    vehicleYear: number | null;
    ninImageUrl: string | null;
    licenceImageUrl: string | null;
    /** "application/pdf" when the licence is a PDF (older ones were saved as .jpg). */
    licenceFileType?: string | null;
    selfieUrl: string | null;
    /** How the selfie was taken: the phone's face check passed, skipped, not available; null from older apps. */
    selfieCheck?: "passed" | "skipped" | "unavailable" | null;
    vehicleImageUrls: string[];
    /** Where each photo was taken (front, back, side, boot), same order; empty from older apps. */
    vehicleImagePlaces?: string[];
    rejectionReason: string | null;
    rejectedFields: string[];
    /** Under review again after a fix: only these were resent; the rest was approved before. */
    resubmittedFields?: string[];
    previousRejectionReason?: string | null;
    fieldStatuses: Record<string, FieldStatus>;
  };
}

/** What the reviewer is told about how the selfie was taken. */
const SELFIE_CHECK: Record<string, { text: string; color: string; bg: string }> = {
  passed: { text: "Face check passed on the phone (looked straight, eyes, turned both ways)", color: "#0B7A55", bg: "#E3F8F0" },
  skipped: { text: "Taken without the face check: the driver was stuck and went on. Look closely.", color: "#B04A00", bg: "#FFE9D5" },
  unavailable: { text: "Taken without the face check: the app or phone could not run it. Look closely.", color: "#B04A00", bg: "#FFE9D5" },
  none: { text: "Taken on an older app, before the face check. Look closely.", color: "#786F68", bg: "#F3EEE6" },
};

// No NIN (Timi, 14 Dec 2026): drivers are not asked for it, so it is not reviewed or sent back.
// An older driver's NIN picture still shows under Documents.
const REVIEW_FIELDS = [
  { key: "licence", label: "Driver's Licence", imageKey: "licenceImageUrl", sentKey: "licenceSentAt" },
  { key: "selfie", label: "Selfie", imageKey: "selfieUrl", sentKey: "selfieSentAt" },
  { key: "vehicle", label: "Vehicle Details", imageKey: null, sentKey: null },
  { key: "vehiclePhotos", label: "Vehicle Photos", imageKey: null, sentKey: null },
];

/** "Sent 23 Dec 2026, 14:05" under a document; nothing when the time is not known. */
function SentLine({ at }: { at: string | null | undefined }) {
  if (!at) return null;
  return <p style={{ margin: "0 0 8px", fontSize: 13, color: "#786F68" }}>Sent {dateTime(at)}</p>;
}

/** The latest of some times, for "Vehicle Photos" (each photo can arrive at a different time). */
function latest(times: Array<string | null | undefined> | undefined): string | null {
  const ms = (times ?? []).map((t) => (t ? Date.parse(t) : NaN)).filter((n) => Number.isFinite(n));
  return ms.length ? new Date(Math.max(...ms)).toISOString() : null;
}

const OUTCOME: Record<string, string> = { APPROVED: "Approved", REJECTED: "Sent back" };

/** Joined, started, each round sent and decided: every step with its date and time. */
function DatesCard({ driver }: { driver: DriverDetail }) {
  const d = driver.dates;
  if (!d) return null;
  const rows: Array<[string, string | null | undefined]> = [
    ["Joined Wheelers", d.joinedAt],
    ["Started sending documents", d.startedAt],
    ["First sent for review", d.firstSubmittedAt],
  ];
  if (d.submittedAt && d.submittedAt !== d.firstSubmittedAt) rows.push(["Last sent for review", d.submittedAt]);
  if (d.approvedAt) rows.push(["Approved", d.approvedAt]);
  else if (d.reviewedAt && driver.submission.status === "REJECTED") rows.push(["Sent back to fix", d.reviewedAt]);
  const reviews = driver.reviews ?? [];
  return (
    <div className="admin-info-card">
      <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 700 }}>Dates</h3>
      {rows.map(([label, at]) => (
        <div key={label} className="admin-info-row">
          <span className="admin-info-label">{label}</span>
          <span style={{ whiteSpace: "nowrap" }}>{dateTime(at)}</span>
        </div>
      ))}
      {reviews.length > 1 ? (
        <details style={{ marginTop: 10, fontSize: 13 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Every review ({reviews.length})</summary>
          {reviews.map((r, i) => (
            <div key={i} className="admin-info-row">
              <span className="admin-info-label">Sent {dateTime(r.submittedAt)}</span>
              <span>
                {OUTCOME[r.outcome] ?? r.outcome}
                {r.reviewedAt ? ` ${dateTime(r.reviewedAt)}` : ""}
                {r.reviewedBy ? ` by ${r.reviewedBy}` : ""}
              </span>
            </div>
          ))}
        </details>
      ) : null}
    </div>
  );
}

/** A document as the driver sent it: a photo, or a PDF shown as a document. */
function DocumentView({ url, label, isPdf }: { url: string; label: string; isPdf: boolean }) {
  if (isPdf) {
    return (
      <div>
        <Marked>
          <iframe
            src={url}
            title={label}
            style={{ width: "100%", height: 420, border: "none", display: "block", background: "#f5ead8" }}
          />
        </Marked>
        <DocPeek url={url} label={label} isPdf>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            style={{ display: "inline-block", padding: "8px 12px", fontSize: 13, fontWeight: 700, color: "#0d0d0d" }}
          >
            Open PDF in a new tab
          </a>
        </DocPeek>
      </div>
    );
  }
  return (
    <DocPeek url={url} label={label}>
      <Marked>
        <img
          src={url}
          alt={label}
          style={{ width: "100%", maxHeight: 300, objectFit: "contain", display: "block", background: "#f5ead8", cursor: "zoom-in" }}
          onClick={() => window.open(url, "_blank")}
        />
      </Marked>
    </DocPeek>
  );
}

/** Sign-ups from 14 Dec 2026 send front, back and (optional) side, in that order; older ones sent 7 to 10, numbered. */
const CAR_PHOTO_NAMES = ["Front", "Back", "Side"];
/** From 21 Dec 2026 each photo says where it was taken; the open boot shows a CNG tank. */
const CAR_PLACE_NAMES: Record<string, string> = { front: "Front", back: "Back", side: "Side", boot: "Boot (CNG tank)" };
function vehiclePhotoName(i: number, count: number, places?: string[]): string {
  const place = places && places.length === count ? CAR_PLACE_NAMES[places[i]] : undefined;
  if (place) return place;
  return count <= CAR_PHOTO_NAMES.length ? CAR_PHOTO_NAMES[i] : `Vehicle photo ${i + 1}`;
}

function VehiclePhotoGrid({ urls, places, sentAt }: { urls: string[]; places?: string[]; sentAt?: Array<string | null> }) {
  const named = urls.length <= CAR_PHOTO_NAMES.length || (places?.length ?? 0) === urls.length;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8, marginTop: 12 }}>
      {urls.map((url, i) => (
        <div key={i} style={{ border: "2px solid #E8DDD3", borderRadius: 8, overflow: "hidden" }}>
          {named ? (
            <p style={{ margin: 0, padding: "6px 8px", fontSize: 13, fontWeight: 700, color: "#0D0D0D", background: "#F5F2ED" }}>{vehiclePhotoName(i, urls.length, places)}</p>
          ) : null}
          <DocPeek url={url} label={vehiclePhotoName(i, urls.length, places)}>
            <Marked>
              <img
                src={url}
                alt={vehiclePhotoName(i, urls.length, places)}
                style={{ width: "100%", height: 120, objectFit: "cover", display: "block", cursor: "zoom-in" }}
                onClick={() => window.open(url, "_blank")}
              />
            </Marked>
          </DocPeek>
          {sentAt?.[i] ? (
            <p style={{ margin: 0, padding: "4px 8px", fontSize: 12, color: "#786F68" }}>Sent {dateTime(sentAt[i])}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

async function errorText(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  return (body && typeof body.error === "string" && body.error) || fallback;
}

export default function DriverReviewPage() {
  const params = useParams();
  const router = useRouter();
  const driverId = params.driverId as string;

  const [driver, setDriver] = useState<DriverDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [showRejectInput, setShowRejectInput] = useState<string | null>(null);
  const [finalLoading, setFinalLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    fetchDriver();
  }, [driverId]);

  async function fetchDriver() {
    setLoading(true);
    try {
      const res = await adminFetch(`/admin/drivers/${driverId}`);
      if (res.ok) {
        setDriver(await res.json());
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function handleFieldApprove(field: string) {
    setActionLoading(field);
    try {
      const res = await adminFetch(`/admin/drivers/${driverId}/field-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, status: "approved" }),
      });
      setActionError(res.ok ? null : await errorText(res, "Could not save that decision."));
      if (res.ok) {
        const data = await res.json();
        setDriver((prev) =>
          prev
            ? {
                ...prev,
                submission: {
                  ...prev.submission,
                  fieldStatuses: data.fieldStatuses,
                },
              }
            : prev
        );
      }
    } finally {
      setActionLoading(null);
    }
  }

  async function handleFieldReject(field: string) {
    const reason = rejectReasons[field]?.trim();
    if (!reason) return;
    setActionLoading(field);
    try {
      const res = await adminFetch(`/admin/drivers/${driverId}/field-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, status: "rejected", reason }),
      });
      setActionError(res.ok ? null : await errorText(res, "Could not save that decision."));
      if (res.ok) {
        const data = await res.json();
        setDriver((prev) =>
          prev
            ? {
                ...prev,
                submission: {
                  ...prev.submission,
                  fieldStatuses: data.fieldStatuses,
                },
              }
            : prev
        );
        setShowRejectInput(null);
        setRejectReasons((prev) => ({ ...prev, [field]: "" }));
      }
    } finally {
      setActionLoading(null);
    }
  }

  async function handleFinalApprove() {
    setFinalLoading(true);
    try {
      const res = await adminFetch(`/admin/drivers/${driverId}/approve`, {
        method: "POST",
      });
      // Only leave when it worked: a failed approval used to look like a success.
      if (!res.ok) {
        setActionError(await errorText(res, "Could not approve this driver."));
        return;
      }
      router.push("/admin/dashboard/drivers");
    } finally {
      setFinalLoading(false);
    }
  }

  async function handleFinalReject() {
    if (!driver) return;
    setFinalLoading(true);
    const fs = driver.submission.fieldStatuses;
    const rejectedFields = Object.entries(fs)
      .filter(([, v]) => v.status === "rejected")
      .map(([k]) => k);
    // The server writes the driver's message from each item's reason; this is its fallback.
    const reasons = Object.entries(fs)
      .filter(([, v]) => v.status === "rejected" && v.reason)
      .map(([k, v]) => `${kycFieldLabel(k)}: ${v.reason}`)
      .join(". ");

    try {
      const res = await adminFetch(`/admin/drivers/${driverId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reasons || "Documents did not pass review",
          rejectedFields,
        }),
      });
      if (!res.ok) {
        setActionError(await errorText(res, "Could not send this back to the driver."));
        return;
      }
      router.push("/admin/dashboard/drivers");
    } finally {
      setFinalLoading(false);
    }
  }

  if (loading) return <div className="admin-loading">Loading driver...</div>;
  if (!driver) {
    return (
      <div className="admin-empty">
        Nothing to review. This person has not sent any documents yet, or the link is to a driver who no longer exists. A driver who has sent nothing cannot go online.
      </div>
    );
  }

  const sub = driver.submission;
  const fs = sub.fieldStatuses || {};
  const resubmitted = sub.resubmittedFields ?? [];
  const licenceIsPdf = sub.licenceFileType === "application/pdf";

  // Check review progress
  const allFieldsReviewed = REVIEW_FIELDS.every((f) => fs[f.key]);
  const hasRejections = Object.values(fs).some((v) => v.status === "rejected");
  const allApproved = allFieldsReviewed && !hasRejections;

  function getFieldBadge(field: string) {
    const s = fs[field];
    if (!s) {
      return resubmitted.includes(field) ? <span className="admin-badge blue">Resubmitted</span> : null;
    }
    if (s.status === "approved") {
      // Kept from the last review: the driver only resent the other items.
      const before = resubmitted.length > 0 && !resubmitted.includes(field);
      return <span className="admin-badge green">{before ? "Approved before" : "Approved"}</span>;
    }
    return <span className="admin-badge red">Rejected</span>;
  }

  function getImageUrl(field: typeof REVIEW_FIELDS[number]): string | null {
    if (!field.imageKey) return null;
    return (sub as Record<string, unknown>)[field.imageKey] as string | null;
  }

  return (
    <div>
      <button
        onClick={() => router.push("/admin/dashboard/drivers")}
        className="admin-back-btn"
      >
        ← Back to drivers
      </button>

      <div className="admin-page-header">
        <h1>Driver Review</h1>
        <p>
          {driver.name || "Unknown"} —{" "}
          {driver.phone || driver.email ? <Seen>{driver.phone || driver.email}</Seen> : "No contact"}
        </p>
      </div>

      {/* Driver info summary */}
      <div className="admin-info-card">
        <div className="admin-info-row">
          <span className="admin-info-label">Name</span>
          <span>{driver.name || "—"}</span>
        </div>
        <div className="admin-info-row">
          <span className="admin-info-label">Phone</span>
          <span>{driver.phone ? <Seen>{driver.phone}</Seen> : "—"}</span>
        </div>
        <div className="admin-info-row">
          <span className="admin-info-label">Email</span>
          <span>{driver.email ? <Seen>{driver.email}</Seen> : "—"}</span>
        </div>
        <div className="admin-info-row">
          <span className="admin-info-label">Vehicle</span>
          <span>
            {sub.vehicleMake} {sub.vehicleModel}{" "}
            {sub.vehicleYear ? `(${sub.vehicleYear})` : ""}{" "}
            {sub.vehiclePlate ? `— ${sub.vehiclePlate}` : ""}
          </span>
        </div>
        <div className="admin-info-row">
          <span className="admin-info-label">Overall Status</span>
          <span
            className={`admin-badge ${
              sub.status === "SUBMITTED"
                ? "orange"
                : sub.status === "APPROVED"
                ? "green"
                : sub.status === "REJECTED"
                ? "red"
                : "gray"
            }`}
          >
            {sub.status}
          </span>
        </div>
      </div>

      <DatesCard driver={driver} />

      {actionError && (
        <div className="admin-info-card" style={{ borderColor: "#FF3333", background: "#FFF0F0", color: "#B00020", marginBottom: 16 }}>
          {actionError}
        </div>
      )}

      {sub.status === "SUBMITTED" && resubmitted.length > 0 && (
        <div className="admin-info-card" style={{ borderColor: "#3366FF", background: "#F3F7FF", marginBottom: 16 }}>
          <strong>Resubmitted after a fix:</strong> {resubmitted.map(kycFieldLabel).join(", ")}.
          {sub.previousRejectionReason && (
            <div style={{ marginTop: 6, fontSize: 13, color: "#786F68" }}>
              Last time: {sub.previousRejectionReason}
            </div>
          )}
          <div style={{ marginTop: 6, fontSize: 13, color: "#786F68" }}>
            Everything else was approved before; only the resent items need a decision.
          </div>
        </div>
      )}

      {/* Quick overall actions */}
      {sub.status === "SUBMITTED" && (
        <>
          <div
            style={{
              display: "flex",
              gap: 12,
              marginBottom: 24,
            }}
          >
            <button
              onClick={handleFinalApprove}
              disabled={finalLoading}
              className="admin-btn-approve"
            >
              {finalLoading ? "Processing..." : "Approve All"}
            </button>
            <button
              onClick={() => {
                // Scroll to field review section so they can pick what to reject
                document
                  .getElementById("field-review-section")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="admin-btn-reject"
            >
              Reject Specific Fields
            </button>
          </div>

          <div id="field-review-section" className="admin-page-header" style={{ marginTop: 8 }}>
            <h1 style={{ fontSize: 18 }}>Review Documents</h1>
            <p>Or review each document individually below</p>
          </div>

          {REVIEW_FIELDS.map((field) => {
            const imageUrl = getImageUrl(field);
            const reviewed = !!fs[field.key];
            const isRejected =
              fs[field.key]?.status === "rejected";

            return (
              <div
                key={field.key}
                className="admin-info-card"
                style={{
                  marginBottom: 16,
                  borderColor: reviewed
                    ? isRejected
                      ? "#FF3333"
                      : "#00C48C"
                    : undefined,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <h3
                    style={{
                      margin: 0,
                      fontSize: 15,
                      fontWeight: 700,
                    }}
                  >
                    {field.label}
                  </h3>
                  {getFieldBadge(field.key)}
                </div>

                <SentLine
                  at={field.sentKey
                    ? ((sub as Record<string, unknown>)[field.sentKey] as string | null | undefined)
                    : field.key === "vehiclePhotos"
                      ? latest(sub.vehicleImageSentAt)
                      : sub.submittedAt}
                />

                {/* Show image if it's a document field */}
                {imageUrl && (
                  <div
                    style={{
                      border: "2px solid #E8DDD3",
                      borderRadius: 10,
                      overflow: "hidden",
                      marginBottom: 12,
                    }}
                  >
                    <DocumentView url={imageUrl} label={field.label} isPdf={field.key === "licence" && licenceIsPdf} />
                  </div>
                )}

                {field.key === "selfie" && imageUrl ? (() => {
                  const how = SELFIE_CHECK[sub.selfieCheck ?? "none"] ?? SELFIE_CHECK.none!;
                  return (
                    <div style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 10, background: how.bg, color: how.color, fontSize: 13, fontWeight: 600 }}>
                      {how.text}
                    </div>
                  );
                })() : null}

                {/* Vehicle info display */}
                {field.key === "vehicle" && (
                  <div
                    style={{
                      padding: "12px 0",
                      fontSize: 14,
                      color: "#0d0d0d",
                    }}
                  >
                    <div>
                      <strong>Make:</strong> {sub.vehicleMake || "—"}
                    </div>
                    <div>
                      <strong>Model:</strong> {sub.vehicleModel || "—"}
                    </div>
                    <div>
                      <strong>Year:</strong> {sub.vehicleYear || "—"}
                    </div>
                    <div>
                      <strong>Plate:</strong> {sub.vehiclePlate || "—"}
                    </div>
                  </div>
                )}

                {field.key === "vehiclePhotos" && (
                  sub.vehicleImageUrls?.length > 0
                    ? <VehiclePhotoGrid urls={sub.vehicleImageUrls} places={sub.vehicleImagePlaces} sentAt={sub.vehicleImageSentAt} />
                    : <p style={{ fontSize: 13, color: "#786F68" }}>No photos.</p>
                )}

                {/* Show rejection reason if rejected */}
                {isRejected && fs[field.key]?.reason && (
                  <div
                    style={{
                      background: "#FFF0F0",
                      border: "1px solid #FF3333",
                      borderRadius: 8,
                      padding: "8px 12px",
                      fontSize: 13,
                      color: "#FF3333",
                      marginBottom: 12,
                    }}
                  >
                    Reason: {fs[field.key].reason}
                  </div>
                )}

                {/* Action buttons if not yet reviewed */}
                {!reviewed && (
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button
                      onClick={() => handleFieldApprove(field.key)}
                      disabled={actionLoading === field.key}
                      className="admin-btn-approve"
                      style={{ height: 40, fontSize: 13, padding: "0 20px" }}
                    >
                      {actionLoading === field.key
                        ? "..."
                        : `Approve ${field.label}`}
                    </button>
                    {showRejectInput !== field.key ? (
                      <button
                        onClick={() => setShowRejectInput(field.key)}
                        className="admin-btn-reject"
                        style={{ height: 40, fontSize: 13, padding: "0 20px" }}
                      >
                        Reject
                      </button>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          flex: 1,
                          minWidth: 200,
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", width: "100%" }}>
                          {(QUICK_REASONS[field.key] ?? []).map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => setRejectReasons((prev) => ({ ...prev, [field.key]: reason }))}
                              style={{
                                height: 30, padding: "0 10px", borderRadius: 999, fontSize: 12, cursor: "pointer",
                                border: rejectReasons[field.key] === reason ? "2px solid #FF3333" : "1px solid #E8DDD3",
                                background: rejectReasons[field.key] === reason ? "#FFF0F0" : "#fff",
                              }}
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          placeholder="Reason the driver will read, e.g. photo is blurry"
                          value={rejectReasons[field.key] || ""}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          style={{
                            flex: 1,
                            height: 40,
                            border: "2px solid #FF3333",
                            borderRadius: 8,
                            padding: "0 12px",
                            fontSize: 13,
                          }}
                        />
                        <button
                          onClick={() => handleFieldReject(field.key)}
                          disabled={
                            actionLoading === field.key ||
                            !rejectReasons[field.key]?.trim()
                          }
                          className="admin-btn-confirm-reject"
                          style={{
                            height: 40,
                            fontSize: 13,
                            padding: "0 16px",
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Allow re-review */}
                {reviewed && (
                  <button
                    onClick={() => {
                      // Clear field status to re-review
                      setDriver((prev) => {
                        if (!prev) return prev;
                        const newFs = { ...prev.submission.fieldStatuses };
                        delete newFs[field.key];
                        return {
                          ...prev,
                          submission: {
                            ...prev.submission,
                            fieldStatuses: newFs,
                          },
                        };
                      });
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#786F68",
                      fontSize: 12,
                      cursor: "pointer",
                      marginTop: 8,
                      textDecoration: "underline",
                    }}
                  >
                    Change decision
                  </button>
                )}
              </div>
            );
          })}

          {/* Final actions: Approve once every item is checked; Reject as soon as one item is
              marked rejected (Timi, 24 Dec 2026), sending back only the marked items. */}
          {(allFieldsReviewed || hasRejections) && (
            <div
              className="admin-info-card"
              style={{
                marginTop: 24,
                borderColor: allApproved ? "#00C48C" : "#FF3333",
                background: allApproved ? "#F0FFF9" : "#FFF8F8",
              }}
            >
              <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
                {allApproved
                  ? "All documents approved — ready to approve driver"
                  : "Some documents were rejected"}
              </h3>
              <p style={{ margin: "0 0 16px", fontSize: 13, color: "#786F68" }}>
                {allApproved
                  ? "Click below to approve this driver and let them start accepting rides."
                  : "Click below to send this back. The driver re-uploads only the rejected documents."}
              </p>

              {allApproved ? (
                <button
                  onClick={handleFinalApprove}
                  disabled={finalLoading}
                  className="admin-btn-approve"
                >
                  {finalLoading ? "Approving..." : "Approve Driver"}
                </button>
              ) : (
                <button
                  onClick={handleFinalReject}
                  disabled={finalLoading}
                  className="admin-btn-confirm-reject"
                  style={{ boxShadow: "4px 4px 0 #0d0d0d" }}
                >
                  {finalLoading ? "Rejecting..." : "Reject & Notify Driver"}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* Already reviewed — show documents read-only */}
      {sub.status !== "SUBMITTED" && (
        <>
          <div className="admin-page-header" style={{ marginTop: 8 }}>
            <h1 style={{ fontSize: 18 }}>Documents</h1>
          </div>
          <div className="admin-docs-grid">
            {sub.ninImageUrl && (
              <div className="admin-doc-card">
                <p className="admin-doc-label">NIN Card</p>
                <SentLine at={sub.ninSentAt} />
                <DocPeek url={sub.ninImageUrl} label="NIN card">
                  <Marked>
                    <img src={sub.ninImageUrl} alt="NIN" className="admin-doc-img" style={{ cursor: "zoom-in" }} onClick={() => window.open(sub.ninImageUrl!, "_blank")} />
                  </Marked>
                </DocPeek>
              </div>
            )}
            {sub.licenceImageUrl && (
              <div className="admin-doc-card">
                <p className="admin-doc-label">Driver&apos;s Licence</p>
                <SentLine at={sub.licenceSentAt} />
                {licenceIsPdf ? (
                  <DocumentView url={sub.licenceImageUrl} label="Licence" isPdf />
                ) : (
                  <DocPeek url={sub.licenceImageUrl} label="Driver's licence">
                    <Marked>
                      <img src={sub.licenceImageUrl} alt="Licence" className="admin-doc-img" style={{ cursor: "zoom-in" }} onClick={() => window.open(sub.licenceImageUrl!, "_blank")} />
                    </Marked>
                  </DocPeek>
                )}
              </div>
            )}
            {sub.selfieUrl && (
              <div className="admin-doc-card">
                <p className="admin-doc-label">Selfie</p>
                <SentLine at={sub.selfieSentAt} />
                <DocPeek url={sub.selfieUrl} label="Selfie">
                  <Marked>
                    <img src={sub.selfieUrl} alt="Selfie" className="admin-doc-img" style={{ cursor: "zoom-in" }} onClick={() => window.open(sub.selfieUrl!, "_blank")} />
                  </Marked>
                </DocPeek>
              </div>
            )}
          </div>
          {sub.vehicleImageUrls?.length > 0 && (
            <div className="admin-info-card">
              <p className="admin-doc-label">Vehicle photos</p>
              <VehiclePhotoGrid urls={sub.vehicleImageUrls} places={sub.vehicleImagePlaces} sentAt={sub.vehicleImageSentAt} />
            </div>
          )}
          {sub.status === "REJECTED" && sub.rejectedFields?.length > 0 && (
            <div className="admin-info-card" style={{ borderColor: "#FF3333" }}>
              <div className="admin-info-row" style={{ borderBottom: "none" }}>
                <span className="admin-info-label">Sent back to fix</span>
                <span>{sub.rejectedFields.map(kycFieldLabel).join(", ")}</span>
              </div>
            </div>
          )}
          {sub.rejectionReason && (
            <div
              className="admin-info-card"
              style={{ borderColor: "#FF3333" }}
            >
              <div className="admin-info-row" style={{ borderBottom: "none" }}>
                <span className="admin-info-label">Rejection Reason</span>
                <span style={{ color: "#FF3333" }}>{sub.rejectionReason}</span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Prembly's checks of the licence, plate and insurance, and checks done by hand on government sites. */}
      <DriverChecksPanel driverId={driverId} />

      {/* The papers for the car, and the name and licence details: each marked, then decided in one go. */}
      <DriverPapersPanel driverId={driverId} />
    </div>
  );
}
