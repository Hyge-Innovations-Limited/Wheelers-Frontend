const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://app.wheelersng.com";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("wheelers_admin_token");
}

/** An admin login lasts two hours (the API refuses the token after that too). */
export const ADMIN_SESSION_MS = 2 * 60 * 60 * 1000;
const EXPIRES_KEY = "wheelers_admin_expires_at";

export function clearSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("wheelers_admin_token");
  localStorage.removeItem("wheelers_admin_user");
  localStorage.removeItem(EXPIRES_KEY);
}

export function saveSession(token: string, admin: unknown, expiresAt?: string): void {
  localStorage.setItem("wheelers_admin_token", token);
  localStorage.setItem("wheelers_admin_user", JSON.stringify(admin));
  const at = expiresAt ? Date.parse(expiresAt) : NaN;
  localStorage.setItem(EXPIRES_KEY, String(Number.isFinite(at) ? at : Date.now() + ADMIN_SESSION_MS));
}

/**
 * When this login ends, in ms. A session from before sessions were short has
 * no stored time: two hours from when its token was issued.
 */
export function sessionExpiresAt(): number | null {
  if (typeof window === "undefined") return null;
  const stored = Number(localStorage.getItem(EXPIRES_KEY));
  if (Number.isFinite(stored) && stored > 0) return stored;
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.iat === "number" ? payload.iat * 1000 + ADMIN_SESSION_MS : null;
  } catch {
    return null;
  }
}

/** Out to the login page, which says the session ended. */
export function endSession(): void {
  if (typeof window === "undefined") return;
  clearSession();
  window.location.replace("/admin/login?ended=1");
}

export async function adminFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string>) ?? {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  // The API no longer accepts this login (two hours are up, or the password was changed): back to sign-in.
  if (res.status === 401 && token && path !== "/admin/login") endSession();
  // The authenticator app to set up, or a reset password to change, first: to Account.
  if (res.status === 403 && token && typeof window !== "undefined" && window.location.pathname !== "/admin/dashboard/account") {
    void res.clone().json().then((b: { code?: unknown }) => {
      if (b?.code === "AUTHENTICATOR_REQUIRED" || b?.code === "PASSWORD_CHANGE_REQUIRED") window.location.replace("/admin/dashboard/account");
    }).catch(() => undefined);
  }
  // A locked area (Chats, recordings, money) closed on the server: its page shows the lock card.
  if (res.status === 423 && typeof window !== "undefined") window.dispatchEvent(new Event(ADMIN_LOCKED_EVENT));
  return res;
}

/** Fired when the API says a locked area is locked (423); LockedArea listens. */
export const ADMIN_LOCKED_EVENT = "wheelers:admin-locked";

/** Thrown for any non-2xx response, carrying the backend's own message. */
export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The message is the server's own words, not our general one. */
    readonly fromServer = false,
  ) {
    super(message);
    this.name = "AdminApiError";
  }

  /** An expired or revoked admin session, as opposed to a real failure. */
  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

/**
 * Every panel page used to hand-roll try/catch, ignore `res.ok`, and render
 * "Failed to load" for an expired session with no way to tell the difference.
 * One typed helper instead: it surfaces the backend's own message, and flags an
 * expired session distinctly so the UI can send the operator back to login.
 */
export async function adminJson<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await adminFetch(path, init);
  } catch {
    throw new AdminApiError("Cannot reach the Wheelers API. Check your connection.", 0);
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const own = parsed && typeof parsed === "object" && typeof (parsed as { error?: unknown }).error === "string"
      ? (parsed as { error: string }).error
      : null;
    // No words from the server: plain ones, not "HTTP 502".
    const message = own ?? (res.status >= 500 ? "Something went wrong on our side. Try again." : "That did not work. Try again.");
    throw new AdminApiError(message, res.status, own !== null);
  }

  return parsed as T;
}

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

/* ── shared response types ─────────────────────────────────────────────── */

export interface OverviewResponse {
  users: {
    total: number; riders: number; drivers: number;
    newToday: number; new7d: number; new30d: number; kycVerified: number;
  };
  drivers: {
    total: number; approved: number; online: number; onRide: number;
    new30d: number; pendingKyc: number;
    /** Signed up to drive, then went to the rider side (31 Dec 2026). Older servers: absent. */
    wentToRide?: { stillDrivers: number; movedToRiders: number; booked: number };
  };
  rides: {
    attempted: number; neverMatched: number; neverMatched30d: number; matchRate: number;
    total: number; completed: number; cancelled: number; disputed: number; active: number;
    byStatus: Record<string, number>;
    today: number; last7d: number; last30d: number;
    completedToday: number; completed7d: number; completed30d: number;
    completionRate: number;
    avgFareNgn: string; avgDistanceKm: number; totalDistanceKm: number; avgDurationSeconds: number;
  };
  money: {
    grossProcessedNgn: string; grossTodayNgn: string; gross7dNgn: string; gross30dNgn: string;
    platformRevenueNgn: string; platformRevenue30dNgn: string;
    depositsNgn: string; deposits30dNgn: string; depositCount: number;
    ridePaymentsNgn: string; driverPayoutsNgn: string; driverPayouts30dNgn: string;
    platformFeesLedgerNgn: string;
    withdrawalsNgn: string; withdrawals30dNgn: string;
    refundsNgn: string; penaltiesNgn: string;
    walletFloatNgn: string; walletLockedNgn: string; platformWalletNgn: string;
    byType: Array<{ type: string; count: number; allTime: string; today: string; last7d: string; last30d: string }>;
  };
  withdrawals: Array<{ status: string; count: number; amountNgn: string }>;
  generatedAt: string;
}

export interface TimeseriesPoint {
  date: string;
  signups: number;
  driverSignups: number;
  ridesRequested: number;
  ridesCompleted: number;
  ridesCancelled: number;
  grossNgn: string;
  platformFeesNgn: string;
  depositsNgn: string;
}

export interface AdminUserRow {
  /** Null for an admin without the "User IDs and details" switch: the row does not open. */
  id: string | null;
  /** Their latest app or web device. Absent on an older backend. */
  device?: { platform: string | null; model: string | null; source: string } | null;
  name: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  riderKycStatus: string;
  createdAt: string;
  isDriver: boolean;
  driverId: string | null;
  driverStatus: string | null;
  driverKycStatus: string | null;
  /** When the driver last sent their documents for review; null if never (missing from an older server). */
  driverPapersSentAt?: string | null;
  driverRating: number | null;
  driverTotalRides: number | null;
  driverEarningsNgn: string | null;
  vehicle: string | null;
  walletBalanceNgn: string;
  walletLockedNgn: string;
  ridesTotal: number;
  ridesCompleted: number;
  ridesCancelled: number;
  totalSpentNgn: string;
  lastRideAt: string | null;
  /** The code they joined with and its owner; null when no code. Absent on an older server. referrerId is null without the user-details switch. */
  referredBy?: { code: string; referrerId: string | null; referrerName: string | null } | null;
  /**
   * Signed up to drive, then went to the rider side (Timi, 31 Dec 2026): wentAt their first rider sign-in after,
   * movedAt when the account was moved to a rider. Null for everyone else; absent from older servers.
   */
  driveToRide?: { wentAt: string | null; movedAt: string | null } | null;
  /** Drivers: first and latest time online (now while online) and hours online in all; null = never came online. Absent on older servers. */
  driverFirstOnlineAt?: string | null;
  driverLastOnlineAt?: string | null;
  driverOnlineHours?: number | null;
}

export interface PagedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminRideRow {
  id: string;
  /** The short trip ID people use, e.g. WH-01234. */
  tripId?: string | null;
  status: string;
  riderId: string;
  riderName: string | null;
  riderPhone: string | null;
  driverId: string | null;
  driverName: string | null;
  pickupAddress: string;
  destAddress: string;
  fareEstimateNgn: string | null;
  fareFinalNgn: string | null;
  platformFeeNgn: string | null;
  distanceKm: number | null;
  durationSeconds: number | null;
  cancelReason: string | null;
  createdAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  /** With unique=1 only: how many times the rider asked for this trip (this row is the newest try). */
  tries?: number;
}

/** One device a person uses (collected for their profile). */
export interface AdminUserDevice {
  id: string;
  source: "app" | "web" | "whatsapp" | string;
  platform: string | null; osVersion: string | null; maker: string | null; model: string | null;
  formFactor: string | null; browser: string | null; browserVersion: string | null;
  appVersion: string | null; appBuild: string | null; ramGb: number | null; cpuCores: number | null;
  network: string | null; saveData: boolean | null; fromWhatsapp: boolean | null;
  language: string | null; timeZone: string | null; screen: string | null;
  phoneNetwork: string | null; formsOpen: boolean | null;
  firstSeenAt: string; lastSeenAt: string; timesSeen: number;
}

export interface AdminUserDetail {
  user: {
    id: string; name: string | null; username: string | null; email: string | null;
    phone: string | null; role: string; riderKycStatus: string;
    kycVerifiedAt: string | null; photoUrl: string | null; createdAt: string;
    /** WhatsApp privacy-policy answer. Absent on an older backend. */
    privacyConsent?: "PENDING" | "AGREED" | "DECLINED";
    privacyConsentAt?: string | null;
    referralCode: string | null; referralsMade: number;
  };
  wallet: {
    id: string; balanceNgn: string; lockedNgn: string;
    byType: Array<{ type: string; count: number; totalNgn: string }>;
  } | null;
  virtualAccount: { bankName: string; accountNumber: string; accountName: string; status: string } | null;
  driver: {
    id: string; status: string; kycStatus: string; rating: number;
    totalRides: number; totalEarningsNgn: string;
    vehicleMake: string | null; vehicleModel: string | null;
    vehiclePlate: string | null; vehicleYear: number | null;
    lastSeenAt: string | null;
    rides: { total: number; completed: number; cancelled: number; byStatus: Record<string, number> };
  } | null;
  rides: {
    total: number; completed: number; cancelled: number; active: number;
    byStatus: Record<string, number>;
    totalSpentNgn: string; avgFareNgn: string;
    totalDistanceKm: number; avgDistanceKm: number;
  };
  recentRides: Array<{
    id: string; status: string; pickupAddress: string; destAddress: string;
    fareEstimateNgn: string | null; fareFinalNgn: string | null; distanceKm: number | null;
    cancelReason: string | null; createdAt: string; completedAt: string | null; driverId: string | null;
  }>;
  driverRecentRides: Array<{
    id: string; status: string; pickupAddress: string; destAddress: string;
    fareFinalNgn: string | null; platformFeeNgn: string | null; distanceKm: number | null;
    createdAt: string; completedAt: string | null;
  }>;
  transactions: Array<{
    id: string; type: string; direction: string; amountNgn: string;
    balanceAfterNgn: string; referenceId: string; createdAt: string;
  }>;
  withdrawals: Array<{
    id: string; status: string; amountNgn: string; bankAccountNumber: string;
    bankAccountName: string; failureReason: string | null; createdAt: string; settledAt: string | null;
  }>;
  /** The devices they use (app, our web pages, WhatsApp). Absent on an older backend. */
  devices?: AdminUserDevice[];
  /** What stands between this user and a withdrawal. Null on an older backend. */
  security?: {
    hasPin: boolean;
    /** Decided by the server's clock, not the browser's. */
    withdrawalsFrozen: boolean;
    withdrawalsRestricted: boolean;
    pinLockedUntil: string | null;
    withdrawalsFrozenUntil: string | null;
    withdrawalsFrozenReason: string | null;
    withdrawalsRestrictedUntil: string | null;
  } | null;
  activity: {
    items: Array<{
      id: string; eventType: string; source: string; rideId: string | null;
      metadata: unknown; occurredAt: string;
      /** In words (newer backend): what happened, and for a refusal the sentence the person saw. */
      what?: string; ok?: boolean; message?: string | null; ourFault?: boolean; where?: string;
      /** The raw event name and request. */
      technical?: string;
    }>;
    nextCursor: string | null;
  };
}

export interface GroupRideMetrics {
  total: number; today: number; last7d: number; last30d: number;
  byStatus: Record<string, number>;
  funnel: Array<{ step: string; count: number }>;
  awaitingSelfie: number; expired: number; cancelled: number;
  matchRate: number; bookingRate: number; selfieDropOffRate: number;
  faceVerification: { stored: number; uploading: number; failed: number };
  groups: { formed: number; avgSize: number; maxSize: number; ridersGrouped: number };
  avgSecondsToGroup: number;
  bookedValueNgn: string; avgSeatFareNgn: string;
}

/**
 * A driver who has submitted KYC and is waiting on a human. `GET /admin/drivers`
 * returns these oldest-submission-first — it is a queue, and whoever has been
 * waiting longest is who to deal with next.
 */
export interface PendingDriverRow {
  driverId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  vehicleMake: string | null;
  vehicleModel: string | null;
  vehiclePlate: string | null;
  vehicleYear: number | null;
  status: string;
  submittedAt: string | null;
}


/* ── Safety alerts ─────────────────────────────────────────────────────────
 *
 * The emergency button, from the operator's side. Every other type in this
 * file describes how the business is doing; these describe whether someone is
 * in trouble right now, which is why they get their own polling path and their
 * own place in the nav.
 */

export type SafetyAlertStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "CANCELLED";

export type SafetyAlertKind =
  | "SOS"
  | "UNSAFE_DRIVING"
  | "ROUTE_DEVIATION"
  | "ACCIDENT"
  | "MEDICAL";

export interface SafetyAlertRow {
  id: string;
  status: SafetyAlertStatus;
  kind: SafetyAlertKind;
  raisedByRole: "RIDER" | "DRIVER";
  rideId: string | null;
  interstateDepartureId: string | null;
  counterpartUserId: string | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  note: string | null;
  handledBy: string | null;
  resolution: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  cancelledAt: string | null;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    phone: string | null;
    email: string | null;
    photoUrl: string | null;
    role: string;
  };
}

export interface SafetyAlertCounts {
  open: number;
  acknowledged: number;
  resolved: number;
  cancelled: number;
  /** Everything still waiting on a human — what the nav badge shows. */
  live: number;
}

export interface SafetyAlertsResponse {
  items: SafetyAlertRow[];
  counts: SafetyAlertCounts;
}

export function fetchAlerts(status: string): Promise<SafetyAlertsResponse> {
  return adminJson<SafetyAlertsResponse>(`/admin/alerts${buildQuery({ status })}`);
}

export function fetchAlertCounts(): Promise<SafetyAlertCounts> {
  return adminJson<SafetyAlertCounts>("/admin/alerts/count");
}

export function acknowledgeAlert(id: string): Promise<{ alert: SafetyAlertRow }> {
  return adminJson<{ alert: SafetyAlertRow }>(
    `/admin/alerts/${encodeURIComponent(id)}/acknowledge`,
    { method: "POST" },
  );
}

export function resolveAlert(
  id: string,
  resolution: string,
): Promise<{ alert: SafetyAlertRow }> {
  return adminJson<{ alert: SafetyAlertRow }>(
    `/admin/alerts/${encodeURIComponent(id)}/resolve`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ resolution }),
    },
  );
}

export function describeAlertKind(kind: SafetyAlertKind): string {
  switch (kind) {
    case "SOS":
      return "SOS — needs help now";
    case "UNSAFE_DRIVING":
      return "Unsafe driving";
    case "ROUTE_DEVIATION":
      return "Off the route";
    case "ACCIDENT":
      return "Accident";
    case "MEDICAL":
      return "Medical emergency";
    default:
      return kind;
  }
}

/* ── withdrawal freeze ─────────────────────────────────────────────────── */

export interface WithdrawalFreezeResult {
  userId: string;
  withdrawalsFrozenUntil: string | null;
  withdrawalsFrozenReason: string | null;
}

/** For the call that starts "my phone was stolen". Only an admin can undo it. */
export function setWithdrawalFreeze(userId: string, frozen: boolean): Promise<WithdrawalFreezeResult> {
  return adminJson(
    `/admin/users/${encodeURIComponent(userId)}/withdrawals/${frozen ? "freeze" : "unfreeze"}`,
    { method: "POST" },
  );
}

/* ── live map + dispatch ───────────────────────────────────────────────── */

export type DriverPresence = "on_trip" | "online" | "stale" | "standby" | "offline";

export interface LiveDriver {
  id: string;
  userId: string;
  name: string;
  phone: string | null;
  photoUrl: string | null;
  status: string;
  kycStatus: string;
  presence: DriverPresence;
  lat: number;
  lng: number;
  positionSource: "online" | "standby";
  seenAt: string;
  secondsSinceSeen: number;
  standbyEnabled: boolean;
  vehicle: string | null;
  plate: string | null;
  rating: number;
  totalRides: number;
  ride: {
    id: string; status: string; pickupAddress: string; destAddress: string;
    destLat: number; destLng: number;
  } | null;
}

export interface LiveDriversResponse {
  generatedAt: string;
  summary: { total: number } & Record<DriverPresence, number>;
  drivers: LiveDriver[];
}

export type DispatchOutcome = "accepted" | "declined" | "no_answer" | "unreachable";

export interface DispatchContactRow {
  id: string;
  driverId: string;
  rideId: string | null;
  adminName: string;
  kind: "call" | "nudge";
  outcome: string;
  note: string | null;
  at: string;
}

export interface DispatchCandidate {
  id: string;
  name: string;
  phone: string | null;
  presence: DriverPresence;
  vehicle: string | null;
  plate: string | null;
  distanceKm: number;
  etaMinutes: number;
  secondsSinceSeen: number;
  contacts: DispatchContactRow[];
}

export interface DispatchRide {
  id: string;
  status: string;
  pickupAddress: string;
  destAddress: string;
  pickupLat: number;
  pickupLng: number;
  offerNgn: number | null;
  estimateNgn: number | null;
  distanceKm: number | null;
  bidCount: number;
  waitingSeconds: number;
  /** A ride for later still looking for a driver: its pickup time. Null or absent (older backend): a ride for now. */
  scheduledFor?: string | null;
  nearest: DispatchCandidate[];
}

export interface TrailPoint { lat: number; lng: number; source: "online" | "standby"; at: string }

export function fetchLiveDrivers(): Promise<LiveDriversResponse> {
  return adminJson("/admin/live/drivers");
}

export function fetchDispatch(): Promise<{ generatedAt: string; rides: DispatchRide[] }> {
  return adminJson("/admin/live/dispatch");
}

export function fetchLiveDriver(
  driverId: string,
): Promise<{ driver: LiveDriver | null; contacts: DispatchContactRow[] }> {
  return adminJson(`/admin/live/drivers/${encodeURIComponent(driverId)}`);
}

export function fetchDriverTrail(
  driverId: string,
  minutes: number,
): Promise<{ driverId: string; minutes: number; points: TrailPoint[] }> {
  return adminJson(`/admin/live/drivers/${encodeURIComponent(driverId)}/trail?minutes=${minutes}`);
}

/** A "ride near you" push. The backend refuses a second one within two minutes. */
export function nudgeDriver(driverId: string, rideId?: string | null): Promise<{ contact: DispatchContactRow }> {
  return adminJson(`/admin/live/drivers/${encodeURIComponent(driverId)}/nudge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rideId ? { rideId } : {}),
  });
}

export function logDriverCall(
  driverId: string,
  input: { outcome: DispatchOutcome; rideId?: string | null; note?: string },
): Promise<{ contact: DispatchContactRow }> {
  return adminJson(`/admin/live/drivers/${encodeURIComponent(driverId)}/contacts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

/* ── Usage: what the backend asks other people's servers to do ─────────── */

export interface ServiceDayUsage { day: string; calls: number; failed: number; avgMs: number | null }
export interface ServiceUsage {
  key: string;
  label: string;
  /** That vendor's own console, where the bill is. */
  console: string;
  pricing: string;
  today: ServiceDayUsage;
  /** Oldest first, zeros where nothing happened. */
  days: ServiceDayUsage[];
  totalCalls: number;
  totalFailed: number;
}

export function fetchServiceUsage(days: number): Promise<{ days: number; services: ServiceUsage[] }> {
  return adminJson(`/admin/usage/services?days=${days}`);
}

/* ── Home analytics and the Fees page (/admin/insights, /admin/fees) ──────── */

export type RideChannel = "APP" | "WHATSAPP" | "MCP" | "UNKNOWN";
export type Bucket = "day" | "week" | "month";

/** Every analytics endpoint takes these, as query parameters. Dates are Lagos days, both included. */
export interface InsightFilters {
  from: string;
  to: string;
  zone?: string;
  channel?: RideChannel;
  rideType?: "single" | "group";
  driverId?: string;
  riderId?: string;
}

export interface InsightOptions {
  zones: Array<{ value: string; label: string }>;
  channels: Array<{ value: RideChannel; label: string }>;
  rideTypes: Array<{ value: "single" | "group"; label: string }>;
  today: string;
}

export interface Kpis {
  requests: number;
  completed: number;
  cancelled: number;
  cancelledNoDriver: number;
  cancelledBeforeMatch: number;
  cancelledAfterMatch: number;
  disputed: number;
  matchRate: number | null;
  gmvNgn: number;
  avgFareNgn: number | null;
  medianFareNgn: number | null;
  distanceKm: number;
  commissionNgn: number;
  /** The flat ₦300 from the driver on version 3 rides. */
  whatsappFeeNgn?: number;
  serviceFeeNgn: number;
  stateLevyNgn: number;
  /** 7.5% of the trip fare. Owed: not income. */
  vatNgn: number;
  depositFeesNgn: number;
  withdrawalFeesNgn: number;
  platformRevenueNgn: number;
  driverPayoutsNgn: number;
  activeDrivers: number;
  activeRiders: number;
  /** Hours drivers spent on shift in the period. Only the driver filter narrows it. */
  driverOnlineHours: number;
  driversOnShift: number;
  avgOnlineHoursPerDriver: number | null;
  /** Null under a zone, channel, ride type or rider filter. */
  tripsPerOnlineHour: number | null;
  ridesWithBids: number;
  ridesWithAcceptedBid: number;
  bidAcceptanceRate: number | null;
  avgBidsPerRide: number | null;
  medianSecondsToFirstBid: number | null;
  depositsNgn: number;
  depositCount: number;
  withdrawalsNgn: number;
  withdrawalCount: number;
  refundsNgn: number;
  newUsers: number;
  newRiders: number;
  newDrivers: number;
}

export interface InsightSummary {
  filters: InsightFilters;
  days: number;
  previous: { from: string; to: string };
  current: Kpis;
  previousKpis: Kpis;
  snapshot: {
    driversOnShiftNow: number;
    /** Hours online are counted from here. Null before the first shift was recorded. */
    shiftsRecordedFrom: string | null;
    inFlight: number;
    walletFloatNgn: number;
    walletLockedNgn: number;
    platformWalletNgn: number;
  };
}

export interface HourPoint {
  /** Hour of the day in Lagos, 0 to 23. */
  hour: number;
  requests: number;
  completed: number;
  noDriver: number;
  matchRate: number | null;
  gmvNgn: number;
  driverHours: number;
  /** Drivers on shift during this hour on an average day. Null when supply is not shown. */
  avgDriversOnline: number | null;
  requestsPerDriver: number | null;
}

export interface WeekdayPoint extends Omit<HourPoint, "hour"> {
  /** 1 Monday to 7 Sunday. */
  weekday: number;
  label: string;
}

export interface HoursResponse {
  filters: InsightFilters;
  hours: HourPoint[];
  weekdays: WeekdayPoint[];
  /** Requests by weekday (row, Monday first) and hour (column). */
  grid: number[][];
  peakHour: number | null;
  peakWeekday: number | null;
  tightestHour: number | null;
  supply: { shown: boolean; recordedFrom: string | null };
}

export interface InsightPoint {
  bucket: string;
  requests: number;
  completed: number;
  cancelled: number;
  gmvNgn: number;
  commissionNgn: number;
  whatsappFeeNgn?: number;
  serviceFeeNgn: number;
  stateLevyNgn: number;
  /** 7.5% of the trip fare. Owed: not income. */
  vatNgn: number;
  depositFeesNgn: number;
  depositsNgn: number;
  newUsers: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  requests: number;
  completed: number;
  cancelled: number;
  gmvNgn: number;
}

export type TripStatusFilter = "all" | "completed" | "cancelled" | "no_driver" | "disputed" | "active" | "open";

export interface TripRow {
  id: string;
  /** The short trip ID people use, e.g. WH-01234. */
  tripId: string | null;
  createdAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  status: string;
  channel: RideChannel;
  rideType: "single" | "group";
  pickupZone: string | null;
  destZone: string | null;
  pickupAddress: string;
  destAddress: string;
  riderId: string;
  riderName: string | null;
  riderPhone: string | null;
  driverId: string | null;
  driverName: string | null;
  driverPhone: string | null;
  fareNgn: number | null;
  /** What the driver priced (rate per km × distance): the fare without the booking fee and, in pricing 2, the VAT. */
  tripFareNgn?: number | null;
  /** 1: 4% commission, VAT from the driver. 2 (10 Oct 2026): 10% commission, VAT in the rider's fare. 3 (21 Oct 2026): 5% commission and the ₦300 WhatsApp fee. */
  pricingVersion?: 1 | 2 | 3;
  commissionNgn: number | null;
  /** Version 3 rides: the flat ₦300 from the driver. */
  whatsappFeeNgn?: number | null;
  serviceFeeNgn: number | null;
  stateLevyNgn: number | null;
  vatNgn: number | null;
  platformTotalNgn: number | null;
  driverPayoutNgn: number | null;
  feeSplitEstimated: boolean;
  distanceKm: number | null;
  durationSeconds: number | null;
  bids: number;
  cancelReason: string | null;
}

export interface InsightDriverRow {
  driverId: string;
  userId: string;
  name: string | null;
  phone: string | null;
  status: string;
  kycStatus: string;
  trips: number;
  gmvNgn: number;
  earningsNgn: number;
  commissionNgn: number;
  avgFareNgn: number | null;
  bids: number;
  bidsWon: number;
  bidWinRate: number | null;
  lastTripAt: string | null;
  onlineHours: number;
  shifts: number;
  tripsPerOnlineHour: number | null;
  lastOnlineAt: string | null;
}

export interface InsightRiderRow {
  riderId: string;
  name: string | null;
  phone: string | null;
  joinedAt: string;
  requests: number;
  trips: number;
  cancelled: number;
  spendNgn: number;
  avgFareNgn: number | null;
  topChannel: RideChannel | null;
  lastRequestAt: string | null;
  walletBalanceNgn: number;
}

export interface FeeTotals {
  commissionNgn: number;
  /** The flat ₦300 from the driver on version 3 rides. */
  whatsappFeeNgn?: number;
  serviceFeeNgn: number;
  depositFeesNgn: number;
  /** Wheelers' fee on withdrawals that reached the bank. */
  withdrawalFeesNgn: number;
  incomeNgn: number;
  stateLevyNgn: number;
  /** 7.5% of the trip fare. Owed: not income. */
  vatNgn: number;
  depositProviderCostNgn: number;
  transferCostNgn: number;
  otherProviderCostNgn: number;
  costsNgn: number;
  netNgn: number;
  feeRides: number;
  deposits: number;
  transfers: number;
  feeWithdrawals: number;
  estimatedCommissionNgn: number;
}

export interface FeePoint {
  bucket: string;
  commissionNgn: number;
  /** The flat ₦300 from the driver on version 3 rides. */
  whatsappFeeNgn?: number;
  serviceFeeNgn: number;
  depositFeesNgn: number;
  withdrawalFeesNgn: number;
  incomeNgn: number;
  stateLevyNgn: number;
  /** 7.5% of the trip fare. Owed: not income. */
  vatNgn: number;
  depositProviderCostNgn: number;
  transferCostNgn: number;
  otherProviderCostNgn: number;
  costsNgn: number;
  netNgn: number;
}

export interface FeesSummary {
  filters: InsightFilters;
  /** A zone, channel or person filter is on: deposit fees and platform costs belong to no ride, so they are left out. */
  rideFiltersApplied: boolean;
  bucket: Bucket;
  totals: FeeTotals;
  previousTotals: FeeTotals;
  previous: { from: string; to: string };
  points: FeePoint[];
  platformWalletNgn: number;
}

export type FeeKind = "ride_fee" | "deposit_fee" | "withdrawal_fee" | "deposit_provider_fee" | "transfer_fee" | "provider_fee";

export interface FeeLedgerRow {
  id: string;
  createdAt: string;
  kind: FeeKind;
  label: string;
  direction: "CREDIT" | "DEBIT";
  amountNgn: number;
  referenceId: string | null;
  commissionNgn: number | null;
  /** Version 3 rides: the flat ₦300 from the driver. */
  whatsappFeeNgn?: number | null;
  serviceFeeNgn: number | null;
  stateLevyNgn: number | null;
  vatNgn: number | null;
}

export interface DepositRow {
  id: string;
  createdAt: string;
  userId: string;
  name: string | null;
  phone: string | null;
  grossNgn: number | null;
  feeNgn: number | null;
  providerFeeNgn: number | null;
  creditedNgn: number;
  senderName: string | null;
  senderBank: string | null;
  reference: string | null;
}

export interface WithdrawalRow {
  id: string;
  createdAt: string;
  settledAt: string | null;
  userId: string;
  name: string | null;
  phone: string | null;
  status: string;
  /** What left the wallet. */
  amountNgn: number;
  /** Wheelers' withdrawal fee, and what the bank received. */
  feeNgn: number;
  payoutNgn: number;
  transferFeeNgn: number | null;
  accountName: string;
  accountEnding: string;
  failureReason: string | null;
}

export interface ReconcileCheck {
  key: string;
  label: string;
  left: { label: string; value: number };
  right: { label: string; value: number };
  diff: number;
  ok: boolean;
}

/**
 * Download a file from the admin API with the admin's token, and save it under
 * the name the server gives (or the fallback). A plain link cannot carry the
 * Authorization header, so the file is fetched and handed to the browser.
 */
export async function adminDownload(path: string, fallbackName: string): Promise<void> {
  let res: Response;
  try {
    res = await adminFetch(path);
  } catch {
    throw new AdminApiError("Cannot reach the Wheelers API. Check your connection.", 0);
  }
  if (!res.ok) {
    let message = `Download failed (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") message = body.error;
    } catch {
      /* not JSON */
    }
    throw new AdminApiError(message, res.status);
  }
  const disposition = res.headers.get("content-disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ── a trip: chat, calls, trip code, Stellar (GET /admin/rides/:id/trip) ── */

export interface AdminStellarTransfer {
  id?: string;
  reference?: string;
  kind: "ACCOUNT_OPEN" | "TOPUP" | "FARE" | "COMMISSION" | "WITHDRAWAL" | string;
  status: "PENDING" | "SUBMITTED" | "CONFIRMED" | "FAILED" | "SKIPPED" | string;
  amountXlm: string;
  /** Naira equivalent at the rate the transfer used. */
  amountNgn: number | null;
  rateNgnPerXlm?: number | null;
  memo: string | null;
  rideId: string | null;
  from: string;
  to: string;
  txHash: string | null;
  explorerUrl: string | null;
  createdAt: string;
  confirmedAt: string | null;
  note: string | null;
}

export interface AdminTripCode {
  status: "none" | "waiting" | "verified" | "unlocked";
  wrongTries: number;
  verifiedAt?: string | null;
  unlockedBy?: string | null;
  unlockedAt?: string | null;
}

export interface AdminTripView {
  rideId: string;
  tripId: string | null;
  status: string;
  channel: string;
  chatOpen: boolean;
  rider: { userId: string; name: string };
  driver: { userId: string; name: string } | null;
  tripCode: AdminTripCode;
  whatsappCardStatus: "live" | "message" | "call" | "none" | null;
  stellar: AdminStellarTransfer[] | null;
  messages: Array<{ id: string; senderRole: "RIDER" | "DRIVER"; senderName: string; kind: "text" | "call" | string; content: string; createdAt: string }>;
  calls: Array<{
    id: string;
    caller: { role: "RIDER" | "DRIVER"; name: string };
    callee: { name: string; channel: "app" | "whatsapp" | string };
    status: string;
    endReason: string | null;
    startedAt: string;
    answeredAt: string | null;
    endedAt: string | null;
    durationSeconds: number | null;
  }>;
}

/** Support starts a trip without the rider's code (their phone died). Recorded with the admin's name. */
export function unlockTripCode(rideId: string): Promise<{ unlocked: boolean; tripCode: AdminTripCode }> {
  return adminJson(`/admin/rides/${encodeURIComponent(rideId)}/trip-code/unlock`, { method: "POST" });
}

/* ── Stellar Testnet (GET /admin/stellar) ──────────────────────────────── */

export interface AdminStellarView {
  enabled: boolean;
  network?: "testnet";
  /** Live naira per XLM; null when no price could be had. */
  rate?: { ngnPerXlm: number; source: string; at: string } | null;
  operations?: { publicKey: string; balanceXlm: string; explorerUrl: string } | null;
  counts?: Array<{ kind: string; status: string; count: number }>;
  transfers?: AdminStellarTransfer[];
  nextBefore?: string | null;
}

/* ── Health ───────────────────────────────────────────────────────────── */

export type HealthStatus = "up" | "degraded" | "down";
export type HealthRange = "1h" | "24h" | "7d";

export interface HealthComponent {
  key: string;
  label: string;
  status: HealthStatus;
  latencyMs: number | null;
  detail: string;
  core: boolean;
  uptimePct: number | null;
  checks: number;
  bars: Array<HealthStatus | "none">;
}

export interface HealthPoint {
  at: number;
  requests: number;
  errors: number;
  httpP95: number | null;
  queries: number;
  dbErrors: number;
  dbP95: number | null;
  slowQueries: number;
  dbPingMs: number | null;
  redisPingMs: number | null;
  /** Driver location pings handled, and how long 95% took. Absent on older servers. */
  locPings?: number;
  locP95?: number | null;
}

/** One process's worst minute in each point. */
export interface HealthVitalsPoint { at: number; loopP99Ms: number | null; cpuPct: number | null; rssMb: number | null }
export interface HealthVitals {
  svc: string;
  processes: number;
  points: HealthVitalsPoint[];
  latest: Array<{ at: number; svc: string; id: string; cpuPct: number; rssMb: number; heapMb: number; loopP99Ms: number }>;
}
/** One Lagos day, kept for good. */
export interface HealthDay {
  day: string;
  apiRequests: number; apiErrors: number; apiP95Ms: number | null;
  dbQueries: number; dbP95Ms: number | null;
  locPings: number; locP95Ms: number | null;
  maxLoopP99Ms: number | null; maxCpuPct: number | null; maxRssMb: number | null; maxKafkaLag: number | null;
  searches: number; trips: number; activeRiders: number; activeDrivers: number;
  slowRoutes: Array<{ route: string; count: number; avgMs: number }> | null;
}

export interface HealthEndpoint {
  route: string;
  count: number;
  errors: number;
  slow: number;
  totalMs: number;
  avgMs: number;
  p95Ms: number | null;
  /** Per request, on average. */
  dbMs: number;
  queriesPerRequest: number;
  externalMs: number;
  externalCallsPerRequest: number;
  ownMs: number;
}

/** GET /admin/health/sql: Postgres's own figures. */
export interface HealthSql {
  statements:
    | { available: true; since: string | null; rows: Array<{ query: string; calls: number | null; totalMs: number; meanMs: number; maxMs: number; rows: number | null; cacheHitPct: number | null }> }
    | { available: false; reason: string };
  tables: Array<{ table: string; sizeMb: number; liveRows: number | null; deadRows: number | null; fullScans: number | null; rowsReadByFullScans: number | null; indexScans: number | null; lastAutovacuum: string | null; lastAutoanalyze: string | null }>;
}

export interface HealthReport {
  range: HealthRange;
  generatedAt: number;
  overall: HealthStatus;
  components: HealthComponent[];
  summary: {
    requests: number;
    errors: number;
    errorRatePct: number;
    httpP95: number | null;
    httpAvgMs: number | null;
    queries: number;
    dbErrors: number;
    dbP95: number | null;
    dbAvgMs: number | null;
    slowQueries: number;
    /** The same queries timed by Postgres alone; the gap to dbAvgMs is waiting for a free connection. Absent on older servers. */
    dbRunAvgMs?: number | null;
    dbRunP95?: number | null;
    dbSlowRuns?: number;
    dbWaitAvgMs?: number | null;
    /** Driver location pings in the period. Absent on older servers. */
    locPings?: number;
  };
  /** Where API time goes, per endpoint, most total time first. Absent on older servers. */
  endpoints?: HealthEndpoint[];
  points: HealthPoint[];
  /** Absent on older servers. */
  vitals?: HealthVitals[];
  kafka?: { points: Array<{ at: number; lag: number | null }>; latest: { at: number; lag: Record<string, number> } | null };
  days?: HealthDay[];
  spikes: Array<{ metric: string; label: string; unit: "ms" | "count"; from: number; to: number; peak: number; usual: number }>;
  incidents: Array<{ key: string; label: string; status: HealthStatus; from: number; to: number; minutes: number; ongoing: boolean }>;
  queries: Array<{ name: string; count: number; sumMs: number; slow: number; errors: number; avgMs: number }>;
  instances: Array<{ instanceId: string; pid: number; startedAt: number; at: number; rssMb: number; heapMb: number; loopP99Ms: number; sockets: number; uptimeMs: number }>;
  services: Array<{ key: string; label: string; calls: number; failed: number; avgMs: number | null }>;
}
