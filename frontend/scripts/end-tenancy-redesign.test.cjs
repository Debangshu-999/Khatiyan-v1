const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "app/owner-end-tenancy.tsx"), "utf8");

// 2026-11-27: the End tenancy screen redesigned: buttons, icons, sections, everything.
test("a summary card of who is leaving leads the screen", () => {
  assert.ok(source.includes("<ExitSummaryCard"), "summary card");
  assert.ok(source.indexOf("<ExitSummaryCard") < source.indexOf("<HorizontalCardCarousel"), "before the status deck");
});

test("each section opens with colour art, its title and a full-width rule", () => {
  for (const art of ["DepositArt", "UnpaidBillArt", "MoveOutChecklistArt", "EndedTenancyArt", "PaidBillArt"]) {
    const heads = source.split("<SectionHead").slice(1).map((chunk) => chunk.slice(0, 300));
    assert.ok(heads.some((head) => head.includes(`art={${art}}`)), art);
  }
  assert.ok(!source.includes("<StepLabel"), "the old step label is gone");
});

test("no pale blue fills: info panels, the balance and the choices", () => {
  assert.ok(!source.includes("colors.primarySoft"), "no primarySoft anywhere on the screen");
});

test("the info panels carry colour art, not a drawn badge", () => {
  const panel = source.slice(source.indexOf("function ExitInfoPanel"), source.indexOf("function ExitChoiceRow"));
  assert.ok(panel.includes("<PanelArt size={34} />"));
  assert.ok(!panel.includes("<Shield"), "no shield-and-i badge");
});

test("Open deposit manager is the purple gradient with a wallet icon", () => {
  assert.match(source, /icon=\{Wallet\}\s+label="Open deposit manager"[\s\S]{0,160}variant="gradient"/);
});

test("checklist items are rows, with no done count (user, 2026-11-27)", () => {
  assert.ok(!source.includes("checked of"), "no count chip");
  assert.ok(source.includes("It does not hold up the exit and can be skipped for now."), "the skip line");
  const row = source.slice(source.indexOf("function CheckRow"), source.indexOf("function formatDate"));
  assert.ok(row.includes("borderRadius: radii.card"), "a bordered row");
});
