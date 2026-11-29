const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28: the wallet top-up opens Razorpay's own sheet in the app (react-native-razorpay),
// falling back to the browser page only where the build has no SDK.
function load(native, checkout) {
  const exports = {};
  const out = ts.transpileModule(read("src/features/billing/razorpay-checkout.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(out, {
    exports,
    require: (name) => {
      if (name === "react-native") return { NativeModules: {}, Platform: { OS: "android" }, TurboModuleRegistry: { get: () => native } };
      if (name === "react-native-razorpay") return { default: checkout };
      throw new Error(`Unexpected ${name}`);
    },
  });
  return exports;
}

test("without the SDK in the build it says unavailable, and the screen falls back", async () => {
  const sheet = load(null, { open: () => { throw new Error("must not open"); } });
  assert.equal((await sheet.openRazorpaySheet({})).result, "unavailable");
});

test("paid, cancelled and failed come back as such", async () => {
  const paid = load({}, { open: async () => ({ razorpay_payment_id: "pay_1" }) });
  assert.equal((await paid.openRazorpaySheet({})).result, "paid");
  const cancelled = load({}, { open: async () => { throw { code: 0, description: "cancelled" }; } });
  assert.equal((await cancelled.openRazorpaySheet({})).result, "cancelled");
  const failed = load({}, { open: async () => { throw { code: 2, description: "network" }; } });
  assert.equal((await failed.openRazorpaySheet({})).result, "failed");
});

test("the top-up opens the sheet first, with the order from the server", () => {
  const screen = read("app/owner-service-balance.tsx");
  const submit = screen.slice(screen.indexOf("async function submitTopUp"));
  assert.ok(submit.indexOf("openRazorpaySheet(") > 0 && submit.indexOf("openRazorpaySheet(") < submit.indexOf("openCheckout("), "the sheet before the browser");
  assert.ok(submit.includes("order_id: started.providerOrderId"), "the server's order");
  assert.ok(submit.includes("key: started.providerKeyId"), "the publishable key");
  assert.ok(JSON.parse(read("package.json")).dependencies["react-native-razorpay"], "the SDK is a dependency");
});
