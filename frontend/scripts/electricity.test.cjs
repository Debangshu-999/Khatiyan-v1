const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const screen = read("app/owner-electricity.tsx");
const diagram = read("src/features/billing/electricity-how-it-works.tsx");
const api = read("src/store/services/electricity-api.ts");
const unitsSheet = read("src/features/billing/electricity-units-sheet.tsx");

// Electricity billing (P1.6.d, user 2026-11-22). The money rules live on the
// server and are tested there. These pin what the screens promise.

test("Electricity is a tool in Home's Property Tools, in the loaded and loading layouts", () => {
  const home = read("app/(tabs)/index.tsx");
  // One card of tools, four to a row, in the loaded and loading layouts (user, 2026-11-22).
  assert.match(home, /\{ artwork: HOME_TOOL_ARTWORK\.electricity, label: "Electricity", route: "\/owner-electricity" \}/);
  assert.equal((home.match(/<PropertyToolsCard /g) ?? []).length, 2);
  assert.doesNotMatch(home, /<Section title="Property Tools">/);
  assert.match(read("app/_layout.tsx"), /name="owner-electricity"/);
  assert.match(read("src/features/owner/route-gates.tsx"), /"\/owner-electricity": \{ label: "Electricity", resource: "BILLING_CYCLES" \}/);
});

test("Off is not an empty state: the animated how-it-works diagram and the private meter note", () => {
  assert.match(screen, /mode === "OFF" \? \([\s\S]{0,80}<PrivateMeterNote \/>[\s\S]{0,40}<ElectricityHowItWorks \/>/);
  assert.doesNotMatch(screen, /EmptyState/);
  assert.match(screen, /Use only if your property has no prepaid meter service such as Urjavi or Qube/);
  // Plays once per visit (user, 2026-11-22): a timeout per step, never a repeating interval.
  assert.match(diagram, /setTimeout\(\(\) => setStep\(\(current\) => current \+ 1\)/);
  assert.doesNotMatch(diagram, /% STEPS/);
  assert.match(diagram, /Units × rate per unit = room's total/);
  assert.match(diagram, /Animated\.timing/);
});

test("one mode at a time: Off, Per room and Fixed", () => {
  assert.match(screen, /\{ line: "Not billed", mode: "OFF", title: "Off" \}/);
  assert.match(screen, /\{ line: "Units × rate", mode: "UNITS", title: "Per room" \}/);
  assert.match(screen, /\{ line: "Set amount", mode: "FIXED", title: "Fixed" \}/);
});

test("units are a 24-hour draft with optional meter photos and a live split by days", () => {
  assert.match(unitsSheet, /target="METER_PHOTO"/);
  assert.match(screen, /Bills go out 24 hours after you save/);
  assert.doesNotMatch(unitsSheet, /<SheetPoints /);
  assert.match(unitsSheet, /of \$\{allDays\} \$\{allDays === 1 \? "day" : "days"\}/);
  assert.match(unitsSheet, /Period: /);
});

test("Per room asks the day billing starts from, and it can change", () => {
  assert.match(screen, /if \(next === "UNITS"\) \{\s*setStartOpen\(true\);/);
  assert.match(screen, /title="Billing start"/);
  assert.match(screen, /maximum=\{shiftIso\(today, 90\)\} minimum=\{shiftIso\(today, -60\)\}/);
  assert.match(api, /startsOn\?: string \| null/);
  assert.match(api, /\/drafts`/);
  assert.match(api, /\/preview`/);
});

test("no copy in the electricity screens uses a semicolon", () => {
  for (const source of [screen, diagram, unitsSheet]) {
    const strings = source.match(/"[^"\n]*"|`[^`\n]*`|>[^<>{}\n]+</g) ?? [];
    for (const text of strings) assert.doesNotMatch(text, /[A-Za-z]; [A-Za-z]/, text);
  }
});
