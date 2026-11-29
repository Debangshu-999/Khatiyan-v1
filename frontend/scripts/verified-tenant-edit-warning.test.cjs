const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

// A change to name, date of birth or gender outside a tenancy removes the Verified
// tenant badge, so it is warned about first (user, 2026-11-28).
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const WARNING = "Changing this removes your Verified tenant badge. You'll need to verify again to get it back.";

function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { exports, require: () => ({}) });
  return exports;
}

test("the same name in other case or spacing is not a change", () => {
  const { sameName, badgeAtRisk } = load("src/features/account/verified-tenant-edits.ts");
  assert.equal(sameName("  riya   SEN ", "Riya Sen"), true);
  assert.equal(sameName("Riya Sengupta", "Riya Sen"), false);
  const held = { detailsLocked: false, verifiedTenant: { verifiedAt: "x" }, fullName: "Riya Sen", dateOfBirth: "2001-03-12", gender: "FEMALE" };
  assert.equal(badgeAtRisk(held, { fullName: "riya sen" }), false);
  assert.equal(badgeAtRisk(held, { fullName: "Riya Sengupta" }), true);
  assert.equal(badgeAtRisk(held, { dateOfBirth: "2001-03-21" }), true);
  assert.equal(badgeAtRisk(held, { gender: "MALE" }), true);
  assert.equal(badgeAtRisk({ ...held, verifiedTenant: null }, { fullName: "Other" }), false);
  assert.equal(badgeAtRisk({ ...held, detailsLocked: true }, { fullName: "Other" }), false);
});

test("both screens warn with the same words before a change that removes the badge", () => {
  const settings = read("app/account-settings.tsx");
  const account = read("app/(tabs)/account.tsx");
  assert.ok(read("src/features/account/verified-tenant-edits.ts").includes(WARNING));
  for (const screen of [settings, account]) {
    assert.match(screen, /badgeAtRisk\(/);
    assert.match(screen, /message=\{BADGE_EDIT_WARNING\}/);
  }
  // During a tenancy the gender is fixed whatever its source.
  assert.match(settings, /const genderLocked = held\?\.detailsLocked === true;/);
});
