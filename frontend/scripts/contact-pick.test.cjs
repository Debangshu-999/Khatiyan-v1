const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { exports, require: (name) => assert.fail(`Unexpected dependency ${name}`) });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const rules = load("src/features/contacts/contact-phone.ts");
const button = read("src/features/contacts/contact-pick-button.tsx");

// Picking a number from the phone's contacts (user, 2026-11-15, after Blinkit).
test("every way a contact stores an Indian mobile comes out as 10 digits", () => {
  for (const raw of ["+91 98765 43210", "+919876543210", "919876543210", "098765 43210", "98765-43210", "(987) 654-3210", "0919876543210"]) {
    assert.equal(rules.indianMobileFrom(raw), "9876543210", raw);
  }
});

test("landlines, foreign numbers, short and empty ones are refused", () => {
  for (const raw of ["033 2464 1234", "+1 212 345 6789", "+44 7700 900123", "12345", "", null, undefined, "5876543210"]) {
    assert.equal(rules.indianMobileFrom(raw), null, String(raw));
  }
});

test("one usable number fills the field, several ask which, none says so", () => {
  assert.deepEqual(plain(rules.settlePick("Asha", [{ label: "mobile", number: "+91 98765 43210" }, { label: "home", number: "033 2464 1234" }])),
    { kind: "one", name: "Asha", phone: "9876543210" });
  assert.deepEqual(plain(rules.settlePick("Asha", [{ label: "mobile", number: "9876543210" }, { label: "work", number: "+91 91234 56789" }])),
    { kind: "several", name: "Asha", numbers: [{ label: "Mobile", phone: "9876543210" }, { label: "Work", phone: "9123456789" }] });
  assert.deepEqual(plain(rules.settlePick("Asha", [{ label: "home", number: "033 2464 1234" }])), { kind: "no-number", name: "Asha" });
});

test("the same number saved twice is offered once", () => {
  assert.deepEqual(plain(rules.usableNumbers([{ label: "mobile", number: "9876543210" }, { label: "other", number: "+91 98765 43210" }])),
    [{ label: "Mobile", phone: "9876543210" }]);
});

test("the button explains before Android asks, never shows on the web, and sends only the picked number", () => {
  assert.match(button, /if \(Platform\.OS === "web"\) return null;/);
  assert.match(button, /if \(permission\.granted\) await openPicker\(\);\s*else if \(permission\.canAskAgain\) setExplaining\(true\);\s*else setNotice\(blocked\);/);
  assert.match(button, /title="Read contacts"/);
  assert.match(button, /Contact\.presentPicker\(\)/);
  assert.doesNotMatch(button, /Contact\.getAll/);
});

test("both lookups carry the button, and a picked name only fills a new person's empty name", () => {
  const manager = read("app/owner-add-manager.tsx");
  const tenant = read("app/owner-onboard-tenant.tsx");
  assert.match(manager, /trailing=\{<ContactPickButton onPicked=\{\(picked, name\) => \{ changePhone\(picked\); setPickedName\(name\); \}\} \/>\}/);
  assert.match(tenant, /trailing=\{<ContactPickButton onPicked=\{\(picked, name\) => \{ handlePhoneChange\(picked\); setPickedName\(name\); \}\} \/>\}/);
  assert.match(manager, /\} else if \(!result\.exists && pickedName\.trim\(\)\) \{/);
  assert.match(tenant, /\} else if \(res\.canOnboard && !res\.exists && pickedName\.trim\(\)\) \{/);
});

test("the app reads contacts only: the write permission is blocked", () => {
  const app = JSON.parse(read("app.json")).expo;
  assert.ok(app.android.blockedPermissions.includes("android.permission.WRITE_CONTACTS"));
  assert.ok(app.plugins.some((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === "expo-contacts"));
});
