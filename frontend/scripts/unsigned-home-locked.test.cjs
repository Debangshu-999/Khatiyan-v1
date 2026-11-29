const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28: the unsigned tenant's Home shows the signed Home blurred, under the lock.
test("the locked Home shows a blurred preview with Unlocks after signing, all in blue", () => {
  const home = read("src/features/tenancy/unsigned-agreement-home.tsx");
  assert.ok(home.includes("<LockedHomePreview"), "the preview");
  assert.ok(!home.includes("Unlocks after<Text"), "the old card is gone");
  assert.ok(home.includes("{ filter: [{ blur: 6 }] }") && home.includes('filter: "blur(5px)"'), "blurred on Android and web");
  assert.ok(home.includes('<Text style={{ color: colors.primary, fontFamily: fonts.display, fontSize: 18 }}>Unlocks after signing</Text>'));
  assert.ok(home.includes('pointerEvents="none"'), "nothing in it presses");
});

test("the locked Home does not scroll", () => {
  const index = read("app/(tabs)/index.tsx");
  assert.ok(index.includes('tenantStayQuery.data?.tenancy.status === "PENDING_ACCEPTANCE"'));
  assert.ok(index.includes("{...(tenantLocked ? { scrollEnabled: false } : {})}"));
});

test("the Tenancy tab's signing steps load with the ring spinner", () => {
  const steps = read("src/features/compliance/tenant-onboarding-steps.tsx");
  assert.ok(steps.includes("<ListLoading />"));
  assert.ok(!steps.includes("<ActivityIndicator"));
});
