import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { EmptyDeposit } from "@/components/empty-art";
import { AppState, Linking, Platform, Text, View } from "react-native";
import { LoadFailedScreen, loadFailure } from "@/components/load-failed";
import { WalletLockCard } from "@/features/billing/wallet-lock-card";
import { openRazorpaySheet } from "@/features/billing/razorpay-checkout";
import { ListLoading, RingSpinner } from "@/components/ring-spinner";

/** How often, and for how long, a top-up is asked about after paying. */
const TOP_UP_POLL_EVERY_MS = 2500;
const TOP_UP_CONFIRM_FOR_MS = 60_000;
/** How long the sheet's own answer is waited for once the app is back. */
const SHEET_ANSWER_GRACE_MS = 1500;
/** How long the server is watched while Razorpay's screen is up. */
const SHEET_WATCH_FOR_MS = 10 * 60_000;
import { WalletTransactionsErrorCard } from "@/features/billing/wallet-loading-ui";
import { WalletPinGate, WalletPinModal } from "@/features/billing/wallet-pin-gate";
import { saveWalletAccess } from "@/auth/wallet-access";
import { api } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { AppTextInput } from "@/components/app-text-input";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import {
  ArrowDownToLine,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CircleAlert,
  Lock,
  ChevronRight,
  type LucideProps,
} from "lucide-react-native";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Divider } from "@/components/divider";
import { EmptyState } from "@/components/empty-state";
import { HowItWorksSheet } from "@/components/how-it-works-sheet";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { ServiceBalanceTransactionRow, TransactionSeparator } from "@/features/billing/service-balance-transaction-row";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useToast } from "@/components/toast";
import { DepositHistoryArtwork } from "@/features/billing/deposit-account-ui";
import { ActionButton, ConfirmDialog, NoticeBar, formatMoneyPaise } from "@/features/owner/owner-ui";
import {
  useGetServiceBalanceQuery,
  useSetWalletLockMutation,
  useListServiceBalanceEntriesQuery,
  useLazyGetServiceBalanceTopUpQuery,
  useAwaitServiceBalanceTopUpMutation,
  useStartServiceBalanceTopUpMutation,
  type ServiceBalanceEntry,
} from "@/store/services/service-balance-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Where the checkout page sends the payer back to.
 *
 * <p>The in-app tab closes itself the moment the page redirects here, so the
 * owner lands back on this screen without having to find a close button.
 */
const CHECKOUT_RETURN_URL = "khatiyan://service-balance";

/**
 * Opens the gateway, in the app if the phone can.
 *
 * <p>An in-app browser tab — Chrome Custom Tabs on Android, Safari's view
 * controller on iOS — keeps the payment inside the app and closes itself on the
 * return redirect. That is what most apps you have seen are doing, rather than
 * a native payment SDK.
 *
 * <p><b>Every failure falls through to the phone's browser.</b> The tab module
 * is missing in a development build made before it was installed, and a phone
 * with no Custom Tabs provider refuses the tab outright. Neither is a reason an
 * owner should be unable to pay, so the browser handles both — and because the
 * page redirects back to our scheme, even that route returns to the app.
 *
 * @returns how it opened, so the screen can say so
 */
async function openCheckout(url: string): Promise<{ via: "in-app" | "browser"; reason: string }> {
  // Web has no tab to open inside, and a popup after an await is blocked by
  // every browser worth the name.
  if (Platform.OS === "web") {
    await Linking.openURL(url);
    return { reason: "web", via: "browser" };
  }

  let reason = "unknown";
  try {
    // Required lazily: a build without the native module throws on use rather
    // than on import, and an import at module scope would take the screen
    // down with it.
    const webBrowser = require("expo-web-browser") as typeof import("expo-web-browser");
    try {
      const result = await webBrowser.openAuthSessionAsync(url, CHECKOUT_RETURN_URL, { showInRecents: true });
      if (result.type === "success" || result.type === "cancel" || result.type === "dismiss") {
        return { reason: result.type, via: "in-app" };
      }
      reason = `tab returned ${result.type}`;
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
    // Still in the app (user, 2026-11-28): the plain in-app tab, when the
    // return-to-app session could not start. It closes on the scheme redirect too.
    const plain = await webBrowser.openBrowserAsync(url, { showInRecents: true });
    return { reason: `${reason}; plain tab ${plain.type}`, via: "in-app" };
  } catch (error) {
    // Falling back either way, but carry the reason out: "it opened in the
    // browser" has two very different causes, and only one needs a rebuild.
    reason = `${reason}; ${error instanceof Error ? error.message : String(error)}`;
  }

  await Linking.openURL(url);
  return { reason, via: "browser" };
}

/** What the server refused, in its own words where it gave any. */
function refusalMessage(error: unknown, fallback: string) {
  if (typeof error === "object" && error && "data" in error) {
    const message = (error as { data?: { message?: string } }).data?.message;
    if (message) {
      return message;
    }
  }
  return fallback;
}

/**
 * The owner's Service balance.
 *
 * <p>Money paid in advance for Khatiyan's own paid services. The screen says so
 * plainly, because a number with a rupee sign next to it looks like a wallet,
 * and this is not one: it cannot be withdrawn, sent to anyone, or used for rent
 * or deposits. Money leaves only the way it came in.
 *
 * <p>Nothing here credits the balance. Paying opens the gateway in the phone's
 * browser, and the balance moves only when the gateway tells the server it took
 * the money — so this screen refreshes on return rather than announcing success.
 */
export default function OwnerServiceBalanceScreen() {
  return <WalletPinGate><OwnerServiceBalanceContent /></WalletPinGate>;
}

function OwnerServiceBalanceContent() {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.auth.accessToken);
  const signedInUser = useAppSelector((state) => state.auth.user);
  const [setWalletLock, lockState] = useSetWalletLockMutation();
  const [confirmLock, setConfirmLock] = useState(false);
  const [disableLock, setDisableLock] = useState(false);
  async function enableLock() {
    if (!session || lockState.isLoading) return;
    setConfirmLock(false);
    try {
      const result = await setWalletLock({ enabled: true }).unwrap();
      if (result.token && result.expiresAt) saveWalletAccess(session, result.token, result.expiresAt);
      dispatch(api.util.invalidateTags(["ServiceBalance"]));
    } catch (error) { setRefusal(refusalMessage(error, "Could not enable wallet locking")); }
  }

  const balanceQuery = useGetServiceBalanceQuery(undefined, {
    // The balance moves because of a webhook, not because of anything this
    // screen did — so it re-asks on mount, on focus, and on a pull.
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
    refetchOnReconnect: true,
  });
  const [startTopUp, startState] = useStartServiceBalanceTopUpMutation();
  const [fetchTopUp] = useLazyGetServiceBalanceTopUpQuery();
  const [awaitTopUp] = useAwaitServiceBalanceTopUpMutation();

  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const router = useGuardedRouter();
  const transactionsQuery = useListServiceBalanceEntriesQuery({ page: 0, size: 5 }, { refetchOnFocus: true, refetchOnMountOrArgChange: true });

  const balance = balanceQuery.data;
  const minRupees = Math.round((balance?.minTopUpPaise ?? 10_000) / 100);
  const maxRupees = Math.round((balance?.maxTopUpPaise ?? 2_500_000) / 100);

  /**
   * The checkout the owner has gone off to pay.
   *
   * <p>Held in a ref rather than state: it is read by an AppState listener, and
   * state would leave that listener holding whatever was current when it was
   * registered.
   */
  const pendingTopUpId = useRef<string | null>(null);

  /**
   * Whether Razorpay's sheet is open, and when the app came back while it was.
   *
   * <p>The SDK's own answer does not always arrive (2026-11-28: back from Google
   * Pay, and after a test success, the sheet closed and no result reached the
   * app, which then waited on "Opening…" for good). So the app never waits on
   * it: coming back to the app is enough to start asking the server.
   */
  const sheetOpen = useRef(false);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirming, setConfirming] = useState(false);

  // The balance and every transactions list, the See all screen's included.
  const refreshWallet = useCallback(() => {
    dispatch(api.util.invalidateTags(["ServiceBalance"]));
  }, [dispatch]);

  /**
   * Asks the server about the pending top-up until it is settled (user,
   * 2026-11-28: nothing was shown after paying and the balance did not move).
   * The server checks Razorpay itself when asked, so no webhook is needed.
   *
   * @param poll keep asking for a minute, for a payment that may have gone
   *             through. Once, for a sheet the owner closed.
   */
  const confirmPendingTopUp = useCallback((poll: boolean) => {
    if (!pendingTopUpId.current || pollTimer.current) return;
    const startedAt = Date.now();
    if (poll) setConfirming(true);
    const settle = () => {
      pollTimer.current = null;
      setConfirming(false);
      refreshWallet();
    };
    const tick = async () => {
      const topUpId = pendingTopUpId.current;
      if (!topUpId) {
        settle();
        return;
      }
      const result = await fetchTopUp(topUpId).unwrap().catch(() => null);
      if (result?.status === "PAID") {
        pendingTopUpId.current = null;
        settle();
        toast.ok(`${formatMoneyPaise(result.amountPaise)} added to your Service balance.`);
        return;
      }
      if (result?.status === "FAILED" || result?.status === "EXPIRED") {
        pendingTopUpId.current = null;
        settle();
        toast.error("The payment did not go through.");
        return;
      }
      if (!poll) {
        settle();
        return;
      }
      if (Date.now() - startedAt >= TOP_UP_CONFIRM_FOR_MS) {
        settle();
        toast.warning("Still confirming your payment. Your balance updates as soon as it is confirmed.");
        return;
      }
      pollTimer.current = setTimeout(() => void tick(), TOP_UP_POLL_EVERY_MS);
    };
    // Held while the first answer is awaited, so a second caller does not start another loop.
    pollTimer.current = setTimeout(() => void tick(), 0);
  }, [fetchTopUp, refreshWallet, toast]);

  useEffect(() => () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  /**
   * While Razorpay's own screen is up (user, 2026-11-28: after Paytm it stayed
   * up, blank, and never handed back). The app's timers are paused then, so it
   * holds one request open at a time, each answered by the server the moment
   * the top-up settles. Once settled, the app opens its own return link: the
   * main screen is single-task, so Android closes whatever sits above it, a
   * stuck checkout included, and the wallet shows the result.
   */
  const watchWhileSheetOpen = useCallback(async (topUpId: string) => {
    const startedAt = Date.now();
    let failures = 0;
    while (sheetOpen.current && pendingTopUpId.current === topUpId && Date.now() - startedAt < SHEET_WATCH_FOR_MS) {
      const result = await awaitTopUp({ topUpId, waitSeconds: 15 }).unwrap().catch(() => null);
      if (!sheetOpen.current) return;
      if (!result) {
        // Never a tight loop on a server that is not answering.
        failures += 1;
        if (failures >= 3) return;
        continue;
      }
      failures = 0;
      if (result.status === "PAID" || result.status === "FAILED" || result.status === "EXPIRED") {
        sheetOpen.current = false;
        void Linking.openURL(CHECKOUT_RETURN_URL).catch(() => undefined);
        confirmPendingTopUp(true);
        return;
      }
    }
  }, [awaitTopUp, confirmPendingTopUp]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !pendingTopUpId.current) return;
      if (!sheetOpen.current) {
        confirmPendingTopUp(true);
        return;
      }
      // Back in the app with the sheet's answer still owed: give it a moment,
      // then stop waiting for it and ask the server.
      setTimeout(() => {
        if (!sheetOpen.current) return;
        sheetOpen.current = false;
        confirmPendingTopUp(true);
      }, SHEET_ANSWER_GRACE_MS);
    });
    return () => subscription.remove();
  }, [confirmPendingTopUp]);

  async function submitTopUp() {
    const rupees = Number(amount.trim());
    if (!amount.trim() || Number.isNaN(rupees) || rupees <= 0) {
      setAmountError("Enter an amount to add");
      return;
    }
    if (rupees < minRupees) {
      setAmountError(`The smallest amount you can add is ${formatMoneyPaise(minRupees * 100)}`);
      return;
    }
    if (rupees > maxRupees) {
      setAmountError(`The largest amount you can add at once is ${formatMoneyPaise(maxRupees * 100)}`);
      return;
    }

    try {
      const started = await startTopUp({ amountPaise: Math.round(rupees * 100) }).unwrap();
      pendingTopUpId.current = started.id;
      setAmount("");

      // Razorpay's own sheet, in the app (user, 2026-11-28). Only a build without
      // the SDK (Expo Go, an older dev build) goes on to the browser page.
      if (started.providerOrderId) {
        sheetOpen.current = true;
        void watchWhileSheetOpen(started.id);
        const sheet = await openRazorpaySheet({
          amount: started.amountPaise,
          currency: started.currency,
          description: "Service balance top-up",
          key: started.providerKeyId,
          name: "Khatiyan",
          order_id: started.providerOrderId,
          prefill: { contact: signedInUser?.phone, name: signedInUser?.fullName ?? undefined },
          theme: { color: colors.primary },
          // Razorpay's own screen closes itself after five minutes, so a payment
          // that never settles cannot leave it up for good (user, 2026-11-28).
          timeout: 300,
        });
        // Already handled when the app came back and the answer was late.
        const stillWaiting = sheetOpen.current;
        sheetOpen.current = false;
        if (sheet.result !== "unavailable") {
          if (!stillWaiting) return;
          if (sheet.result === "failed") {
            toast.error(sheet.reason?.trim() ? `Payment failed. ${sheet.reason.trim()}` : "Payment failed. No money was taken.");
          }
          // The server, not the sheet, says whether the money arrived: asked for a
          // minute after a success, once after the owner closed the sheet.
          confirmPendingTopUp(sheet.result === "paid");
          return;
        }
        if (__DEV__) toast.warning(`Razorpay sheet unavailable: ${sheet.reason ?? "unknown"}`);
      }

      const opened = await openCheckout(started.checkoutUrl);
      // Said on screen rather than in a console: this app is developed across
      // Expo Go, debug and release-shaped builds, and only some of those
      // deliver console output anywhere a person will see it.
      if (__DEV__ && opened.via === "browser") {
        toast.warning(`Opened in browser: ${opened.reason}`);
      }
      // The in-app tab returns here by itself, so the balance is checked the
      // moment it closes rather than waiting for the app to come back to life.
      if (opened.via === "in-app") {
        confirmPendingTopUp(true);
      }
    } catch (error) {
      setRefusal(refusalMessage(error, "Could not start the payment. Try again in a moment."));
    }
  }

  const outstandingPaise = balance?.outstandingPaise ?? 0;
  // What the server will accept. Dues first, then something worth spending —
  // clearing the debt and landing back at zero would just stall again.
  const minimumTopUpPaise = balance?.minTopUpPaise ?? 10_000;

  const loadFailed = loadFailure(balanceQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView scrollOnlyWhenNeeded contentContainerStyle={{ gap: 12, paddingTop: 8, paddingBottom: 12 }} onRefresh={async () => { await Promise.all([balanceQuery.refetch(), transactionsQuery.refetch()]); }} safeAreaEdges={["top", "bottom"]}>
      <ScreenHeader italicTail="balance." title="Service" />
      <View style={{ gap: spacing.sm }}>
        <LinearGradient
          colors={["#E7F1FF", "#FFFFFF"]}
          end={{ x: 0.5, y: 1 }}
          start={{ x: 0.5, y: 0 }}
          style={{
            borderColor: "#D9E7FB",
            borderCurve: "continuous",
            borderRadius: 18,
            borderWidth: 1,
            minHeight: 88,
            overflow: "hidden",
            position: "relative",
          }}
        >
          <AnimatedPressable accessibilityLabel="How the Service balance works" accessibilityRole="button" hitSlop={10} onPress={() => setHowOpen(true)} style={{ position: "absolute", top: 14, right: 14, zIndex: 2, padding: 4 }} tapLockMs={0}>
            <CircleHelp color={colors.muted} size={20} strokeWidth={2.2} />
          </AnimatedPressable>
          <View style={{ alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: spacing.xl, paddingVertical: 12 }}>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.5 }}>
              AVAILABLE BALANCE
            </Text>
            <FitText
              minimumFontScale={0.55}
              numberOfLines={1}
              style={{
                color: colors.ink,
                fontFamily: fonts.display,
                fontSize: 36,
                letterSpacing: -1,
                lineHeight: 42,
                textAlign: "center",
              }}
            >
              <Text style={{ letterSpacing: 3 }}>₹</Text>{formatMoneyPaise(balance?.availablePaise ?? 0).replace("₹", "")}
            </FitText>
          </View>
        </LinearGradient>
        <View style={{ backgroundColor: colors.surface, borderColor: colors.borderStrong, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 }}>
          <View style={{ marginTop: 8 }}>
            <View style={{ borderWidth: 1, borderColor: amountError ? colors.danger : colors.borderStrong, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, height: 48 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.sansSemiBold, fontSize: 20 }}>₹</Text>
              <AppTextInput accessibilityLabel="Add amount" keyboardType="number-pad" onChangeText={(next) => { setAmount(next.replace(/[^0-9]/g, "")); setAmountError(null); }} placeholder="Enter an amount" placeholderTextColor={colors.kicker} value={amount} style={{ flex: 1, color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 15, height: 46, paddingVertical: 10, textAlignVertical: "center" }} />
            </View>
            <View pointerEvents="none" style={{ position: "absolute", top: -9, left: 14, backgroundColor: colors.surface, paddingHorizontal: 6 }}>
              <Text style={{ color: amountError ? colors.danger : colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>Add amount <Text style={{ color: colors.danger }}>*</Text></Text>
            </View>
            {amountError ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger, marginTop: 5 }]}>{amountError}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {(balance?.quickAmountsPaise ?? []).map((paise) => <QuickAmount key={paise} label={String(Math.round(paise / 100))} onPress={() => { setAmount(String(Math.round(paise / 100))); setAmountError(null); }} selected={amount === String(Math.round(paise / 100))} />)}
          </View>
          <ActionButton compact disabled={!balance?.topUpEnabled || startState.isLoading || confirming} label={startState.isLoading ? "Opening…" : "Add Balance"} onPress={submitTopUp} variant="dangerFilled" />
          {confirming ? (
            <View accessibilityLiveRegion="polite" style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, justifyContent: "center" }}>
              <RingSpinner size={18} stroke={3} />
              <Text style={[type.caption, { color: colors.muted }]}>Confirming your payment…</Text>
            </View>
          ) : null}
          {outstandingPaise > 0 ? <Text style={[type.caption, { color: colors.muted }]}>Minimum {formatMoneyPaise(minimumTopUpPaise)} — {formatMoneyPaise(outstandingPaise)} clears your pending charges and the rest goes to your balance.</Text> : null}
        </View>

      </View>

      {(balance?.reservedPaise ?? 0) > 0 ? (
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <Lock color={colors.muted} size={15} strokeWidth={2} />
          <Text style={[type.description, { color: colors.muted, flex: 1 }]}>
            {formatMoneyPaise(balance?.reservedPaise ?? 0)} is held for checks already requested
          </Text>
        </View>
      ) : null}

      {outstandingPaise > 0 ? (
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <CircleAlert color={colors.warning} size={15} strokeWidth={2} />
          <Text style={[type.description, { color: colors.muted, flex: 1 }]}>
            {formatMoneyPaise(outstandingPaise)} in pending charges, taken from your next top-up
          </Text>
        </View>
      ) : null}

      {balance?.servicesSuspended ? (
        <NoticeBar
          message={`Add at least ${formatMoneyPaise(minimumTopUpPaise)} to clear what is pending and start again.`}
          title="Paid services are paused"
          tone="warning"
        />
      ) : null}

      {!balance?.topUpEnabled ? (
        <Text style={[type.description, { color: colors.muted }]}>
          Adding money is not switched on yet. Your balance and history still show here.
        </Text>
      ) : null}

      <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 18, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}>
          <View style={{ width: 34, height: 34, backgroundColor: colors.neutralSoft, borderRadius: 11, alignItems: "center", justifyContent: "center" }}>
            <Svg width={24} height={27} viewBox="0 0 24 28">
              <Path d="M5 26V6Q5 2 9 2H17Q21 2 21 6V25Q21 27 19 26L17 24L14 26L11 24L8 26Q5 28 5 26ZM9 8H17M9 12H15" fill="none" stroke={colors.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 17, lineHeight: 23 }}>Recent Transactions</Text>
        </View>
        <View style={{ paddingHorizontal: 18 }}>
          {!transactionsQuery.data && (transactionsQuery.isLoading || transactionsQuery.isFetching) ? <ListLoading /> : transactionsQuery.data?.content.length ? transactionsQuery.data.content.map((entry) => <View key={entry.id}><ServiceBalanceTransactionRow compact entry={entry} /><TransactionSeparator /></View>) : !transactionsQuery.isError ? <Text style={[type.caption, { color: colors.muted, paddingVertical: 20 }]}>No transactions yet</Text> : null}
          {transactionsQuery.isError && !transactionsQuery.isFetching ? <WalletTransactionsErrorCard onRetry={() => void transactionsQuery.refetch()} /> : null}
          <AnimatedPressable accessibilityRole="button" accessibilityLabel="See all transactions" onPress={() => router.push("/owner-service-balance-transactions")} style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, paddingVertical: 10, minHeight: 40 }}>
            <Text style={{ color: colors.danger, fontFamily: fonts.sansBold, fontSize: 14 }}>See All</Text><ChevronRight color={colors.danger} size={16} />
          </AnimatedPressable>
        </View>
      </View>

      <WalletLockCard enabled={Boolean(balance?.walletLockEnabled)} busy={lockState.isLoading} onChange={(enabled) => enabled ? setConfirmLock(true) : setDisableLock(true)} />
      {confirmLock ? <ConfirmDialog animatedTransition title="Enable wallet locking?" message="Use your account PIN to open the wallet. This can be reversed anytime" confirmLabel="Continue" onCancel={() => setConfirmLock(false)} onConfirm={() => void enableLock()} /> : null}
      {disableLock ? <WalletPinModal disableLock onCancel={() => setDisableLock(false)} onUnlocked={() => setDisableLock(false)} /> : null}

      {howOpen ? (
        <HowItWorksSheet
          eyebrow="Service balance"
          onClose={() => setHowOpen(false)}
          steps={[
            {
              body: "Add money once, then services you request are paid for from this balance.",
            title: "It is prepaid",
          },
          {
            // The limits come from the server, so this line follows a change
            // to them without an app release.
            body: `You can add between ${formatMoneyPaise(minRupees * 100)} and ${formatMoneyPaise(maxRupees * 100)} at a time.`,
            title: "How much you can add",
          },
          {
            body: "When you ask for a service, its price is held. It is charged only when the service is actually carried out, and released if it never runs.",
            title: "Held, then charged",
          },
          {
            body: "This balance buys Khatiyan services only. It cannot be sent to anyone, spent on rent or deposits, or withdrawn to a bank account.",
            title: "What it cannot do",
          },
          {
            body: "It stays on your balance for whenever you need it. If you close your Khatiyan account, whatever is left goes back to the bank account you paid from.",
            title: "Money you do not use",
          },
          ]}
          title="How it works"
        />
      ) : null}

      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
    </ScreenScrollView>
  );
}

/** Layered card artwork for the balance hero. */
function BalanceArtwork() {
  const { fonts } = useTheme();

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ bottom: 0, height: 170, position: "absolute", right: 0, width: 175 }}>
      <View style={{ backgroundColor: "#A8C8FB", borderRadius: 17, bottom: 16, height: 105, position: "absolute", right: 5, transform: [{ rotate: "12deg" }], width: 88 }} />
      <LinearGradient
        colors={["#7AB5FC", "#2D73DC"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ borderRadius: 17, bottom: 23, height: 119, position: "absolute", right: 67, transform: [{ rotate: "-15deg" }], width: 96 }}
      />
      <LinearGradient
        colors={["#FFFFFF", "#F0F6FF"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{
          borderColor: "#F7FAFF",
          borderRadius: 16,
          borderWidth: 1,
          bottom: 16,
          elevation: 5,
          height: 106,
          paddingHorizontal: 20,
          paddingTop: 11,
          position: "absolute",
          right: 25,
          shadowColor: "#6C91C2",
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: 0.2,
          shadowRadius: 9,
          transform: [{ rotate: "4deg" }],
          width: 118,
        }}
      >
        <Text style={{ color: "#91A9D0", fontFamily: fonts.display, fontSize: 37, lineHeight: 44 }}>₹</Text>
        <View style={{ backgroundColor: "#C9DDF9", borderRadius: 4, height: 6, marginTop: 2, width: 70 }} />
        <View style={{ backgroundColor: "#DFEAFB", borderRadius: 4, height: 6, marginTop: 8, width: 47 }} />
      </LinearGradient>
      <View style={{ backgroundColor: "#FFC351", borderRadius: 5, height: 25, position: "absolute", right: 47, top: 3, transform: [{ rotate: "19deg" }], width: 7 }} />
      <View style={{ backgroundColor: "#FFC351", borderRadius: 5, height: 24, position: "absolute", right: 21, top: 18, transform: [{ rotate: "41deg" }], width: 7 }} />
    </View>
  );
}

function SummaryTile({
  color,
  icon: Icon,
  label,
  tint,
  value,
}: {
  color: string;
  icon: ComponentType<LucideProps>;
  label: string;
  tint: string;
  value: string;
}) {
  const { colors, fonts } = useTheme();

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: tint,
        borderCurve: "continuous",
        borderRadius: 15,
        flex: 1,
        flexDirection: "row",
        gap: spacing.xs,
        minHeight: 66,
        paddingHorizontal: 8,
        paddingVertical: spacing.xs,
      }}
    >
      <View style={{ alignItems: "center", backgroundColor: color === colors.primary ? "#E1EDFF" : "#FFF2DD", borderRadius: 20, height: 40, justifyContent: "center", width: 40 }}>
        <Icon color={color} size={22} strokeWidth={2.1} />
      </View>
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <FitText minimumFontScale={0.8} numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12.5 }}>
          {label}
        </FitText>
        <FitText minimumFontScale={0.8} numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>
          {value}
        </FitText>
      </View>
    </View>
  );
}

/**
 * A tab's worth of statement, or the reason it is empty.
 *
 * <p>Both tabs render the same way. The service tab used to be a hard-coded
 * empty state that never looked at the ledger, so the day a hold was finally
 * placed it would still have said there were none.
 */
function EntryList({
  description,
  entries,
  title,
}: {
  description: string;
  entries: ServiceBalanceEntry[];
  title: string;
}) {
  if (entries.length === 0) {
    return (
      <EmptyState
        artworkNode={<EmptyDeposit size={120} />}
        compact
        description={description}
        title={title}
      />
    );
  }

  return (
    <View style={{ paddingBottom: spacing.md }}>
      {entries.map((entry, index) => (
        <View key={entry.id}>
          {index > 0 ? <Divider /> : null}
          <EntryRow entry={entry} />
        </View>
      ))}
    </View>
  );
}

/**
 * One statement line.
 *
 * <p>A hold and a spend are deliberately not the same colour or the same arrow:
 * "we are holding this" and "this is gone" is the distinction an owner opens a
 * statement to settle.
 */
function EntryRow({ entry }: { entry: ServiceBalanceEntry }) {
  const { colors, fonts, type } = useTheme();

  const spent = entry.type === "CHARGE";
  // A charge is the sum of everything it moved, whichever columns those were.
  //
  // There are three shapes and they have changed over time: a charge against a
  // hold moves RESERVED, a charge with nothing behind it moves OUTSTANDING, and
  // a charge for work Khatiyan already paid the provider for moves AVAILABLE.
  // Reading any one column printed the other two as "-₹0.00" — which is how a
  // Rs 15 identity check showed as nothing while the balance quietly dropped by
  // the right amount.
  const moved = spent
    ? -(Math.abs(entry.availableDeltaPaise)
        + Math.abs(entry.reservedDeltaPaise)
        + Math.abs(entry.outstandingDeltaPaise))
    : entry.availableDeltaPaise;
  const incoming = moved > 0;

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, minHeight: 62, paddingVertical: spacing.md }}>
      <View
        style={{
          alignItems: "center",
          height: 34,
          justifyContent: "center",
          width: 34,
        }}
      >
        {incoming ? (
          <ArrowDownToLine color={colors.jade} size={23} strokeWidth={2.2} />
        ) : (
          <ArrowUpRight color={spent ? colors.ink : colors.muted} size={21} strokeWidth={2.1} />
        )}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>
          {entryTitle(entry)}
        </FitText>
        <Text style={[type.caption, { color: colors.muted }]}>{formatEntryDate(entry.createdAt)}</Text>
      </View>

      <Text
        style={{
          color: spent ? colors.ink : incoming ? colors.jade : colors.muted,
          fontFamily: fonts.sansBold,
          fontSize: 15,
        }}
      >
        {moved > 0 ? "+" : "−"}
        {formatMoneyPaise(Math.abs(moved))}
      </Text>
    </View>
  );
}

function entryTitle(entry: ServiceBalanceEntry) {
  if (entry.memo) {
    return entry.memo;
  }
  switch (entry.type) {
    case "TOPUP":
      return "Money added";
    case "RESERVE":
      return "Held for a check";
    case "RELEASE":
      return "Hold returned";
    case "CHARGE":
      return "Identity check";
    case "REFUND":
      return "Money returned";
    case "CHARGEBACK":
      return "Payment reversed by the bank";
    default:
      return "Adjustment";
  }
}

/** Short and local, like every other date in the app. */
function formatEntryDate(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function formatSummaryDate(value: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).format(value);
}

function QuickAmount({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  const { colors, fonts } = useTheme();

  return (
    <AnimatedPressable
      accessibilityLabel={`Add ${label}`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: selected ? "#FFF0F3" : colors.surface,
        borderColor: selected ? colors.danger : colors.border,
        borderRadius: 12,
        borderWidth: 1,
        flex: 1,
        height: 38,
        justifyContent: "center",
        paddingHorizontal: spacing.sm,
      }}
    >
      <FitText
        numberOfLines={1}
        style={{
          color: selected ? colors.danger : colors.muted,
          fontFamily: fonts.sansBold,
          fontSize: 13,
          lineHeight: 17,
          textAlign: "center",
        }}
      >
        {label}
      </FitText>
    </AnimatedPressable>
  );
}
import { CircleHelp } from "lucide-react-native";
import { FitText } from "@/components/fit-text";
