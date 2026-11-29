import { NativeModules, Platform, TurboModuleRegistry } from "react-native";

/**
 * Razorpay's own payment sheet, opened inside the app (user, 2026-11-28: the
 * wallet top-up should look like a bus booking app's "Pay ₹87" sheet, not a
 * browser page on localhost:8080).
 *
 * <p>The sheet comes from the native SDK (react-native-razorpay), so it exists
 * only in a build made after the SDK was added. Expo Go and older dev builds
 * report "unavailable", and the caller falls back to the browser page.
 *
 * <p>What the sheet reports is never the truth about the money: only the
 * webhook credits, so the caller asks the server afterwards either way.
 */
export type RazorpaySheetResult = "paid" | "cancelled" | "failed" | "unavailable";

export type RazorpaySheetOptions = {
  amount: number;
  currency: string;
  description: string;
  key: string;
  name: string;
  order_id: string;
  prefill?: { contact?: string; name?: string };
  /** Seconds before Razorpay closes its own screen (2026-11-28). */
  timeout?: number;
  theme?: { color?: string };
};

type RazorpayError = { code?: number; description?: string };

/** Whether this build carries Razorpay's native SDK. */
export function hasNativeRazorpay() {
  if (Platform.OS === "web") return false;
  try {
    return Boolean(TurboModuleRegistry.get("RNRazorpayCheckout") ?? NativeModules.RNRazorpayCheckout);
  } catch {
    return false;
  }
}

/** Razorpay's "payment cancelled" code: the owner closed the sheet. */
const PAYMENT_CANCELLED = 0;

export async function openRazorpaySheet(options: RazorpaySheetOptions): Promise<{ reason?: string; result: RazorpaySheetResult }> {
  if (!hasNativeRazorpay()) {
    return { reason: "this build has no Razorpay SDK", result: "unavailable" };
  }
  let checkout: { open: (options: RazorpaySheetOptions) => Promise<unknown> };
  try {
    // Required here, not imported at the top: the package touches its native
    // module as it loads, and a build without it must keep the screen alive.
    checkout = (require("react-native-razorpay") as { default: typeof checkout }).default;
  } catch (error) {
    return { reason: error instanceof Error ? error.message : String(error), result: "unavailable" };
  }
  try {
    await checkout.open(options);
    return { result: "paid" };
  } catch (error) {
    const refused = (error ?? {}) as RazorpayError;
    return {
      reason: refused.description,
      result: refused.code === PAYMENT_CANCELLED ? "cancelled" : "failed",
    };
  }
}
