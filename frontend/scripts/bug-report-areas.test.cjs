const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// Report a problem (2026-11-28): where the problem is, from a list fitted to the account.
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
function load(file, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { exports, __DEV__: false, require: (name) => {
    assert.ok(name in dependencies, `Unexpected dependency ${name}`);
    return dependencies[name];
  } });
  return exports;
}

const OWNER_MODULES = [
  { key: "tenancy", title: "Tenancy" },
  { key: "billing", title: "Billing" },
  { key: "property", title: "Property" },
  { key: "leads", title: "Leads" },
];
const { bugReportAreas } = load("src/features/support/bug-report-areas.ts", {
  "@/features/owner/owner-modules": { OWNER_MODULES },
});
const keys = (list) => [...list.map((area) => area.key)]; // out of the vm realm, for deepEqual

test("an owner picks from the tabs and every Manage module, and Other comes last", () => {
  const owner = bugReportAreas("owner");
  assert.ok(keys(owner).includes("module:billing"));
  assert.equal(owner.find((area) => area.key === "module:billing").label, "Billing");
  assert.ok(keys(owner).includes("owner") && keys(owner).includes("account"));
  assert.equal(owner.at(-1).key, "other");
});

test("a manager sees the owner's list", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(bugReportAreas("manager"))), JSON.parse(JSON.stringify(bugReportAreas("owner"))));
});

test("a tenant picks from the tenant screens, with no Manage modules", () => {
  const tenant = bugReportAreas("tenant");
  assert.ok(keys(tenant).includes("bills"));
  assert.ok(keys(tenant).includes("tenancy"));
  assert.ok(!keys(tenant).some((key) => key.startsWith("module:")));
  assert.equal(tenant.at(-1).key, "other");
});

test("with no account yet: Home, Discovery, Chats, Account, Other", () => {
  assert.deepEqual(keys(bugReportAreas(null)), ["home", "discovery", "chat", "account", "other"]);
});

test("keys are unique in every list", () => {
  for (const account of ["owner", "manager", "tenant", null]) {
    const list = keys(bugReportAreas(account));
    assert.equal(new Set(list).size, list.length, String(account));
  }
});

test("the app can send a report and upload its photos", () => {
  const api = read("src/store/services/support-api.ts");
  assert.match(api, /\/api\/v1\/support\/bug-reports/);
  assert.match(api, /useSubmitBugReportMutation/);
  assert.match(read("src/features/uploads/upload-asset.ts"), /\| "BUG_REPORT_PHOTO"/);
  const context = read("src/features/support/device-context.ts");
  assert.match(context, /expo-device/);
  assert.match(context, /expo-constants/);
});
