const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

// The owner uses the tenant's Verified tenant badge at onboarding (user, 2026-11-28).
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("the lookup carries the badge and the onboarding offers it as a route", () => {
  assert.match(read("src/store/services/tenancy-api.ts"), /verifiedTenant: VerifiedTenantBadge \| null;/);
  const screen = read("app/owner-onboard-tenant.tsx");
  assert.match(screen, /type VerificationMode = "MANUAL" \| "KYC" \| "BADGE";/);
  assert.match(screen, /const badgeOnOffer = !isDaily && !fromBooking \? \(lookup\?\.verifiedTenant \?\? null\) : null;/);
  // The badge's Aadhaar verified card is the choice, the badge under it (user, 2026-11-29).
  // Inside KYC verification, shown by default for a Verified tenant (user, 2026-11-29).
  assert.match(screen, /onPress=\{\(\) => setVerificationMode\(badgeOnOffer \? "BADGE" : "KYC"\)\}/);
  assert.doesNotMatch(screen, /<BadgeAadhaarCard badge=\{badgeOnOffer\} onPress=/, "not on the method list");
  // A card of its own under KYC, no blue ring; the ticked check says it is chosen (2026-11-29).
  assert.match(screen, /<BadgeAadhaarCard badge=\{badgeOnOffer\} \/>/);
  assert.match(screen, /<VerificationServicePicker onToggle=\{\(\) => \{\}\} order=\{\{ AADHAAR: 1 \}\} \/>/);
  assert.match(screen, /verifiedTenant=\{Boolean\(lookup\.badgeHolder \|\| lookup\.verifiedTenant\)\}/, "the green badge on every number search (2026-11-29)");
});

test("choosing it sends the badge and no check, and nothing else to fill", () => {
  const screen = read("app/owner-onboard-tenant.tsx");
  assert.equal((screen.match(/useVerifiedTenantBadge: verificationMode === "BADGE"/g) ?? []).length, 2);
  assert.match(screen, /const idCheckPayload = verificationMode === "KYC" \|\| verificationMode === "BADGE" \|\| verifiedBefore \? null : manualIdCheck;/);
  const { identityErrors } = (() => {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(read("src/features/compliance/onboarding-validation.ts"), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    } }).outputText, { exports, require: () => ({}) });
    return exports;
  })();
  assert.deepEqual({ ...identityErrors({ mode: "BADGE", dob: "", gender: null, documentType: null, lastFour: "", verificationAttempts: [], today: "2026-11-28" }) }, {});
  assert.match(read("src/features/owner/onboard-verify-ui.tsx"), /BADGE: \{ art: VerifiedTenantBadgeArt/);
});

test("the tenant profile titles a badge-made check Verified tenant", () => {
  const section = read("src/features/tenancy/tenant-verification-section.tsx");
  assert.match(section, /fromBadge\s*\?\s*"Verified tenant"/);
  assert.match(section, /\? "Aadhaar verified"/, "a passed Aadhaar check reads Aadhaar verified (2026-11-29)");
  assert.match(section, /export function BadgeAadhaarCard\(/);
  assert.match(read("src/store/services/verification-api.ts"), /fromBadge: boolean;/);
});
