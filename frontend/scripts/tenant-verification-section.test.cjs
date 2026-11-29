const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// How a tenant was verified, on the tenant profile (user, 2026-10-31).
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const section = read("src/features/tenancy/tenant-verification-section.tsx");
const screen = read("app/owner-active-tenancy-detail.tsx");

test("the profile reads the record, and the dummy rows are gone", () => {
  assert.match(screen, /<TenantVerificationSection tenancyId=\{tenancyId\} \/>/);
  assert.doesNotMatch(screen, /Aadhaar verification|PAN verification/);
  assert.match(read("src/store\/services/compliance-api.ts"), /tenancies\/\$\{tenancyId\}\/identity-checks/);
});

test("nobody verified them is said plainly, and only once the record has loaded", () => {
  assert.match(section, /checks && checks\.ekycChecks\.length === 0 && !checks\.manualCheck && !checks\.verifiedBeforeKhatiyan/);
  assert.match(section, /nothingOnRecord \? \(\s+<CheckCard\s+art=\{<StatusDisc icon=\{ShieldX\} tone="bad" \/>\}\s+status="NOT VERIFIED"\s+subtitle="No identity check is on record for this stay\."\s+title="Not verified"/);
  assert.match(section, /!checks && query\.isError \? <LoadFailedCard/);
});

test("an e-KYC pass shows what the check established", () => {
  // Redesigned 2026-11-28 (user): the results as ticked chips.
  for (const fact of ["Name on Aadhaar", "Aadhaar ending", "Face check passed", "18+", "Verified on"]) {
    assert.ok(section.includes(fact), fact);
  }
});

test("a check that has not passed never reads as verified", () => {
  assert.match(section, /check\.status !== "VERIFIED"/);
  assert.match(section, /outOfAttempts \? "Not verified\. The tenant used every attempt\." : "Pending\. Waiting/);
  assert.match(section, /<AttemptsMeter granted=\{check\.attemptsGranted\} remaining=\{check\.attemptsRemaining\} \/>/);
});

// 2026-11-28 (user): no name-matched or mobile-matched chips, and the badge behind a pill.
test("no name or mobile chips, and the View badge pill for a verified tenant", () => {
  assert.ok(!section.includes("Name matched") && !section.includes("Mobile matched"));
  assert.match(section, /checks\?\.verifiedTenant \? <ViewBadgePill badge=\{checks\.verifiedTenant\} \/> : null/);
})

test("a manual check names the document and who made it", () => {
  for (const fact of ["Manual ID check", "DOCUMENT_NAMES", "Checked by", "Checked on"]) {
    assert.ok(section.includes(fact), fact);
  }
});

// 2026-11-28 (user): the status as a solid chip, green fill and white text when verified.
test("the status is a solid chip with white text", () => {
  assert.match(section, /<View style=\{\{ backgroundColor: fill, borderRadius: 999/);
  assert.match(section, /color: "#FFFFFF", fontFamily: fonts\.sansBold, fontSize: 10\.5/);
  assert.match(section, /status="VERIFIED"/);
});

test("a manual check: checked by on its own row, then age, document ending and gender", () => {
  assert.match(section, /<DetailTile icon=\{PersonArt\} label="Checked by" value=\{checker\} \/>/);
  assert.match(section, /label="Age" value=\{check\.ageChecked \? "18\+" : "-"\}/);
  assert.match(section, /label=\{`\$\{documentName\} ending`\}/);
  assert.match(section, /<ManualVerifiedArt size=\{44\} \/>/);
});

test("no semicolons in the copy", () => {
  assert.doesNotMatch(section, /(subtitle|title)="[^"]*;[^"]*"/);
});

// 2026-11-28 (user): the Aadhaar check is the offline e-Aadhaar/QR one, and a
// matching Aadhaar mobile reads Matched.
test("the Aadhaar card is named for the offline check", () => {
  assert.ok(section.includes('AADHAAR: "Aadhaar verification",'));
  assert.ok(!section.includes("Aadhaar App e-KYC"));
})
