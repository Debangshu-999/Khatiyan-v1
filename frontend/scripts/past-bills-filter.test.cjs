const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function declaration(file, name) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(__dirname, "..", file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fn = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name);
  return fn.getText(source);
}

const code = ts.transpileModule([
  declaration("src/store/services/billing-api.ts", "isDamageBill"),
  declaration("src/store/services/billing-api.ts", "isElectricityBill"),
  declaration("src/store/services/billing-api.ts", "electricityPeriod"),
  declaration("src/store/services/billing-api.ts", "parseElectricityLabel"),
  declaration("app/tenancy-billing-history.tsx", "matchesPastFilter"),
  "exports.matchesPastFilter = matchesPastFilter;",
].join("\n"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const list = {};
vm.runInNewContext(code, { exports: list });

const rent = { category: "RENT_CYCLE", cycleNumber: 3, id: "rent", lineItems: [{ label: "Rent" }] };
const damage = { category: "ONE_OFF", cycleNumber: null, id: "damage", lineItems: [{ label: "Damage DMG-2026-000012: Chair (D2)" }] };
const power = { category: "ONE_OFF", cycleNumber: null, id: "power", lineItems: [{ label: "Electricity · fixed charge · 5 Oct to 5 Nov" }] };
const other = { category: "ONE_OFF", cycleNumber: null, id: "other", lineItems: [{ label: "Early exit penalty" }] };
const pick = (filter) => [rent, damage, power, other].filter((cycle) => list.matchesPastFilter(cycle, filter)).map((cycle) => cycle.id);

test("past bills have an Electricity bills filter, and Others leaves electricity out (user, 2026-11-24)", () => {
  assert.deepEqual(pick("ELECTRICITY"), ["power"]);
  assert.deepEqual(pick("ONE_OFF"), ["other"]);
  assert.deepEqual(pick("DAMAGE"), ["damage"]);
  assert.deepEqual(pick("ALL"), ["rent", "damage", "power", "other"]);
});
