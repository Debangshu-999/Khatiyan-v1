const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function read(file) {
  return fs.readFileSync(path.join(__dirname, "..", file), "utf8");
}

function load(file) {
  const { outputText } = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputText)(module, module.exports, require);
  return module.exports;
}

const { escalationLabel } = load("src/lib/concern-escalation.ts");

// 2026-11-27: "Escalated can't be called an escalation level."
test("the levels read Attention, Urgent and Critical", () => {
  assert.equal(escalationLabel("ATTENTION"), "Attention");
  assert.equal(escalationLabel("ESCALATED"), "Urgent");
  assert.equal(escalationLabel("CRITICAL"), "Critical");
  assert.equal(escalationLabel("NONE"), "None");
});

test("both concern detail screens use the label, not the raw token", () => {
  for (const file of ["app/concern-detail.tsx", "src/components/concern-detail-cards.tsx"]) {
    const source = read(file);
    assert.ok(source.includes("escalationLabel(concern.escalationLevel)"), file);
    assert.ok(!source.includes("humanizeToken(concern.escalationLevel)"), file);
  }
});

// 2026-11-27: "Make sure escalated concerns always land at the list top and have
// proper UI for the same."
const lib = load("src/lib/concern-escalation.ts");
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-11-27T12:00:00Z");

test("escalated concerns sort to the top, highest level first, others keep their order", () => {
  const list = [
    { id: "a", escalationLevel: "NONE" },
    { id: "b", escalationLevel: "ATTENTION" },
    { id: "c", escalationLevel: "NONE" },
    { id: "d", escalationLevel: "CRITICAL" },
    { id: "e", escalationLevel: "ESCALATED" },
  ];
  assert.deepEqual(lib.sortEscalatedFirst(list).map((item) => item.id), ["d", "e", "b", "a", "c"]);
  assert.deepEqual(list.map((item) => item.id), ["a", "b", "c", "d", "e"], "does not mutate");
});

test("the reason says how long it waited or how long since the last update", () => {
  const waiting = { createdAt: new Date(NOW - 2.5 * DAY).toISOString(), escalationLevel: "ESCALATED", status: "OPEN" };
  assert.equal(lib.escalationReason(waiting, NOW), "Waiting 2 days");
  const oneDay = { createdAt: new Date(NOW - 1.2 * DAY).toISOString(), escalationLevel: "ATTENTION", status: "UNDER_REVIEW" };
  assert.equal(lib.escalationReason(oneDay, NOW), "Waiting 1 day");
  const stalled = {
    createdAt: new Date(NOW - 20 * DAY).toISOString(),
    escalationLevel: "ESCALATED",
    inProgressAt: new Date(NOW - 9 * DAY).toISOString(),
    lastActivityAt: new Date(NOW - 6 * DAY).toISOString(),
    status: "IN_PROGRESS",
  };
  assert.equal(lib.escalationReason(stalled, NOW), "In progress for 6 days");
});

test("owner queues put escalated first and the cards carry the escalation banner", () => {
  const queues = read("app/owner-concerns.tsx");
  assert.ok(queues.includes("sortEscalatedFirst(sortLatest(myRawConcerns))"), "my queue sorts escalated first");
  assert.ok(/export function ConcernCard[\s\S]*<EscalationBanner concern=\{concern\}/.test(queues), "ConcernCard shows the banner");
  const monitor = read("app/owner-concern-monitor.tsx");
  assert.ok(monitor.includes("sortEscalatedFirst("), "monitor sorts escalated first");
  assert.ok(monitor.includes("<EscalationBanner concern={concern}"), "monitor card shows the banner");
});

// Redesigned the same day: a band flush with the card top, not a red pill in a
// red-bordered card, and the detail screen leads with its own escalation card.
test("the band is flush with the card top and the detail screen leads with the callout", () => {
  const banner = read("src/features/concerns/escalation-banner.tsx");
  assert.ok(!banner.includes("escalationCardStyle"), "no coloured card border");
  assert.ok(!/fill: colors\.danger,/.test(banner), "no solid red fill");
  const queues = read("app/owner-concerns.tsx");
  assert.ok(/<Card style=\{\{ gap: 0, overflow: "hidden", padding: 0 \}\}>\s*<EscalationBanner concern=\{concern\}( inset=\{spacing\.md\})? \/>/.test(queues));
  const detail = read("app/owner-concern-detail.tsx");
  assert.ok(detail.indexOf("<EscalationCallout concern={concern} />") < detail.indexOf("<ConcernMediaCarousel"), "callout first");
});

// 2026-11-27: "Change the icons for the three escalation levels, use proper
// vector icons that show well in the background colour."
test("each level has its own colour art, no white glyph in a filled disc", () => {
  const banner = read("src/features/concerns/escalation-banner.tsx");
  assert.ok(!banner.includes("lucide-react-native"), "no lucide glyphs");
  assert.ok(!banner.includes('color="#FFFFFF"'), "no white glyph");
  for (const art of ["AttentionArt", "UrgentArt", "CriticalArt"]) assert.ok(banner.includes(`art: ${art}`), art);
  const arts = read("src/features/concerns/escalation-art.tsx");
  for (const art of ["AttentionArt", "UrgentArt", "CriticalArt"]) assert.ok(arts.includes(`export function ${art}(`), art);
});

// 2026-11-27: the monitor and history tiles were still the old raster drawings,
// and the band's "No update for n days" was too large.
test("monitor and history tiles use colour vector art, not the old images", () => {
  const queues = read("app/owner-concerns.tsx");
  assert.ok(!queues.includes("concern-monitor.png") && !queues.includes("concern-history.png"), "no raster art");
  assert.ok(queues.includes("<ConcernMonitorArt") && queues.includes("<ConcernHistoryArt"), "vector art");
  const arts = read("src/features/concerns/concern-route-art.tsx");
  assert.ok(arts.includes("export function ConcernMonitorArt(") && arts.includes("export function ConcernHistoryArt("));
});

test("the band's reason is smaller than before", () => {
  const banner = read("src/features/concerns/escalation-banner.tsx");
  const sizes = [...banner.matchAll(/escalationReason\(concern\)/g)].length;
  assert.equal(sizes, 2);
  assert.ok(!banner.includes("fontSize: 13.5"), "no 13.5 reason text left");
});

// 2026-11-27: some cards wrapped the three fact pills onto two rows. All three
// stay on one row (each may shrink), the images line goes under it, and View is
// the purple gradient.
test("the three fact pills share one row and the images line sits under it", () => {
  const meta = read("src/features/concerns/concern-meta-row.tsx");
  assert.ok(!meta.includes('flexWrap: "wrap"'), "no wrapping");
  assert.ok(/flexShrink: 1/.test(meta), "pills shrink to fit");
  assert.ok(meta.indexOf("<MetaPill icon={Clock3}") < meta.indexOf("No images"), "images line after the pills");
  assert.ok(/<\/View>\s*\{photoCount > 0/.test(meta), "images line outside the pill row");
});

test("View on the owner concern cards is the purple gradient", () => {
  const queues = read("app/owner-concerns.tsx");
  assert.ok(queues.includes('variant={viewing ? "gradient" : "primary"}'));
  const monitor = read("app/owner-concern-monitor.tsx");
  assert.ok(monitor.includes('label="View detail" onPress={onOpen} variant="gradient"'));
});
