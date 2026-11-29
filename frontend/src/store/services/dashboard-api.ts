import { api } from "@/store/api";
import type { PaymentIntentDigest } from "@/store/services/payment-intent-api";

export type DashboardProperty = {
  propertyId: string;
  name: string;
  referenceCode: string;
  city: string | null;
  type: string;
};

export type OccupancySnapshot = {
  activeTenants: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  roomCount: number;
  unavailableRooms: number;
};

export type TenancySnapshot = {
  activeTenants: number;
  onNotice: number;
  startedThisMonth: number;
  endedThisMonth: number;
  upcomingExits: number;
  activeTenantsPrevMonth: number;
  startedPrevMonth: number;
  endedPrevMonth: number;
};

export type MoneySnapshot = {
  billedThisMonthPaise: number;
  collectedThisMonthPaise: number;
  pendingPaise: number;
  overduePaise: number;
  overdueCount: number;
  billedPrevMonthPaise: number;
  collectedPrevMonthPaise: number;
};

export type TodayDigest = {
  paymentsMadeToday: number;
  paymentsMadeTodayPaise: number;
  concernsRaisedToday: number;
  tenanciesStartedToday: number;
  tenanciesEndingToday: number;
};

/**
 * A booked stay that can't start because its bed is not free yet. Listed on
 * the action center until it starts.
 */
export type BlockedBooking = {
  bookingTenancyId: string;
  tenantName: string | null;
  roomId: string;
  roomNumber: string | null;
  startDate: string;
  /** PENDING_EXIT: the stay in the bed is past its checkout. STAY_NOT_ENDED: due and not ended. ROOM_CHANGE_NOT_DONE: the move freeing it hasn't run. */
  reason: "PENDING_EXIT" | "STAY_NOT_ENDED" | "ROOM_CHANGE_NOT_DONE";
  /** The stay holding the bed: the one to end, or whose room change hasn't run. */
  blockingTenancyId: string | null;
  blockingTenantName: string | null;
};

export type AttentionSummary = {
  paymentsOverdue: number;
  concernsUnattended24h: number;
  escalatedConcerns: number;
  /** Escalated concerns someone has taken up and not resolved (2026-11-27); absent on older responses. */
  stalledConcerns?: number;
  /** yyyy-MM the oldest overdue bill is filed under, null with none (2026-11-27). */
  oldestOverdueMonth?: string | null;
  pendingExitRequests: number;
  pendingRoomChangeRequests: number;
  upcomingExits: number;
  /** Current stays due to check out today; absent on pre-upgrade cached responses. */
  exitsDueToday?: number;
  exitsPastDue: number;
  tenantsOnNotice: number;
  pendingDepositSettlements: number;
  /** Enquiries from the property's public profile with no answer yet. */
  newEnquiries: number;
  /**
   * Salaries unpaid for the current payroll month.
   *
   * <p>Counted all month, unlike the end-of-month push reminder that chases the
   * same condition — so the two deliberately disagree on timing.
   */
  salaryPaymentsDue: number;
  /** Agreements signed by the owner and still waiting on the tenant. */
  agreementsPendingAcceptance: number;
};

export type BudgetAttentionLevel = "NONE" | "APPROACHING" | "EXCEEDED";

export type BudgetAttention = {
  level: BudgetAttentionLevel;
  effectiveBudgetPaise: number;
  spentPaise: number;
  overPaise: number;
  remainingPaise: number;
};

export type ConcernQueueSummary = {
  open: number;
  underReview: number;
  inProgress: number;
  escalated: number;
  reopened: number;
  resolvedThisWeek: number;
};

export type RecentActivityType =
  // A tenant was added and is waiting to sign. Distinct from TENANCY_STARTED,
  // which now means what it says: they signed and it began.
  | "TENANT_ONBOARDED"
  | "TENANCY_STARTED"
  | "TENANCY_ENDED"
  | "TENANCY_ROOM_CHANGED"
  | "TENANCY_EXIT_REQUESTED"
  | "PAYMENT_RECORDED"
  | "CONCERN_RAISED"
  | "CONCERN_ASSIGNED"
  | "CONCERN_TAKEN_UP"
  | "CONCERN_ESCALATED"
  | "CONCERN_RESOLVED"
  | "NOTICE_PUBLISHED"
  | "ROOM_MAINTENANCE_STARTED"
  | "ROOM_MAINTENANCE_ENDED"
  | "ROOM_DEACTIVATED"
  | "ROOM_REACTIVATED"
  | "STAFF_ADDED"
  | "STAFF_REMOVED"
  | "MANAGER_ADDED"
  | "MANAGER_REMOVED";

// Day group, computed server-side in IST — the device clock is not necessarily
// in the owner's zone, so the client must not work "today" out for itself.
// Only three: the feed is a rolling 7-day window, so nothing older reaches here.
export type ActivityDayBucket = "TODAY" | "YESTERDAY" | "EARLIER_THIS_WEEK";

export type RecentActivityItem = {
  type: RecentActivityType;
  title: string;
  subtitle: string | null;
  occurredAt: string;
  dayBucket: ActivityDayBucket;
};

export type OwnerDashboard = {
  property: DashboardProperty;
  occupancy: OccupancySnapshot;
  tenancy: TenancySnapshot;
  money: MoneySnapshot;
  today: TodayDigest;
  attention: AttentionSummary;
  /** Absent on a response from before bookings could be blocked. */
  blockedBookings?: BlockedBooking[];
  budget: BudgetAttention;
  concerns: ConcernQueueSummary;
  /**
   * UPI payment claims waiting on the owner.
   *
   * <p>Its own block rather than another count on `attention`: the tile shows
   * three figures, and that summary is a list of single numbers.
   */
  paymentIntents: PaymentIntentDigest;
  /** Live property-side work queues, absent on responses cached before this upgrade. */
  // moveInsToday: confirmed and moving in today, the Home card under Property Leads (user, 2026-10-27).
  bookings?: { awaitingResponse: number; tokenClaims: number; awaitingConfirmation: number; moveInsDue: number; tokenDecisions: number; moveInsToday?: number };
  visits?: { arrivalsToday: number; attendanceOverdue: number };
  enquiries?: { unassigned: number; awaitingResponse: number; callsToRecord: number };
  recentActivity: RecentActivityItem[];
  /** Move-in checklists a tenant disputed, waiting on management (2026-11-21). Absent on older servers. */
  moveInDisputes?: { tenancyId: string; tenantName: string | null; roomNumber: string | null }[];
  generatedAt: string;
};

export const dashboardApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getOwnerDashboard: builder.query<OwnerDashboard, string>({
      query: (propertyId) => `/api/v1/dashboard/owner/${propertyId}`,
      // "Enquiry" included so responding to one refreshes the action centre's
      // "New enquiries" row. Its count rides in on `attention.newEnquiries`, so
      // without this the row keeps the old number while the property-card badge
      // — which reads the enquiry endpoint directly — already dropped.
      providesTags: ["Tenancy", "BillingCycle", "Concern", "Staff", "Expense", "Enquiry", "Booking", "EnquiryChat", "PaymentIntent", "Deposit", "Property"],
    }),
  }),
  // Fast Refresh re-runs this whole module on every edit, so injectEndpoints
  // sees endpoints it already registered and logs an error for each one — two
  // dozen of them behind a red overlay, none of them real. Allowed in dev for
  // that reason; "throw" in production, where the module runs once and a second
  // registration really would be a duplicate name.
  overrideExisting: __DEV__ ? true : "throw",
});

export const { useGetOwnerDashboardQuery } = dashboardApi;
