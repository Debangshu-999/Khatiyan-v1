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

const { pressKey, PRESS_WINDOW_MS } = load("src/lib/press-key.ts");

// 2026-11-27: every Send code request carries one key per press, so a double tap
// or a retry gets the first answer instead of "Please wait".
test("a repeat of the same send within the window reuses the key", () => {
  const first = pressKey("cash:bill-1", 1_000);
  assert.equal(pressKey("cash:bill-1", 1_000 + PRESS_WINDOW_MS - 1), first);
});

test("a deliberate resend after the window is a new press", () => {
  const first = pressKey("cash:bill-2", 1_000);
  assert.notEqual(pressKey("cash:bill-2", 1_000 + PRESS_WINDOW_MS), first);
});

test("another send is another key", () => {
  assert.notEqual(pressKey("cash:bill-3", 5_000), pressKey("cash:bill-4", 5_000));
});

test("the window is shorter than the server's 30 second gap between codes", () => {
  assert.ok(PRESS_WINDOW_MS < 30_000);
});

test("every code-sending request sends the key", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const auth = read("src/store/services/auth-api.ts");
  for (const url of ["/api/v1/auth/email/login/request", "/api/v1/auth/otp/request", "/api/v1/auth/pin/reset/request", "/api/v1/auth/pin/reset/email/request"]) {
    const at = auth.indexOf(`"${url}"`);
    assert.ok(at > 0, url);
    assert.match(auth.slice(at - 200, at + 200), /idempotent\(/, url);
  }
  assert.match(read("src/store/services/billing-api.ts"), /idempotent\(`cash:\$\{billingCycleId\}`\)/);
  assert.match(read("src/store/services/booking-api.ts"), /idempotent\(`token-cash:\$\{requestId\}`\)/);
  assert.match(read("src/store/services/compliance-api.ts"), /idempotent\("agreement-signing"\)/);
});
