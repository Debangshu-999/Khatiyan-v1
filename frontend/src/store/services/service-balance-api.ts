import { api } from "@/store/api";

/**
 * The owner's prepaid Service balance.
 *
 * <p>Money paid in advance for Khatiyan's own paid services. It buys those
 * services only — it cannot be withdrawn, sent to anyone, or spent on rent or
 * deposits. Money leaves only the way it came in, as a refund to the card that
 * paid, and no screen may offer another exit.
 */
export type ServiceBalanceEntryType =
  | "TOPUP"
  | "RESERVE"
  | "RELEASE"
  | "CHARGE"
  | "REFUND"
  | "CHARGEBACK"
  | "ADJUSTMENT";

export type ServiceBalanceReferenceType = "TOP_UP" | "VERIFICATION" | "REFUND" | "MANUAL";

/**
 * One line of the statement.
 *
 * <p>All three deltas travel rather than one net figure: a hold and a spend
 * look identical in a single number, and telling those apart is the whole
 * reason an owner opens a statement. Outstanding is the one a charge lands on
 * when the balance could not cover it.
 */
export type ServiceBalanceEntry = {
  id: string;
  type: ServiceBalanceEntryType;
  availableDeltaPaise: number;
  reservedDeltaPaise: number;
  outstandingDeltaPaise: number;
  availableAfterPaise: number;
  reservedAfterPaise: number;
  outstandingAfterPaise: number;
  referenceType: ServiceBalanceReferenceType;
  referenceId: string | null;
  memo: string | null;
  createdAt: string;
};

export type ServiceBalance = {
  walletLockEnabled: boolean;
  availablePaise: number;
  /** Held against checks already asked for. Not spendable, not yet spent. */
  reservedPaise: number;
  totalPaise: number;
  /**
   * What the owner owes.
   *
   * <p>A service can run on an empty balance rather than stranding a manager
   * mid-onboarding, and the cost waits here. The balance itself never goes
   * negative, so this is shown as pending charges beside it.
   */
  outstandingPaise: number;
  /**
   * What could go back to the cards that paid it, and zero while anything is
   * owed. Read by the account-closure flow, which is the only way unused money
   * leaves this balance.
   */
  refundablePaise: number;
  /** Dues at the ceiling, or the account locked. No new work runs. */
  servicesSuspended: boolean;
  currency: string;
  minTopUpPaise: number;
  maxTopUpPaise: number;
  quickAmountsPaise: number[];
  /** False until the gateway is configured. The screen still reads. */
  topUpEnabled: boolean;
  recentEntries: ServiceBalanceEntry[];
};

export type TopUpStatus = "CREATED" | "AUTHORIZED" | "PAID" | "FAILED" | "EXPIRED";

export type ServiceBalanceTopUp = {
  id: string;
  amountPaise: number;
  status: TopUpStatus;
  providerOrderId: string | null;
  /** The publishable key. The secret never leaves the server. */
  providerKeyId: string;
  currency: string;
  /**
   * The page to open for payment, rendered by our own server: the FALLBACK
   * only (2026-11-28). The app opens Razorpay's native sheet from
   * providerOrderId and providerKeyId, and uses this page, in an in-app browser
   * tab, only in a build without the SDK (Expo Go, an older dev build).
   */
  checkoutUrl: string;
  expiresAt: string;
  paidAt: string | null;
};

/** A page of the statement, in Spring's shape. */
export type ServiceBalanceEntryPage = {
  content: ServiceBalanceEntry[];
  number: number;
  totalPages: number;
  totalElements: number;
  last: boolean;
};

export const serviceBalanceApi = api.injectEndpoints({
  endpoints: (builder) => ({
    setWalletLock: builder.mutation<{ enabled: boolean; token: string | null; expiresAt: string | null }, { enabled: boolean; pin?: string }>({
      query: (body) => ({ url: "/api/v1/service-balance/wallet-lock", method: "POST", body }),
    }),
    unlockWallet: builder.mutation<{ token: string; expiresAt: string }, { pin: string }>({
      query: (body) => ({ url: "/api/v1/service-balance/unlock", method: "POST", body }),
    }),
    getServiceBalance: builder.query<ServiceBalance, void>({
      query: () => ({ url: "/api/v1/service-balance" }),
      providesTags: ["ServiceBalance"],
    }),

    listServiceBalanceEntries: builder.query<ServiceBalanceEntryPage, { page?: number; size?: number } | void>({
      query: (args) => ({
        params: { page: args?.page ?? 0, size: args?.size ?? 20 },
        url: "/api/v1/service-balance/entries",
      }),
      providesTags: ["ServiceBalance"],
    }),

    /**
     * Starts a checkout.
     *
     * <p>Does NOT add money. It returns the gateway order the checkout sheet
     * opens against, and the balance only moves when the gateway tells the
     * server it captured the payment.
     */
    startServiceBalanceTopUp: builder.mutation<ServiceBalanceTopUp, { amountPaise: number }>({
      query: (body) => ({ body, method: "POST", url: "/api/v1/service-balance/top-ups" }),
    }),

    /**
     * The server's view of a checkout, polled after the sheet closes.
     *
     * <p>Deliberately not cached and never tagged: the answer changes the
     * moment the webhook lands, and a cached "not paid yet" is exactly the
     * wrong thing to show.
     */
    getServiceBalanceTopUp: builder.query<ServiceBalanceTopUp, string>({
      query: (topUpId) => ({ url: `/api/v1/service-balance/top-ups/${topUpId}` }),
    }),
    /**
     * The same read, held by the server until the top-up is settled or the wait
     * runs out (2026-11-28). Used while Razorpay's own screen covers the app,
     * when the app's timers are paused but a reply still lands. Under the app's
     * 20 second request timeout. A mutation, not a cached read: each ask is
     * its own, and a dropped one must not raise the app's could-not-load screen.
     */
    awaitServiceBalanceTopUp: builder.mutation<ServiceBalanceTopUp, { topUpId: string; waitSeconds: number }>({
      query: ({ topUpId, waitSeconds }) => ({ method: "GET", params: { waitSeconds }, url: `/api/v1/service-balance/top-ups/${topUpId}` }),
    }),
  }),
  // Fast Refresh re-runs this module on every edit; see dashboard-api.ts.
  overrideExisting: __DEV__ ? true : "throw",
});

export const {
  useSetWalletLockMutation,
  useUnlockWalletMutation,
  useGetServiceBalanceQuery,
  useGetServiceBalanceTopUpQuery,
  useLazyGetServiceBalanceTopUpQuery,
  useAwaitServiceBalanceTopUpMutation,
  useListServiceBalanceEntriesQuery,
  useStartServiceBalanceTopUpMutation,
} = serviceBalanceApi;
