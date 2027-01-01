// The admin sidebar as each admin arranges it (Timi, 1 Jan 2027): drag up and down or into Others.
// Run: node --test tests/regression/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname, "../..");

function load(storage) {
  const src = fs.readFileSync(path.join(root, "lib/admin-nav.ts"), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "localStorage", js)(m, m.exports, storage);
  return m.exports;
}
const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data }; };
const items = ["a", "b", "c", "d", "e"].map((href) => ({ href }));
const hrefs = (list) => list.map((x) => x.href);

test("no layout saved: the usual menu, Others empty", () => {
  const { arrangeNav } = load(memory());
  const { main, others } = arrangeNav(items, { order: [], others: [] });
  assert.deepStrictEqual(hrefs(main), ["a", "b", "c", "d", "e"]);
  assert.deepStrictEqual(others, []);
});

test("drag into Others, reorder inside it, drag back out before an item", () => {
  const { arrangeNav, moveNav } = load(memory());
  let layout = moveNav(items, { order: [], others: [] }, "b", { to: "others" });
  layout = moveNav(items, layout, "d", { to: "others", before: "b" });
  let view = arrangeNav(items, layout);
  assert.deepStrictEqual(hrefs(view.main), ["a", "c", "e"]);
  assert.deepStrictEqual(hrefs(view.others), ["d", "b"]);
  layout = moveNav(items, layout, "b", { to: "main", before: "a" });
  view = arrangeNav(items, layout);
  assert.deepStrictEqual(hrefs(view.main), ["b", "a", "c", "e"]);
  assert.deepStrictEqual(hrefs(view.others), ["d"]);
  layout = moveNav(items, layout, "a", { to: "main" });
  assert.deepStrictEqual(hrefs(arrangeNav(items, layout).main), ["b", "c", "e", "a"], "dropped at the bottom");
});

test("a new page shows after its usual neighbour; a page the admin lost drops out and keeps its Others place", () => {
  const { arrangeNav, moveNav } = load(memory());
  const layout = moveNav(items, { order: ["e", "d", "c", "b", "a"], others: [] }, "c", { to: "others" });
  const withNew = [...items.slice(0, 2), { href: "new" }, ...items.slice(2)];
  assert.deepStrictEqual(hrefs(arrangeNav(withNew, layout).main), ["e", "d", "b", "new", "a"]);
  const lost = items.filter((x) => x.href !== "c");
  const after = moveNav(lost, layout, "a", { to: "others" });
  assert.ok(after.others.includes("c"), "c waits in Others for when it comes back");
  assert.deepStrictEqual(hrefs(arrangeNav(lost, after).others), ["a"]);
});

test("saved per admin in this browser; junk reads as no layout", () => {
  const store = memory();
  const { saveNavLayout, loadNavLayout } = load(store);
  saveNavLayout("Timi", { order: ["b", "a"], others: ["c"] });
  assert.deepStrictEqual(loadNavLayout("timi"), { order: ["b", "a"], others: ["c"] });
  assert.deepStrictEqual(loadNavLayout("ike"), { order: [], others: [] });
  store.setItem("wheelers_admin_nav:juwon", "{not json");
  assert.deepStrictEqual(loadNavLayout("juwon"), { order: [], others: [] });
});
