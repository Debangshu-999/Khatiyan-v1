const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function declaration(file, name) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(__dirname, "..", file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fn = source.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name); return fn.getText(source);
}
const code = ts.transpileModule([
  declaration("src/store/services/billing-api.ts", "billTitle"),
  declaration("src/store/services/billing-api.ts", "isDamageBill"),
  declaration("src/store/services/billing-api.ts", "electricityPeriod"),
  declaration("src/store/services/billing-api.ts", "parseElectricityLabel"),
  declaration("src/store/services/billing-api.ts", "electricityChargeLabel"),
  declaration("src/features/owner/bill-views.tsx", "BillCancellationReason"),
  declaration("src/features/owner/bill-views.tsx", "BillCard"),
  declaration("src/features/billing/tenant-bill-card.tsx", "TenantBillCard"),
  declaration("app/owner-billing.tsx", "BillingCycleCard"),
  "exports.Card = BillingCycleCard; exports.Reason = BillCancellationReason; exports.TenancyCard = BillCard; exports.TenantCard = TenantBillCard;",
].join("\n"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const exportsForTest = {};
const jsx = (type, props) => ({ type, props });
const descriptionStyle = { fontFamily: "Inter", fontSize: 12, lineHeight: 16 };
vm.runInNewContext(code, {
  exports: exportsForTest,
  require(name) { assert.equal(name, "react/jsx-runtime"); return { jsx, jsxs: jsx }; },
  useState: () => [false, () => {}],
  NAME_UNDER_STATUS: true, CARD_STATUS_ROW: {}, CardNameRow: "View", CardStatus: "View", cardText: (size) => size, smallerCardText: (style) => style,
  useTheme: () => ({ colors: { muted: "muted" }, fonts: {}, type: { description: descriptionStyle } }),
  useOwnsProperty: () => false, isOwnerAction: () => false,
  View: "View", Text: "Text", FitText: "FitText", ReceiptText: "ReceiptIcon", CircleHelp: "HelpIcon",
  AnimatedPressable: "Button", BillStatusPill: "Status", CalendarDays: "CalendarIcon", BillTotal: "BillTotal",
  PaymentStatusBadge: "PaymentStatus", RefreshCw: "CycleIcon", LinearGradient: "Gradient", TenantBillStatusBadge: "TenantStatus", TenantBillStatusMark: "TenantStatus",
  TenantBillAction: "Action", History: "History", Banknote: "Banknote", MoreHorizontal: "More", SheetShell: "Sheet", PaymentClaimsIcon: "ClaimsIcon", useSoftShadow: () => () => ({}), softShadow: () => ({}), cardShadow: () => ({}), cardEdgeColor: () => "edge", CARD_EDGE_WIDTH: 2,
  ActionButton: "ActionButton", OverflowDotsButton: "Overflow", BILL_ACTION_ROW_HEIGHT: 48, markPaidLabel: () => "Mark paid",
  payButtonLabel: () => "Pay now", tenantDiscountBreakdown: () => null, bookingTokenPaise: () => 0,
  formatTenantMoney: (paise) => `₹${paise / 100}`, formatTenantDate: () => "29 Oct",
  cardName: (name) => name, formatDate: () => "29 Oct",
  PaidBillArt: "PaidArt", OverdueBillArt: "OverdueArt", UnpaidBillArt: "UnpaidArt", ColorCalendarIcon: "CalendarArt", CheckCircle2: "Tick",
  DueChip: "DueChip", TearLine: "TearLine", BillStatusArt: "StatusArt", LatePaidBillArt: "LatePaidArt", OverdueBillTicketArt: "OverdueArt", UpcomingBillArt: "UpcomingArt", TicketStatusMark: "TicketStatus", TicketLink: "Link",
  billingCycleStatusDisplay: () => ({ label: "Unpaid", tone: "primary" }), TicketNotch: "Notch", NOTCH: 10,
  spacing: { xs: 6, sm: 10, md: 14, lg: 18 }, radii: { card: 10 },
});

test("owner tenant-bill cards place Total payable directly below the name, beside rather than below the due date", () => {
  const card = exportsForTest.TenancyCard({ cycle: damage });
  const column = card.props.children[0].props.children[1];
  const header = column.props.children;
  const nameAndAmount = header.props.children[0];
  const amount = nameAndAmount.props.children[2];
  assert.equal(nameAndAmount.props.children[1].props.children, "Jane Smith");
  assert.equal(amount.props.children.type, "BillTotal");
  assert.equal(amount.props.children.props.cycle, damage);
  assert.equal(amount.props.style.marginTop, 6);
  assert.equal(column.props.children.length, undefined, "The amount no longer waits below the whole header row");
  // The calendar sits small beside "Due date", the date centred under it (user, 2026-11-24).
  const dueBlock = header.props.children[1].props.children[1];
  assert.equal(dueBlock.props.style.alignItems, "center");
  assert.equal(dueBlock.props.children[0].props.children[0].type, "CalendarIcon");
  assert.equal(dueBlock.props.children[0].props.children[1].props.children, "Due date");
});

test("tenant bill cards are tickets: status art, the total, the due date chip, a tear, then view bill and pay side by side (2026-11-27)", () => {
  const card = exportsForTest.TenantCard({ cycle: { ...damage, totalAmountPaise: 150000 }, openAttempt: null, onPay: null });
  const all = [];
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    all.push(node);
    walk(node.props?.children);
  })(card);
  const total = all.find((node) => node.type === "BillTotal");
  assert.equal(total.props.size, 30);
  assert.ok(all.some((node) => node.type === "StatusArt"));
  assert.ok(all.some((node) => node.type === "DueChip"));
  assert.ok(all.some((node) => node.type === "TearLine"));
  // View bill, then Pay on the thumb's side, no dots (user, 2026-11-27).
  assert.deepEqual(all.filter((node) => node.type === "Action").map((node) => node.props.label), ["View bill", "Pay now"]);
  assert.ok(!all.some((node) => node.type === "Button" && String(node.props.accessibilityLabel).startsWith("More for")));
});

test("a cancelled owner bill says why in one plain line under the buttons, as the tenant's card (2026-11-27)", () => {
  const reason = "The duplicate bill was cancelled.";
  const all = nodesOf(exportsForTest.Card({ cycle: { ...damage, status: "CANCELLED", cancellationReason: reason }, readOnly: false }));
  const line = all.find((node) => node.type === "FitText" && Array.isArray(node.props.children) && node.props.children[0] === "Cancellation reason: ");
  assert.ok(line, "the reason line");
  assert.equal(line.props.children[1], reason);
  assert.equal(line.props.numberOfLines, 1);
  assert.ok(!all.some((node) => node.type === exportsForTest.Reason));
  for (const cycle of [{ ...damage, cancellationReason: reason }, { ...damage, status: "CANCELLED", cancellationReason: null }]) {
    assert.ok(!nodesOf(exportsForTest.Card({ cycle, readOnly: false })).some((node) => node.type === "FitText" && Array.isArray(node.props.children) && node.props.children[0] === "Cancellation reason: "));
  }
});

function nodesOf(tree) {
  const all = [];
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    all.push(node);
    walk(node.props?.children);
  })(tree);
  return all;
}

const damage = { cycleNumber: null, category: "ONE_OFF", tenantNameSnapshot: "Jane Smith", referenceCode: "BIL-2026-000286",
  status: "UNPAID", lineItems: [{ label: "Damage DMG-2026-000278: AC (D2)" }] };

test("one-off bill names match the receipt without exposing damage charge metadata", () => {
  assert.equal(exportsForTest.billTitle(damage), "Damage bill");
  assert.equal(exportsForTest.billTitle({ ...damage, lineItems: [{ label: "Damage DMG-2026-000279: Cupboard (D3), split 2" }] }), "Damage bill");
  assert.equal(exportsForTest.billTitle({ ...damage, lineItems: [{ label: "Early-exit penalty" }] }), "Early-exit penalty");
  assert.equal(exportsForTest.billTitle({ ...damage, lineItems: [] }), "One-off bill");
  assert.equal(exportsForTest.billTitle({ ...damage, cycleNumber: 2 }), "Rent cycle #2");
});

test("an electricity bill is named by its period only (user, 2026-11-24)", () => {
  const room = { ...damage, lineItems: [{ label: "Electricity · Room 101 · 1 Nov to 23 Nov · 2 of 24 nights · 85 units" }] };
  const fixed = { ...damage, lineItems: [{ label: "Electricity · fixed charge · 5 Oct to 5 Nov" }] };
  assert.equal(exportsForTest.billTitle(room), "Electricity bill (1 Nov – 23 Nov)");
  assert.equal(exportsForTest.billTitle(fixed), "Electricity bill (5 Oct – 5 Nov)");
  assert.equal(exportsForTest.billTitle({ ...room, lineItems: [{ label: "Electricity repair" }] }), "Electricity repair");
});

test("owner bill cards are the tenant's ticket with the tenant's name as the title and the bill's name under the total (2026-11-27)", () => {
  for (const [cycle, expected] of [[damage, "Damage bill"], [{ ...damage, cycleNumber: 2, category: "RENT_CYCLE" }, "Rent cycle #2"]]) {
    const all = nodesOf(exportsForTest.Card({ cycle, readOnly: false }));
    assert.ok(all.some((node) => node.type === "StatusArt"));
    const texts = all.filter((node) => node.type === "FitText").map((node) => node.props.children);
    assert.ok(texts.includes("Jane Smith"), texts.join(" | "));
    assert.ok(texts.includes(expected), texts.join(" | "));
    assert.equal(all.find((node) => node.type === "BillTotal").props.size, 30);
    assert.ok(all.some((node) => node.type === "DueChip"));
    assert.ok(all.some((node) => node.type === "TearLine"));
    assert.deepEqual(all.filter((node) => node.type === "Link").map((node) => node.props.label), ["Bill policies", "History"]); // History on every bill (2026-11-27)
    assert.ok(all.some((node) => node.type === "TicketStatus"));
  }
});

test("matching the billing layout preserves payment and overflow actions", () => {
  const actions = [];
  const card = exportsForTest.Card({ cycle: damage, readOnly: false, onAction: (...args) => actions.push(args) });
  const buttons = nodesOf(card).find((node) => node.props?.style?.height === 48).props.children;
  assert.equal(buttons[0].props.label, "Mark paid");
  assert.equal(buttons[0].props.disabled, false);
  assert.equal(buttons[1].props.accessibilityLabel, "More bill actions");
  buttons[0].props.onPress();
  buttons[1].props.onPress();
  assert.equal(actions[0][0], damage);
  assert.equal(actions[0][1], "manual-payment");
  assert.equal(actions[1][1], "menu");
});

test("the tenant card's charge line shortens an electricity label like the receipt (user, 2026-11-24)", () => {
  const cycle = { ...damage, lineItems: [{ label: "Electricity · Room 101 · 1 Nov to 23 Nov · 2 of 24 nights · 85 units" }] };
  const card = exportsForTest.TenantCard({ cycle, openAttempt: null, onPay: null });
  const texts = [];
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    if (typeof node.props?.children === "string") texts.push(node.props.children);
    walk(node.props?.children);
  })(card);
  assert.ok(texts.includes("Electricity charge (1 Nov – 23 Nov). 2 nights"), texts.join(" | "));
  assert.ok(!texts.some((text) => text.includes("85 units")));
});
