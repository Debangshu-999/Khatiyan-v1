const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const screen = read("app/owner-end-tenancy.tsx");
const damage = read("src/features/damage/checkout-damage-section.tsx");
const electricity = read("src/features/billing/checkout-electricity.tsx");

// 2026-11-27, End tenancy polish: deposit art and notice, green refund choice,
// damage records head, electricity icon, exit charge empty states.
test("the deposit section wears the rupee sack, never the green wallet (user, 2026-11-27)", () => {
  assert.ok(!screen.includes("WalletArt"), "no wallet art");
  assert.match(screen, /function DepositArt[\s\S]{0,120}<RupeeSackArt/, "the sack heads the deposit");
  assert.ok(!damage.includes("RupeeSackArt"), "damage records keep their own icon");
});

test("the refund tiles carry their label only, and the summary card has no chip", () => {
  const tile = screen.slice(screen.indexOf("function DepositRefundChoice"), screen.indexOf("function DepositSettleNotice"));
  assert.ok(!tile.includes("hint"), "no line under the label");
  const summary = screen.slice(screen.indexOf("function ExitSummaryCard"), screen.indexOf("function SummaryFact"));
  assert.ok(!summary.includes("Checkout today"), "no checkout chip");
});

test("Add other charge explains itself in a centred modal, one paragraph", () => {
  const sheet = damage.slice(damage.indexOf("function AddOtherChargeSheet"));
  assert.ok(sheet.includes("<InfoModal"), "centred");
  assert.ok(!sheet.includes('<PointsSheet onClose={() => setHelp(false)} topic="other"'), "not the bottom-up points");
});

test("the deposit notice is a card of its own, not a NoticeBar", () => {
  const deposit = screen.slice(screen.indexOf('title="Deposit"'), screen.indexOf("<CheckoutDamageRecords"));
  assert.ok(deposit.includes("<DepositSettleNotice"), "custom notice card");
  assert.ok(!deposit.includes("<NoticeBar"), "no notice bar");
});

test("refundable and not refundable are tiles with a green checkbox", () => {
  const deposit = screen.slice(screen.indexOf('title="Deposit"'), screen.indexOf("<CheckoutDamageRecords"));
  assert.ok(deposit.includes("<DepositRefundChoice"), "the refund choice");
  const tile = screen.slice(screen.indexOf("function DepositRefundChoice"));
  assert.ok(tile.includes("colors.success"), "green");
  assert.ok(tile.includes("<Check "), "a tick");
});

test("damage records has its icon beside the title and a card-width rule", () => {
  const head = damage.slice(damage.indexOf("export function CheckoutDamageRecords"), damage.indexOf("rows.length === 0 ?"));
  assert.ok(head.includes("<DamagesIcon"), "icon");
  assert.ok(head.includes("marginHorizontal: -spacing.lg"), "rule across the card");
});

test("the electricity icon is centred in its square", () => {
  assert.ok(electricity.includes("<ElectricityArt centred"), "centred");
});

test("exit charges: empty cards, a bare Add and a rule under each head", () => {
  assert.ok(damage.includes('title="No damage charges"'), "damage empty card");
  assert.ok(damage.includes('title="No charges added"'), "other charges empty card");
  assert.ok(!damage.includes("Nothing to charge."), "the old line is gone");
  const add = damage.slice(damage.indexOf('accessibilityLabel="Add other charge"'), damage.indexOf(">Add</Text>"));
  assert.ok(!add.includes("borderWidth"), "no border on Add");
  assert.equal((damage.match(/<View style=\{headRule\} \/>/g) ?? []).length, 2, "a rule under both heads");
});

test("Use deposit and Raise bill are two gradient buttons, no icons (user, 2026-11-28)", () => {
  assert.ok(!damage.includes("function ModeTile"), "the tiles are gone");
  assert.match(damage, /label="Use deposit"[\s\S]{0,160}variant="gradientTeal"/);
  assert.match(damage, /label="Raise bill"[\s\S]{0,160}variant="gradient"/);
});

test("each other charge is a row with its icon, a paid pill under the name and an outlined remove", () => {
  assert.ok(damage.includes("<OtherChargeRow"), "the row");
  const row = damage.slice(damage.indexOf("function OtherChargeRow"));
  assert.ok(row.includes("<ReceiptIndianRupee"), "icon");
  assert.ok(row.includes('ellipsizeMode="tail" numberOfLines={1}'), "a long name stays on one line, cut with an ellipsis");
  assert.ok(!row.includes('alignItems: "flex-start", flex: 1'), "the name's column stretches it, so it cannot spill");
  const icon = row.slice(0, row.indexOf("<ReceiptIndianRupee"));
  assert.ok(!icon.slice(icon.lastIndexOf("<View")).includes("borderWidth"), "no box round the icon");
  assert.ok(row.includes('label="Recorded paid"'), "the pill");
});

test("removing an other charge says it in one line, the name in quotes (user, 2026-11-28)", () => {
  const dialog = damage.slice(damage.indexOf('pending?.kind === "removeOther"'), damage.indexOf('title="Remove this charge?"'));
  assert.ok(!dialog.includes("bullets="), "no arrow point");
  assert.ok(!dialog.includes("It will not be billed."), "no second line");
  assert.ok(dialog.includes('`"${customCharges[pending.at].reason}" is taken off this exit.`'), "the name in quotes");
});
