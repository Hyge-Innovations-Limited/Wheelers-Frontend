#!/usr/bin/env node
/**
 * READ-ONLY export of the website's waitlist and driver sign-ups, real rows
 * only, with personal data masked:
 *   evidence/waitlist.csv   every waitlist_submissions row
 *   evidence/drivers.csv    every driver_submissions row
 *
 * Masking: name → first name + last initial ("Ada O."); no emails; phone →
 * last 3 digits only ("***123"); emails and phone numbers typed into free-text
 * answers are blanked the same way; a driver's "referral contact" keeps only
 * the last 3 digits of any number in it.
 *
 * Read-only: the session is set READ ONLY, so Postgres refuses any write.
 *
 *   Db_URL='postgres://…' node scripts/export-evidence.mjs
 *   (or DATABASE_URL, the same variable the site uses)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const connectionString = process.env.Db_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Set Db_URL (or DATABASE_URL) to the site's database first.");
  process.exit(1);
}

const WAITLIST_ARRAYS = [
  ["transport_choice", "transportChoice"],
  ["price_impact", "priceImpact"],
  ["ride_hailing_pain", "rideHailingPain"],
  ["ev_trust_tradeoff", "evTrustTradeoff"],
  ["ikeja_lekki_price", "ikejaLekkiPrice"],
  ["ride_sharing_behavior", "rideSharingBehavior"],
  ["group_ride_acceptance", "groupRideAcceptance"],
];
const WAITLIST_TEXT = ["optional_feedback"];

const DRIVER_ARRAYS = [
  ["currently_driving", "currentlyDriving"],
  ["platforms", "platforms"],
  ["most_used_platform", "mostUsedPlatform"],
  ["owns_vehicle", "ownsVehicle"],
  ["vehicle_arrangement", "vehicleArrangement"],
  ["daily_rides", "dailyRides"],
  ["weekly_revenue", "weeklyRevenue"],
  ["weekly_profit", "weeklyProfit"],
  ["operating_location", "operatingLocation"],
  ["ev_earnings_beliefs", "evEarningsBeliefs"],
  ["lease_willingness", "leaseWillingness"],
  ["lease_rejection_reason", "leaseRejectionReason"],
  ["planning_to_join", "planningToJoin"],
  ["more_info_needed", "moreInfoNeeded"],
  ["platform_pain_points", "platformPainPoints"],
  ["vehicle_ownership_importance", "vehicleOwnershipImportance"],
  ["ev_transition_support", "evTransitionSupport"],
];
const DRIVER_TEXT = ["sweet_spot_area", "fair_commission", "additional_comments"];

function maskName(name) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0];
  const last = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : "";
  return `${first}${last}`;
}

function maskPhone(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length >= 3 ? `***${digits.slice(-3)}` : "";
}

/** Free text: no emails, and any phone-like number cut to its last 3 digits. */
function scrubText(text) {
  return String(text ?? "")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email removed]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (number) => maskPhone(number))
    .replace(/\s+/g, " ")
    .trim();
}

function asArray(value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asObject(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(header, rows) {
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

function buildCsv(dbRows, arrays, texts, extra = () => ({})) {
  // One column per survey question; one per "thoughts" key seen in any row.
  const thoughtKeys = [...new Set(dbRows.flatMap((row) => Object.keys(asObject(row.question_thoughts))))].sort();
  const extraKeys = Object.keys(extra({}));
  const header = [
    "id",
    "submitted_at",
    "name",
    "phone",
    ...arrays.map(([, label]) => label),
    ...texts,
    ...extraKeys,
    ...thoughtKeys.map((key) => `thoughts_${key}`),
    "allow_contact",
  ];
  const rows = dbRows.map((row) => {
    const thoughts = asObject(row.question_thoughts);
    const extras = extra(row);
    return [
      row.id,
      row.submitted_at ? new Date(row.submitted_at).toISOString() : "",
      maskName(row.name),
      maskPhone(row.phone),
      ...arrays.map(([column]) => asArray(row[column]).join(" | ")),
      ...texts.map((column) => scrubText(row[column])),
      ...extraKeys.map((key) => extras[key]),
      ...thoughtKeys.map((key) => scrubText(thoughts[key])),
      row.allow_contact ? "yes" : "no",
    ];
  });
  return { csv: toCsv(header, rows), count: rows.length };
}

async function tableExists(client, table) {
  const result = await client.query("SELECT to_regclass($1) IS NOT NULL AS present", [`public.${table}`]);
  return result.rows[0]?.present === true;
}

async function main() {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    // Nothing this script runs can write: Postgres refuses it for the whole session.
    await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    await client.query("BEGIN READ ONLY");

    const outDir = join(process.cwd(), "evidence");
    mkdirSync(outDir, { recursive: true });

    const waitlistRows = (await tableExists(client, "waitlist_submissions"))
      ? (await client.query("SELECT * FROM waitlist_submissions ORDER BY submitted_at ASC, id ASC")).rows
      : [];
    const waitlist = buildCsv(waitlistRows, WAITLIST_ARRAYS, WAITLIST_TEXT);
    writeFileSync(join(outDir, "waitlist.csv"), waitlist.csv);

    const driverRows = (await tableExists(client, "driver_submissions"))
      ? (await client.query("SELECT * FROM driver_submissions ORDER BY submitted_at ASC, id ASC")).rows
      : [];
    const drivers = buildCsv(driverRows, DRIVER_ARRAYS, DRIVER_TEXT, (row) => ({
      referral_contact: scrubText(row.referral_contact).replace(/[A-Za-z][A-Za-z'-]+(\s+[A-Za-z][A-Za-z'-]+)+/g, (n) => maskName(n)),
    }));
    writeFileSync(join(outDir, "drivers.csv"), drivers.csv);

    await client.query("ROLLBACK");

    console.log(`evidence/waitlist.csv  ${waitlist.count} rows`);
    console.log(`evidence/drivers.csv   ${drivers.count} rows`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`Export failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
