#!/usr/bin/env node
/**
 * SYNTHETIC waitlist rows for model training, NOT evidence of real sign-ups.
 *
 * Reads the masked real export (evidence/waitlist.csv), learns how often each
 * answer was given per question, and samples new rows from those frequencies.
 * Every row says so: id "SYN-0001…", name "Synthetic", no phone, no date, and
 * an is_synthetic column of "yes". Written to synthetic/, never to evidence/.
 *
 *   node scripts/make-synthetic-waitlist.mjs            500 rows
 *   node scripts/make-synthetic-waitlist.mjs 2000       2000 rows
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const count = Math.max(1, Math.min(100_000, Number(process.argv[2] ?? 500) || 500));
const source = join(process.cwd(), "evidence", "waitlist.csv");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1);
}

const csvCell = (v) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

// Multi-choice survey columns (answers joined with " | " in the export).
const QUESTIONS = ["transportChoice", "priceImpact", "rideHailingPain", "evTrustTradeoff", "ikejaLekkiPrice", "rideSharingBehavior", "groupRideAcceptance"];

const [header, ...real] = parseCsv(readFileSync(source, "utf8"));
if (real.length === 0) {
  console.error("evidence/waitlist.csv has no rows: run scripts/export-evidence.mjs first.");
  process.exit(1);
}
const col = (name) => header.indexOf(name);

// Per question: how many options people picked, and how often each option came up.
const model = Object.fromEntries(QUESTIONS.filter((q) => col(q) >= 0).map((q) => {
  const picks = real.map((r) => (r[col(q)] ?? "").split(" | ").map((s) => s.trim()).filter(Boolean));
  const sizes = picks.map((p) => p.length).filter((n) => n > 0);
  return [q, { sizes: sizes.length ? sizes : [1], options: picks.flat() }];
}));

const pick = (list) => list[Math.floor(Math.random() * list.length)];
function sampleAnswer({ sizes, options }) {
  if (options.length === 0) return "";
  const want = pick(sizes);
  const chosen = new Set();
  for (let tries = 0; chosen.size < want && tries < 50; tries++) chosen.add(pick(options));
  return [...chosen].join(" | ");
}

const outHeader = ["id", "is_synthetic", "name", ...Object.keys(model)];
const rows = Array.from({ length: count }, (_, i) => [
  `SYN-${String(i + 1).padStart(4, "0")}`,
  "yes",
  "Synthetic",
  ...Object.values(model).map(sampleAnswer),
]);

const outDir = join(process.cwd(), "synthetic");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "waitlist-synthetic.csv"), [outHeader, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n");
console.log(`synthetic/waitlist-synthetic.csv  ${count} SYNTHETIC rows, modelled on ${real.length} real answers`);
