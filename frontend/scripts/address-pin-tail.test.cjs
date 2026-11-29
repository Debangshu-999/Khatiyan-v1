const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputText)(module, module.exports, require);
  return module.exports;
}

const { splitPinCodeTail } = load("src/features/geo/address-pin-tail.ts");

// 2026-11-27: the Home location line shrank a long address until it was unreadable.
// The body now ends in "…" and the pin code always stays visible after it.
test("a trailing six-digit pin code is split off the address body", () => {
  assert.deepEqual(
    splitPinCodeTail("Tollygunge Emergency Police Housing Estate Block-M, Tollygunge, Kolkata 700033"),
    { body: "Tollygunge Emergency Police Housing Estate Block-M, Tollygunge, Kolkata", pinCode: "700033" },
  );
});

test("a pin code after a comma loses the comma from the body", () => {
  assert.deepEqual(splitPinCodeTail("Salt Lake, Kolkata, 700091"), { body: "Salt Lake, Kolkata", pinCode: "700091" });
});

test("an address without a pin code is all body", () => {
  assert.deepEqual(splitPinCodeTail("Park Street, Kolkata"), { body: "Park Street, Kolkata", pinCode: null });
});

test("a number that is not six digits is not a pin code", () => {
  assert.deepEqual(splitPinCodeTail("Flat 12, Block 7001"), { body: "Flat 12, Block 7001", pinCode: null });
});
