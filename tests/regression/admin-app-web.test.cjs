// Regression: on the plain web (no window.WheelersAdminApp) the admin push bridge makes no calls,
// sign-out is not delayed, and no public route imports it. Run: node --test tests/regression/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname, "../..");

function load(windowObj) {
  const src = fs.readFileSync(path.join(root, "lib/admin-app.ts"), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls = [];
  const api = { adminFetch: (...a) => { calls.push(a); return new Promise((_, rej) => a[1]?.signal?.addEventListener("abort", () => rej(new Error("aborted")))); }, getToken: () => "t", sessionExpiresAt: () => null };
  const m = { exports: {} };
  const posted = [];
  const win = Object.assign(new EventTarget(), windowObj || {}, { ReactNativeWebView: undefined });
  new Function("require", "module", "exports", "window", "sessionStorage", "fetch", js)(
    (id) => { if (id === "@/lib/admin-api") return api; throw new Error(id); },
    m, m.exports, win, undefined, async (...a) => { calls.push(a); throw new Error("API down"); });
  return { lib: m.exports, calls, posted };
}

test("web: every bridge call is a no-op and sign-out returns fast with API down", async () => {
  const { lib, calls } = load();
  assert.strictEqual(lib.adminApp(), null);
  lib.askAppForPush();
  lib.forgetAppPush();
  await lib.registerAppPush("admin1");
  const t0 = Date.now();
  await lib.unregisterAppPush();
  assert.ok(Date.now() - t0 < 500, "sign-out must not wait on the web");
  assert.strictEqual(calls.length, 0, "no network call on the plain web");
});

test("in the app with the API down, sign-out is capped under 4.5 s", async () => {
  const { lib, calls } = load({ WheelersAdminApp: { platform: "ios", deviceName: "x", pushToken: "tok" } });
  const t0 = Date.now();
  await lib.unregisterAppPush();
  const took = Date.now() - t0;
  assert.ok(took >= 2000 && took < 4500, `took ${took}`);
  assert.strictEqual(calls.length, 1);
});

test("no public route imports lib/admin-app or the Notifications card", () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = [...walk(path.join(root, "app")), ...walk(path.join(root, "components"))].filter((f) => /\.(ts|tsx)$/.test(f));
  const hits = files.filter((f) => /admin-app|app-notifications/.test(fs.readFileSync(f, "utf8")) && !/[\\/]admin[\\/]|[\\/]\(panel\)[\\/]/.test(f.replace(root, "")));
  assert.deepStrictEqual(hits.map((f) => path.relative(root, f)), []);
});

test("new admin.css phone rules sit inside the 768 px block; studio ones in the 760 px block", () => {
  const css = fs.readFileSync(path.join(root, "styles/admin.css"), "utf8");
  const i = css.indexOf("@media (max-width: 768px)"), j = css.indexOf("@media (max-width: 560px)");
  const block = css.slice(i, j);
  assert.ok(block.includes(".admin-nav-link { min-height: 44px; }"));
  assert.ok(block.includes("font-size: 16px !important"));
  assert.ok(!css.slice(0, i).includes("min-height: 44px; }\n  .admin-nav"), "no 44 px rule before the block");
  const st = fs.readFileSync(path.join(root, "styles/studio.css"), "utf8");
  const k = st.indexOf("@media (max-width: 760px)");
  assert.ok(st.indexOf(".studio-search, .studio-inline-select") > k);
});
