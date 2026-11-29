const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Verified tenant on the Account tab (user, 2026-11-28): the green badge beside the
// name, "Verified tenant" under it during a tenancy, the Aadhaar verification card
// under Email, and the badge modal.
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const account = () => read("app/(tabs)/account.tsx");

test("during a locked tenancy with the badge the pencil goes and the role reads Verified tenant", () => {
  const screen = account();
  assert.match(screen, /const nameLocked = identity\?\.detailsLocked === true;/);
  assert.match(screen, /\{nameLocked \? null : \(\s*<AnimatedPressable\s+accessibilityLabel="Edit name"/);
  assert.match(screen, /verifiedTenant && nameLocked \? "Verified tenant" : accessLabel/);
});

test("the badge beside the name is the green BadgeCheck and opens the modal", () => {
  const screen = account();
  assert.match(screen, /<BadgeCheck[^>]*fill="#4ADE80"/);
  assert.match(screen, /accessibilityLabel="Verified tenant badge"/);
  assert.match(screen, /<VerifiedTenantModal/);
});

// 2026-11-28 (user): its own section above Share details, the upload option or the verified card.
test("Aadhaar verification is a section above Share details", () => {
  const screen = account();
  const section = screen.indexOf("<AadhaarVerificationSection");
  assert.ok(section > 0 && section < screen.indexOf("<EnquiryReplySettings"), "above Share details");
  assert.ok(!screen.includes('label="Aadhaar verification"'), "no longer a row under Email");
  assert.match(screen, /canVerify=\{badgeQuery\.data\?\.canVerify === true\}/);
  const card = read("src/features/account/aadhaar-verification-section.tsx");
  assert.match(card, /<IdentityCardArt size=\{68\} status="verified" \/>/);
  assert.match(card, /<IdentityCardArt size=\{72\} status="upload" \/>/);
  assert.match(card, /router\.push\("\/verify-aadhaar"\)/);
  assert.match(card, /Aadhaar verified on/);
  // The check on a screen of its own, with the flow's footer host.
  const route = read("app/verify-aadhaar.tsx");
  assert.match(route, /<AadhaarFileCheckFlow[\s\S]{0,200}submit=\{/);
  assert.match(route, /<FooterSlotHost \/>/);
  assert.match(read("app/_layout.tsx"), /name="verify-aadhaar"/);
});

test("the modal shows the badge drawing and the verified details", () => {
  const modal = read("src/features/account/verified-tenant-modal.tsx");
  assert.match(modal, /<VerifiedTenantBadgeArt/);
  // No title, "Aadhaar verified on", the details as cards (user, 2026-11-28).
  assert.match(modal, /title=""/);
  for (const text of ["Verified tenant", "Aadhaar verified on", "Verified name", "Date of birth", "Gender", "Matched"]) {
    assert.ok(modal.includes(text), text);
  }
  const art = read("src/features/account/verified-tenant-badge-art.tsx");
  assert.match(art, /viewBox="0 0 120 134"/);
  assert.match(art, /#F5B83D/);
});

test("the flow can run the account check instead of a tenancy one", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.match(flow, /submit\?: \(input: \{ fileBase64: string; password\?: string \}\) => Promise<\{ passed: boolean; refusal: string \| null \}>/);
  const api = read("src/store/services/verification-api.ts");
  assert.match(api, /\/api\/v1\/me\/verified-tenant\/aadhaar-file/);
  assert.match(api, /useGetVerifiedTenantQuery/);
  assert.match(read("src/store/services/auth-api.ts"), /verifiedTenant: VerifiedTenantBadge \| null;/);
});
