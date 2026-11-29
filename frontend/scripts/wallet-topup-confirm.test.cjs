const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const screen = read("app/owner-service-balance.tsx");

// 2026-11-28: after paying, the app hung on "Opening…" and showed nothing, and the balance did not move.
test("the app never waits on the sheet: coming back starts asking the server", () => {
  const appState = screen.slice(screen.indexOf('AppState.addEventListener("change"'));
  assert.ok(appState.includes("sheetOpen.current"), "knows the sheet's answer is owed");
  assert.ok(appState.includes("SHEET_ANSWER_GRACE_MS"), "waits a moment, then stops waiting");
  assert.ok(appState.includes("confirmPendingTopUp(true)"));
});

test("a paid top-up is confirmed with the server for a minute, then the wallet refreshes", () => {
  const confirm = screen.slice(screen.indexOf("const confirmPendingTopUp"), screen.indexOf("useEffect(() => () => {"));
  assert.ok(confirm.includes('result?.status === "PAID"') && confirm.includes("added to your Service balance."));
  assert.ok(confirm.includes('"FAILED"') && confirm.includes('"EXPIRED"'));
  assert.ok(confirm.includes("TOP_UP_CONFIRM_FOR_MS") && confirm.includes("Still confirming your payment."));
  assert.ok(screen.includes('dispatch(api.util.invalidateTags(["ServiceBalance"]))'), "balance and every transactions list refetch");
  assert.ok(screen.includes("Confirming your payment…"), "said on screen while it waits");
});

test("the transactions lists load with the chat's ring spinner", () => {
  const all = read("app/owner-service-balance-transactions.tsx");
  for (const source of [screen, all]) {
    assert.ok(source.includes("<ListLoading />"));
    assert.ok(!source.includes("<WalletTransactionSkeleton />") && !source.includes("<ActivityIndicator"));
  }
});

test("Home's Quick actions card is compact", () => {
  const home = read("src/features/quick-actions/home-quick-actions.tsx");
  assert.ok(home.includes("searchBarFrame(colors, { compact: true })"));
  assert.ok(home.includes("<QuickActionSuggestionRow action={action} compact"));
  assert.ok(home.includes("padding: spacing.md"));
});

test("All transactions shows one loader: the ring on load, the pull spinner only on a pull", () => {
  const all = read("app/owner-service-balance-transactions.tsx");
  assert.ok(all.includes("refreshing={pulling}"), "the pull spinner only while pulling");
  assert.ok(!all.includes("refreshing={query.isFetching"), "not on the first load");
  assert.ok(all.includes("pulling ? null : query.isFetching"), "no ring under a pull");
  assert.ok(all.includes("colors={[colors.primary]}"), "blue, not the default black");
});

test("while Razorpay's screen is up the server is watched, and a settled top-up brings the app back", () => {
  const watch = screen.slice(screen.indexOf("const watchWhileSheetOpen"), screen.indexOf("async function submitTopUp"));
  assert.ok(watch.includes("waitSeconds: 15"), "held reads, no timers");
  assert.ok(watch.includes("Linking.openURL(CHECKOUT_RETURN_URL)"), "the app's own link closes the checkout above it");
  assert.ok(watch.includes("failures >= 3"), "no tight loop on a silent server");
  assert.ok(screen.includes("void watchWhileSheetOpen(started.id);"));
  const intent = read("app/+native-intent.tsx");
  assert.match(intent, /path\.includes\("service-balance"\)\) \{\s*return null;/, "the return link does not change screen");
  assert.ok(read("../src/main/java/com/khatiyan/d_modules/servicebalance/api/ServiceBalanceController.java").includes("topUpAwaiter.await("));
});

test("the safety net's request carries the wallet unlock, and Razorpay's screen times out", () => {
  assert.ok(read("src/store/api.ts").includes('"awaitServiceBalanceTopUp"]'), "a PIN-locked wallet refused it");
  assert.ok(screen.includes("timeout: 300"));
});

test("pulling to refresh refills the list from the refetch itself", () => {
  const all = read("app/owner-service-balance-transactions.tsx");
  assert.ok(all.includes("const result = await query.refetch();"));
  assert.ok(all.includes("setPages({ [result.data.number]: result.data.content })"));
});
