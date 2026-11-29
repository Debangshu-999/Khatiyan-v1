const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Report a problem (2026-11-28): a row in Account settings opens a full screen; after
// sending, only a thank-you state. The reference code is never shown (user).
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Account settings carries a Report a problem row that opens the screen", () => {
  const settings = read("app/account-settings.tsx");
  assert.match(settings, /title="Report a problem"/);
  assert.match(settings, /Tell us what went wrong\. We read every report\./);
  assert.match(settings, /router\.push\("\/report-problem"\)/);
  assert.match(read("app/_layout.tsx"), /name="report-problem"/);
});

test("the screen picks the area from the account's list and takes up to three photos", () => {
  const screen = read("app/report-problem.tsx");
  assert.match(screen, /bugReportAreas\(/);
  assert.match(screen, /target="BUG_REPORT_PHOTO"/);
  assert.match(screen, /max=\{BUG_REPORT_MAX_PHOTOS\}/);
  assert.match(read("src/store/services/support-api.ts"), /BUG_REPORT_MAX_PHOTOS = 3/);
  assert.match(screen, /bugReportContext\(\)/);
  assert.match(screen, /\/ \{BUG_REPORT_MAX_LENGTH\}/);
});

// 2026-11-28 (user): the area list opens in a bottom-up sheet, labelled "Locate the problem",
// the description is "Describe your issue" with no box round it, and photos use Record damage's card.
test("the area opens in a sheet, the description stands alone, photos use the damage card", () => {
  const screen = read("app/report-problem.tsx");
  assert.match(screen, /<SheetShell[^\n]*title="Locate the problem"/);
  assert.ok(!screen.includes("<SelectField"));
  assert.ok(!screen.includes("Where is the problem"));
  assert.match(screen, /label="Describe your issue"/);
  // Both in one card, the area's box drawn as the description's (user, 2026-11-28).
  const card = screen.slice(screen.indexOf("<FormCard>"), screen.indexOf("</FormCard>"));
  assert.ok(card.includes("Locate the problem") && card.includes('label="Describe your issue"'));
  assert.match(card, /borderRadius: 14,\s+borderWidth: 1\.5,/);
  // The ⓘ line in the footer, above Send.
  const footer = screen.slice(screen.lastIndexOf("<PinnedFooter>"));
  assert.ok(footer.indexOf("Your app version and phone model are sent with it.") < footer.indexOf('label={sending ?'));
  assert.ok(footer.indexOf("Your app version and phone model are sent with it.") > 0);
  assert.match(screen, /<PhotoCard /);
  assert.match(read("src/features/damage/record-damage-sheet.tsx"), /export function PhotoCard\(/);
  const settings = read("app/account-settings.tsx");
  assert.match(settings, /title="Help & support"/);
  assert.match(settings, /icon=\{BugArt\}/);
});

test("after sending, only the thank-you state, and never the reference code", () => {
  const screen = read("app/report-problem.tsx");
  assert.match(screen, /Thanks, we've got it/);
  assert.match(screen, /Report another/);
  // Redesigned tick, centred, and the purple gradient fill (user, 2026-11-28).
  assert.match(screen, /<SentTickArt size=/);
  assert.match(screen, /label="Report another" onPress=\{startAgain\} variant="gradient"/);
  assert.match(screen, /flex: 1, gap: spacing\.sm, justifyContent: "center"/);
  assert.ok(!/referenceCode|BUG-/.test(screen));
});

test("sendIsDisabledWhileSending", () => {
  const screen = read("app/report-problem.tsx");
  const button = screen.slice(screen.indexOf('label={sending ? "Sending…" : "Send report"}') - 300);
  assert.match(screen, /const sending = submitState\.isLoading;/);
  assert.match(button.slice(0, 400), /disabled=\{sending \|\| form\.blocked\}/);
});

test("app copy has no semicolons", () => {
  const strings = read("app/report-problem.tsx").match(/"[^"\n]*"/g) ?? [];
  assert.ok(!strings.some((text) => /[A-Za-z];/.test(text)), strings.filter((text) => text.includes(";")).join(", "));
});
