const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// P3.12.a (2026-11-27): Billing analytics shows formulas like Finance.
test("billing analytics info shows formulas for its calculated numbers", () => {
  const billing = read("src/features/analytics/cards/billing-cards.tsx");
  for (const formula of [
    /formula: \["Due", "=", "Overdue \+ Due now \+ This week \+ Later"\]/,
    /formula: \["Days late", "=", "Today − Last day to pay"\]/,
    /formula: \["Collection rate", "=", \{ over: \["Collected", "Billed"\] \}, "× 100"\]/,
    /formula: \["Last day to pay", "=", "Due date \+ Grace days"\]/,
    /formula: \["Late fee", "=", "Days late × Late fee per day"\]/,
  ]) {
    assert.match(billing, formula);
  }
});

// P3.12.b (2026-11-27): the analytics info style, a term as a bold sub-heading.
test("upcoming notices and upload rules use the analytics info style", () => {
  assert.match(read("src/components/charts/chart-card.tsx"), /export function InfoPoints/);
  for (const file of ["app/owner-upcoming-notices.tsx", "src/features/uploads/upload-rules-info.tsx"]) {
    assert.match(read(file), /<InfoPoints/, file);
  }
});

// 2026-11-27: the levels live in How it works, each item's ? is a sheet named for it.
test("manager permissions: levels in How it works, no Blocked lines, an item sheet without artwork", () => {
  const screen = read("app/owner-manager-permissions.tsx");
  for (const title of ["Blocked", "View only", "View & Manage"]) {
    assert.match(screen, new RegExp(`title: "${title}",`));
  }
  assert.doesNotMatch(screen, /Blocked here means/);
  assert.match(screen, /<SheetShell onClose=\{\(\) => setOpen\(false\)\} size="content" title=\{screen\.label\}>/);
  assert.match(screen, /showStepTitles title="How permissions work"/);
  assert.match(screen, /<ScreenCovers screen=\{screen\} \/>/);
});

// 2026-11-27: a Dashboard permission per division, View only, and each item says what it covers.
test("the Dashboard permissions are their own module, read-only, and the divisions use them", () => {
  const model = read("src/features/owner/manager-access-model.ts");
  for (const resource of ["DASHBOARD_BILLING", "DASHBOARD_FINANCE", "DASHBOARD_TENANCY", "DASHBOARD_CONCERNS", "DASHBOARD_LEADS"]) {
    const at = model.indexOf(`resource: "${resource}"`);
    assert.ok(at > 0, resource);
    assert.match(model.slice(at, at + 400), /noManage: true/, resource);
  }
  const divisions = read("src/features/analytics/divisions.ts");
  assert.match(divisions, /resources: \["DASHBOARD_BILLING"\]/);
  assert.match(divisions, /resources: \["DASHBOARD_CONCERNS"\]/);
  // Each item is points, not a paragraph (2026-11-27).
  assert.match(model, /manage: \["Mark bills paid and send cash codes", "Answer payment claims"/);
  assert.match(read("app/(tabs)/index.tsx"), /guardAny\(\["DASHBOARD_LEADS"\], "Leads insights"/);
  assert.match(read("src/components/how-it-works-sheet.tsx"), /showStepTitles \? \(/);
  assert.match(read("app/owner-manager-permissions.tsx"), /if \(screen\.noManage\)/);
});
