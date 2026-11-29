const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const file = "src/features/owner/bill-views.tsx";
const source = ts.createSourceFile(file, fs.readFileSync(path.join(__dirname, "..", file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const pick = (name) => {
  const fn = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name);
  return fn.getText(source);
};
const code = ts.transpileModule(
  ["dateOnlyKey", "dayNumber", "istTodayKey", "daysBetween", "paymentLateDays", "paymentHistoryVisualState"].map(pick).join("\n")
    + "\nexports.state = paymentHistoryVisualState;",
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;
const list = {};
vm.runInNewContext(code, { exports: list, Intl, Date, Math, Number });

const later = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
const earlier = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);

test("a live unpaid bill due later reads Unpaid, not Upcoming (user, 2026-11-24)", () => {
  assert.equal(list.state({ paidAt: null, rentDueDate: later, status: "UNPAID" }), "UNPAID");
});

test("only a bill not yet live reads Upcoming, and a passed due date still reads Overdue", () => {
  assert.equal(list.state({ paidAt: null, rentDueDate: later, status: "UPCOMING" }), "UPCOMING");
  assert.equal(list.state({ paidAt: null, rentDueDate: earlier, status: "UNPAID" }), "OVERDUE");
  assert.equal(list.state({ paidAt: null, rentDueDate: earlier, status: "OVERDUE" }), "OVERDUE");
});
