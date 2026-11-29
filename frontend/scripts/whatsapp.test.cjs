const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const opened = [];
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { encodeURIComponent, exports, Intl, require: (name) => {
    if (name === "react-native") return { Linking: { openURL: async (url) => opened.push(url) } };
    assert.fail(`Unexpected dependency ${name}`);
  } });
  return exports;
}
const wa = load("src/lib/whatsapp.ts");
const bill = (over = {}) => ({
  paidAt: null, periodEndDate: "2026-11-30", periodStartDate: "2026-11-01", referenceCode: "BIL-7K2Q",
  rentDueDate: "2026-11-05", status: "UNPAID", tenantNameSnapshot: "Asha Roy", totalAmountPaise: 1000000, ...over,
});

// WhatsApp by link, sent by hand (user, 2026-11-15).
test("only an Indian mobile becomes a wa.me number", () => {
  for (const raw of ["+91 98765 43210", "9876543210", "098765 43210", "919876543210"]) assert.equal(wa.whatsappNumber(raw), "919876543210", raw);
  for (const raw of ["033 2464 1234", "12345", "", null, "5876543210"]) assert.equal(wa.whatsappNumber(raw), null, String(raw));
});

test("the link addresses the tenant when it can, and asks who to send it to when it cannot", () => {
  assert.equal(wa.whatsappLink("9876543210", "Hi & bye #1"), "https://wa.me/919876543210?text=Hi%20%26%20bye%20%231");
  assert.equal(wa.whatsappLink(null, "Hello"), "https://wa.me/?text=Hello");
  assert.equal(wa.whatsappLink("9876543210"), "https://wa.me/919876543210");
});

test("a bill shares its name and code, a paid one its receipt, never a link", () => {
  const unpaid = wa.billShareText(bill({ cycleNumber: 6 }), "Sky Luxury PG", "Rent cycle #6");
  assert.equal(unpaid, [
    "Sky Luxury PG",
    "Your bill Rent cycle #6 with ID BIL-7K2Q",
    "Period: 1 Nov 2026 to 30 Nov 2026",
    "Amount: ₹10,000",
    "Due on: 5 Nov 2026",
    "Status: Unpaid",
  ].join("\n"));
  const paid = wa.billShareText(bill({ cycleNumber: 6, paidAt: "2026-11-03T06:00:00Z", status: "PAID" }), "Sky Luxury PG", "Rent cycle #6");
  assert.equal(paid, [
    "Sky Luxury PG",
    "Receipt for your bill Rent cycle #6 with ID BIL-7K2Q",
    "Period: 1 Nov 2026 to 30 Nov 2026",
    "Amount paid: ₹10,000",
    "Paid on: 3 Nov 2026",
  ].join("\n"));
  // A one-off bill has no period line.
  assert.doesNotMatch(wa.billShareText(bill({ cycleNumber: null }), null, "Damage bill"), /Period:/);
  assert.doesNotMatch(unpaid + paid, /https?:/);
});

test("a reminder only for an unpaid or overdue bill, by first name, saying which", () => {
  assert.equal(wa.canRemind(bill()), true);
  assert.equal(wa.canRemind(bill({ status: "OVERDUE" })), true);
  for (const status of ["PAID", "CANCELLED", "UPCOMING", "CONFIRMATION_PENDING"]) assert.equal(wa.canRemind(bill({ status })), false, status);
  assert.equal(wa.canRemind(bill({ totalAmountPaise: 0 })), false);
  assert.equal(wa.billReminderText(bill({ status: "OVERDUE" }), "Sky Luxury PG", "Rent cycle #6"),
    "Hi Asha, a reminder that your bill Rent cycle #6 with ID BIL-7K2Q, for ₹10,000 at Sky Luxury PG, was due on 5 Nov 2026 and is now overdue. Please pay it in the Khatiyan app. Thank you.");
  assert.match(wa.billReminderText(bill({ tenantNameSnapshot: "" }), null, "Damage bill"), /^Hi, a reminder that your bill Damage bill with ID BIL-7K2Q, for ₹10,000, was due[^]*and is still unpaid\./);
});

test("the buttons sit in Bill actions, the receipt sheet and the owner's tenant profile", () => {
  const billing = read("app/owner-billing.tsx");
  assert.match(billing, /label="Share on WhatsApp"/);
  assert.match(billing, /\{canManage && canRemind\(cycle\) && whatsappNumber\(cycle\.tenantPhone\) \? \(\s*<ActionButton\s*icon=\{WhatsAppIcon\}\s*label="Remind on WhatsApp"/);
  assert.match(billing, /shareOnWhatsApp=\{\{ phone: receiptCycle\.tenantPhone \}\}/);
  assert.match(read("src/features/billing/tenant-bill-receipt-sheet.tsx"), /shareOnWhatsApp=\{\{ phone: null \}\}/);
  assert.match(read("app/owner-active-tenancy-detail.tsx"), /\{whatsappNumber\(tenantPhone\) \? \(\s*<ProfileActionButton gap=\{4\} icon=\{WhatsAppIcon\} label="WhatsApp"/);
  assert.match(read("src/components/whatsapp-icon.tsx"), /require\("\.\.\/\.\.\/assets\/brand\/whatsapp\.png"\)/);
});
