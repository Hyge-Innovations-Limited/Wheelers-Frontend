// Regression: the driver campaigns page sits behind the owner-controlled
// `campaigns` switch, reuses the existing admin primitives, and keeps the
// explicit one-shot launch and driver-level failure tracking visible.
// Run: node --test tests/regression/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("campaigns switch: staff/support default off, owners always on, page mapping present", () => {
  const session = read("lib/admin-session.tsx");
  assert.match(session, /"campaigns"/);
  assert.match(session, /\{ key: "campaigns", label: "Campaigns" \}/);
  assert.match(session, /STAFF: \{[^}]*campaigns: false/);
  assert.match(session, /SUPPORT: \{[^}]*campaigns: false/);
  assert.match(session, /under\("\/admin\/dashboard\/campaigns"\)\) return "campaigns"/);
});

test("layout: nav item needs campaigns and is hidden when switched off", () => {
  const layout = read("app/admin/(panel)/layout.tsx");
  assert.ok(layout.includes('href: "/admin/dashboard/campaigns"') && layout.includes('needs: "campaigns"'));
  assert.match(layout, /HIDDEN_WHEN_OFF[^;]*"campaigns"/);
});

test("campaigns page: config, preview, stats, tracking and explicit one-shot launch", () => {
  const page = read("app/admin/(panel)/dashboard/campaigns/page.tsx");
  assert.ok(page.includes('adminMay(admin, "campaigns")'));
  // Existing admin primitives, no parallel UI kit.
  for (const ui of ["PageHeader", "StatGrid", "StatCard", "Card", "Badge", "FilterTabs", "Pagination", "SearchInput", "ErrorState", "EmptyState"]) {
    assert.ok(page.includes(ui), `page uses ${ui}`);
  }
  // Activation / deactivation.
  assert.match(page, /\/activate`/);
  assert.match(page, /\/deactivate`/);
  // Explicit launch with confirmation screen; duplicate launch is guarded by hiding after launched + 409 handling.
  assert.match(page, /\/launch`/);
  assert.match(page, /confirm: true/);
  assert.match(page, /can only be launched once/);
  assert.match(page, /!campaign\.launchedAt/);
  // Notification and popup preview.
  for (const label of ["Push notification", "SMS", "In-app notification", "Driver app popup"]) {
    assert.ok(page.includes(label), `preview: ${label}`);
  }
  // Overview totals and failures.
  for (const stat of ["Audience", "SMS sent", "Push queued", "In-app queued", "Delivery failures", "Quest enrolled", "Qualified", "Popup dismissed"]) {
    assert.ok(page.includes(stat), `stat: ${stat}`);
  }
  // Driver tracking: search, filters, pagination, per-channel failure errors, quest progress & reward.
  assert.ok(page.includes("Search driver name, phone or id"));
  for (const filter of ['value: "failed"', 'value: "sms_failed"', 'value: "push_failed"', 'value: "no_phone"', 'value: "no_device"', 'value: "qualified"', 'value: "paid"']) {
    assert.ok(page.includes(filter), `filter: ${filter}`);
  }
  assert.ok(page.includes("<Pagination"));
  assert.ok(page.includes("row.sms.error") && page.includes("row.push.error"));
  assert.ok(page.includes("row.quest.rewardError"));
  // Config editing (dates, audience, quest/reward).
  for (const field of ["startsAt", "endsAt", "audience", "requiredHours", "requiredDays", "rewardAmountNgn", "questTitle", "questDescription"]) {
    assert.ok(page.includes(field), `config: ${field}`);
  }
});
