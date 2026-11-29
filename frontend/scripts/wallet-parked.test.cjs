const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28 (user): the wallet is parked until something can use the money. Aadhaar
// is checked offline for free and PAN is out, so nothing is charged. The switch hides
// it; the screens and the server stay, for the day it comes back.
test("the wallet is switched off and its Home tiles hide behind the switch", () => {
  assert.match(read("src/config/features.ts"), /export const WALLET_ENABLED = false;/);
  const home = read("app/(tabs)/index.tsx");
  const tiles = home.match(/<ServiceBalanceCard /g) ?? [];
  assert.equal(tiles.length, 2);
  assert.equal((home.match(/WALLET_ENABLED && workspaceRole === "Owner" \? \(\s*<ServiceBalanceCard/g) ?? []).length, 2);
});

// 2026-11-28 (user): with paid checks parked there is nothing to grant attempts for,
// so the pending card's Verification button goes with them.
test("the pending card's Verification button hides while paid checks are parked", () => {
  const tenancy = read("app/owner-tenancy.tsx");
  assert.ok(tenancy.includes('onProvideAttempts={WALLET_ENABLED && canManage("TENANCY_CREATE") ? () => setAttemptsFor(tenancy) : undefined}'));
});
