const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-27, the concern screen: no Attention/Urgent/Critical row under the red
// section, the action buttons a pinned footer, a new Release icon, content higher.
test("the escalation card has no level row", () => {
  const banner = read("src/features/concerns/escalation-banner.tsx");
  const callout = banner.slice(banner.indexOf("export function EscalationCallout"));
  assert.ok(!callout.includes("EscalationLevelMeter"), "no meter");
  assert.ok(!callout.includes("LEVELS.map"), "no named steps");
});

test("the concern screen's actions are a pinned footer", () => {
  const detail = read("app/owner-concern-detail.tsx");
  assert.ok(detail.includes("<PinnedFooter"), "pinned footer");
  const footer = detail.slice(detail.indexOf("<PinnedFooter"));
  assert.ok(footer.includes('label="Release"') && footer.includes('label="Resolve"'), "Release and Resolve in it");
  assert.ok(!detail.includes("RotateCcw"), "new Release icon");
  assert.ok(detail.includes("icon={Undo2} label=\"Release\""), "Release is the curved back arrow");
  assert.ok(detail.includes("paddingTop: spacing.xs"), "content moved up");
});

// The queues: compact cards, infinite scroll instead of the pager in both tabs.
test("both queue tabs scroll for more instead of paging", () => {
  const queues = read("app/owner-concerns.tsx");
  const screen = queues.slice(0, queues.indexOf("function ConcernQueueTabs"));
  assert.ok(!screen.includes("<PaginationBar"), "no pager in the tabs");
  assert.ok(screen.includes("onScroll="), "scroll grows the list");
  assert.ok(screen.includes("propertyConcerns.slice(0, propertyShown)") && screen.includes("myVisibleConcerns.slice(0, myShown)"));
  assert.ok((screen.match(/<ListEnd /g) ?? []).length === 2, "an end line in each tab");
});

test("the concern card is compact", () => {
  const queues = read("app/owner-concerns.tsx");
  const card = queues.slice(queues.indexOf("export function ConcernCard"), queues.indexOf("function HistoryModal"));
  assert.ok(card.includes("padding: spacing.md"), "md padding");
  assert.ok(card.includes("fontSize: 18"), "smaller title");
  assert.ok(card.includes("<ActionButton compact"), "compact button");
  assert.ok(card.includes("inset={spacing.md}"), "band matches the padding");
});

// 2026-11-27: the status note sits on the screen itself, not inside a card box.
test("the status note input and its button are not boxed in a card", () => {
  const detail = read("app/owner-concern-detail.tsx");
  const at = detail.indexOf('label="Status note (shared with tenant)"');
  const before = detail.slice(Math.max(0, at - 300), at);
  assert.ok(!before.includes("<Card>"), "no card round the status note");
});

// 2026-11-27: Review on the card is blue with white text; on the concern screen
// Assign (just "Assign", its own gradient) comes first; the manager picker is
// full width with redesigned rows.
test("Review on the concern card is the blue fill", () => {
  const queues = read("app/owner-concerns.tsx");
  assert.ok(queues.includes('variant={viewing ? "gradient" : "primary"}'));
});

test("Assign leads the footer with its own gradient and Mark in review follows", () => {
  const detail = read("app/owner-concern-detail.tsx");
  const footer = detail.slice(detail.indexOf("<PinnedFooter"));
  assert.ok(footer.indexOf('label="Assign"') > -1 && footer.indexOf('label="Assign"') < footer.indexOf('label="Mark in review"'));
  assert.ok(/label="Assign"[\s\S]{0,200}variant="gradientTeal"/.test(footer));
  const ui = read("src/features/owner/owner-ui.tsx");
  assert.ok(ui.includes('| "gradientTeal"'));
});

test("the manager picker is a full-width sheet with avatar rows", () => {
  const detail = read("app/owner-concern-detail.tsx");
  const modal = detail.slice(detail.indexOf("function AssignConcernModal"), detail.indexOf("function ConcernMediaCarousel"));
  assert.ok(!modal.includes('justifyContent: "flex-end", padding: spacing.lg'), "no inset round the sheet");
  assert.ok(modal.includes("borderTopLeftRadius"), "sheet flush with the bottom edge");
  assert.ok(modal.includes("<InitialsAvatar"), "avatar per manager");
});

// 2026-11-27: Resolve concern is a bottom-up sheet, Release asks first, and
// Release has a fill of its own (the purple gradient, beside the blue Resolve).
test("Resolve concern opens as a bottom-up sheet", () => {
  const detail = read("app/owner-concern-detail.tsx");
  assert.ok(!detail.includes("<CenterModal"), "no centre modal");
  assert.ok(/<SheetShell[\s\S]{0,600}title="Resolve concern"/.test(detail), "a SheetShell titled Resolve concern");
});

test("Release asks for confirmation and has its own fill", () => {
  const detail = read("app/owner-concern-detail.tsx");
  assert.ok(detail.includes('icon={Undo2} label="Release" onPress={() => setReleaseConfirm(true)} variant="gradient"'));
  assert.ok(/<ConfirmDialog[\s\S]{0,400}confirmLabel="Release"[\s\S]{0,400}changeStatus\("OPEN"\)/.test(detail));
});
