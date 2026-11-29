import type { VerifiedTenantBadge } from "@/store/services/auth-api";
import { api, ifMatch } from "@/store/api";
import type { Gender } from "@/store/services/auth-api";
import type { Page } from "@/store/pagination";
import type { DamageLevel, NoticePeriod } from "@/store/services/property-api";

export type TenancyBillingType = "DAILY" | "MONTHLY";
export type TenancyStatus =
  | "PENDING_ACCEPTANCE"
  | "SCHEDULED"
  | "ACTIVE"
  | "ON_NOTICE"
  | "ON_PREMATURE_NOTICE"
  /** Past its checkout date, waiting for someone to end it. The bed is held, everything else has stopped. */
  | "PENDING_EXIT"
  | "EXITED"
  | "EVICTED"
  | "CANCELLED";

/**
 * How a tenancy's status is named to a reader.
 *
 * <p>Both notice statuses collapse to "On notice". Whether a stay is leaving at
 * the end of its term or before it is an internal distinction that decides
 * which charges apply at move-out — it is not a state anybody needs read back
 * to them, and "On premature notice" invites the reader to work out what makes
 * theirs premature. Every flow that acts on the difference still keys off the
 * real status; only the label collapses.
 */
export function tenancyStatusLabel(status: TenancyStatus) {
  if (status === "ON_NOTICE" || status === "ON_PREMATURE_NOTICE") {
    return "On notice";
  }
  // "Pending Acceptance" never says WHAT is unaccepted. The bed is already
  // reserved and the tenant is onboarded; the only thing outstanding is their
  // signature on the agreement, so the label says so.
  if (status === "PENDING_ACCEPTANCE") {
    return "Pending agreement";
  }
  // Just "Booked" (user, 2026-09-30). It was "Booked for future start", which
  // the card chip and the status filter both had to fit.
  if (status === "SCHEDULED") {
    return "Booked";
  }
  if (status === "PENDING_EXIT") {
    return "Pending exit";
  }
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export type EarlyExitPenaltyType = "REMAINING_TERM" | "FIXED";

/** How a charge assessed at move-out is collected. Mirrors the server enum. */
export type ExitChargeInstrument = "DEPOSIT" | "ONE_OFF_BILL";

export type ExitCustomCharge = { reason: string; amountPaise: number };

/** How money collected at move-out actually arrived. Mirrors the server enum. */
export type ExitCollectionMethod = "CASH" | "UPI" | "CARD" | "CHEQUE" | "OTHER" | "BANK_TRANSFER";

export type ExitCharge = {
  amountPaise: number;
  instrument: ExitChargeInstrument;
  reason: string | null;
  /** Only meaningful for a billed charge; ignored for a deposit deduction. */
  collectedVia: ExitCollectionMethod | null;
};

/**
 * Everything the end-tenancy screen decided, sent as one call.
 *
 * <p>Damage travels as item NAMES, not amounts — the server prices them from
 * the property's own schedule, so a stale client cannot invent a charge.
 */
export type EndTenancyPayload = {
  tenancyId: string;
  /** The stay's version this screen loaded. Travels as If-Match, not in the body. */
  version: number;
  /**
   * The early-exit charge, possibly split: part taken from the deposit and the
   * rest billed, for when one charge outgrows the deposit.
   */
  earlyExitCharges: ExitCharge[];
  /** Null for stays with no deposit account (daily stays). */
  depositPayable: boolean | null;
  /**
   * Every damage record still open on the stay, in one list or the other.
   * Billed damage never comes here, it is a Damage bill raised before the exit.
   */
  damages: {
    recordIds: string[];
    waivedRecordIds: string[];
  } | null;
  /** Anything that is not damage. Billed and recorded paid, never the deposit. */
  customCharges: ExitCustomCharge[];
  /** How the Other charges were collected. */
  collectedVia: ExitCollectionMethod | null;
  /** Advisory: recorded as the actor's assessment, never a gate. */
  checklistConfirmed: string[];
  /**
   * Photo of the money collected at move-out. One for the whole exit — every
   * billed charge lands on a single bill and a single payment. Null when
   * nothing is billed.
   */
  proofImageUrl: string | null;
};

export type TenancySummary = {
  id: string;
  referenceCode: string;
  /** Null on a daily guest stay, which has no account behind it. */
  userId: string | null;
  tenantName: string | null;
  tenantPhone: string | null;
  /** The tenant's profile photo (2026-11-01). Null without one, or on a guest stay. */
  tenantPhotoUrl: string | null;
  /** The tenant holds the Verified tenant badge (2026-11-28). */
  tenantVerified?: boolean;
  tenantPhoneVerified: boolean;
  tenantProfileCompleted: boolean;
  propertyId: string;
  roomId: string;
  createdByUserId: string;
  billingType: TenancyBillingType;
  rentAmountPaise: number | null;
  depositAmountPaise: number | null;
  dailyRatePaise: number | null;
  startDate: string;
  plannedEndDate: string | null;
  endDate: string | null;
  /**
   * THE day this stay is due to end, from the server: a notice's end date, or
   * the planned end a daily stay or a fixed term carries. Read this, never pick
   * between the two by billing type: that is what hid every fixed term.
   */
  checkoutDate: string | null;
  /** How many days before its checkout this stay shows "Ends soon": 7, 15 or 30 by term length. */
  endingSoonLeadDays: number;
  status: TenancyStatus;
  createdAt: string;
  billingStarted: boolean;
  tosAccepted: boolean;
  // Agreement-backed tenancies carry stamped lock-in terms and exit premature-only.
  /** True when the agreement runs for a fixed term rather than indefinitely. */
  fixedTerm: boolean;
  /** Stamped fixed agreement length; null for indefinite, absent on older responses. */
  agreementValidityMonths?: number | null;
  /** The day a fixed term — and the tenancy — ends. Null when indefinite. */
  agreementEndDate: string | null;
  /** What leaving early costs, in the owner's words. Applied by a person. */
  earlyExitRule: string | null;
  // Null on tenancies onboarded before the declaration was required.
  idCheckConfirmed?: boolean | null;
  idCheckedAt?: string | null;
  /**
   * A daily stay recorded against a guest register rather than an account.
   *
   * <p>Read this rather than testing userId for null: what it changes is
   * behaviour, not just a missing value. There is nobody to notify, nobody to
   * message, and no tenant-side view of the stay.
   */
  guestStay: boolean;
  /** Optional even on a guest stay — a walk-in often has no reason to give one. */
  guestEmail: string | null;
  guestAddress: string | null;
  /** Stated at check-in and never recomputed. */
  guestAge: number | null;
  guestGender: Gender | null;
  /**
   * The row's version (2026-09-28). Sent back as If-Match when a screen acts on
   * the stay, so a stay someone else changed since is refused, not overwritten.
   */
  version: number;
  /**
   * Existing-tenant onboarding (2026-10-28): carried over from before Khatiyan.
   * `startDate` is then the first Khatiyan bill's day and `movedInOn` the day
   * they really moved in. Optional so a cached response from before still reads.
   */
  transitioned?: boolean;
  movedInOn?: string | null;
  /** Owed at the switch, raised as an opening one-off bill when billing starts. */
  openingDuesPaise?: number | null;
  openingDuesNote?: string | null;
  /** Their paper agreement carries over, its photos on file: no deed is signed in the app. */
  agreementOnPaper?: boolean;
  paperAgreementPhotoUrls?: string[] | null;
  /** The owner declared their identity was verified before Khatiyan. */
  verifiedBeforeKhatiyan?: boolean;
  /** Onboarded from a booking: management cannot remove it while its agreement is pending (2026-10-29). */
  fromBooking?: boolean;
  /** This stay's own move-out checklist (2026-10-29); null on a stay from before, which reads the property's. */
  moveOutChecklist?: string[] | null;
};

export type TenantPropertySummary = {
  id: string;
  referenceCode: string;
  ownerId: string;
  name: string;
  address: string;
  city: string;
  state: string | null;
  pincode: string;
};

export type TenantRoomSummary = {
  id: string;
  propertyId: string;
  roomNumber: string;
  floor: string | null;
  capacity: number;
  occupiedCount: number;
  availableVacancies: number;
  baseRentPaise: number;
  roomType: string;
  conditioning: string;
  status: string;
  active: boolean;
};

export type TenantActiveTenancy = {
  /** The tenant's own account, sent with the stay: their profile reads name, phone and photo from it. */
  user?: {
    id: string;
    phone: string | null;
    fullName: string | null;
    profilePhotoUrl: string | null;
    phoneVerified: boolean;
    profileCompleted: boolean;
  };
  tenancy: TenancySummary;
  property: TenantPropertySummary;
  room: TenantRoomSummary;
};

/**
 * How long a lapsed exit request stays re-raisable on its original notice
 * anchor. Mirrors TenancyExitRequest.RE_RAISE_WINDOW_HOURS on the server.
 *
 * Once this passes, a rejected request is finally dead — the tenant can still
 * leave, but through a fresh request in the next payment window. An expired one
 * is different: nobody ever answered it, so the tenant may raise a completely
 * new request in the same cycle once this window shuts.
 */
export const RE_RAISE_WINDOW_HOURS = 48;

export type TenancyExitRequestType = "NORMAL_NOTICE" | "PREMATURE";
export type TenancyExitRequestStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXECUTED"
  /** Nobody reviewed it within 5 days. Inert — nothing about the tenancy changed. */
  | "EXPIRED"
  /** Tenant asked to undo an approved exit; still on notice until the owner decides. */
  | "WITHDRAWAL_REQUESTED";

export type TenancyExitRequest = {
  id: string;
  /** Short code shown to both sides. Display this, never the id. */
  referenceCode: string;
  tenancyId: string;
  tenantUserId: string;
  tenantName: string | null;
  propertyId: string;
  roomId: string;
  /** On the tenant's own list only (2026-11-11): the property and room it was raised from. */
  propertyName?: string | null;
  roomNumber?: string | null;
  type: TenancyExitRequestType;
  status: TenancyExitRequestStatus;
  requestedCheckoutDate: string;
  approvedCheckoutDate: string | null;
  tenantReason: string | null;
  adminNotes: string | null;
  finalBillingAmountPaise: number | null;
  depositPayable: boolean | null;
  depositSettlementAmountPaise: number | null;
  decidedByUserId: string | null;
  decidedByName: string | null;
  decidedByRole?: string | null;
  decidedAt: string | null;
  executedAt: string | null;
  /** The date the notice counts from; inherited from the request this re-raises. */
  noticeAnchorDate: string;
  /** The expired/rejected request this one re-raises — walk it to build the chain. */
  supersededRequestId: string | null;
  withdrawalRequestedAt: string | null;
  withdrawalReason: string | null;
  withdrawalDecidedAt: string | null;
  withdrawalDecidedByUserId: string | null;
  withdrawalDecidedByName: string | null;
  withdrawalDecidedByRole?: string | null;
  withdrawalAdminNotes: string | null;
  /** Server-computed: whether the tenant may still ask to undo this approval. */
  withdrawalWindowOpen: boolean;
  /** Server-computed: this rejected/expired request may be corrected now. */
  reRaiseAllowed: boolean;
  /**
   * When this stops being interactive and drops into history. Null means an
   * open-ended wait (a withdrawal the owner has not answered).
   *
   * Distinct from status: an approved exit stays APPROVED after this passes,
   * because that is what the execution scheduler looks for.
   */
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

/** The dates a tenant may choose to leave on. */
export type ExitCheckoutWindow = {
  noticePeriod: NoticePeriod;
  noticeAnchorDate: string;
  /** The soonest they can leave having served the full notice — no consequence. */
  earliestCheckoutDate: string;
  latestCheckoutDate: string;
  /** The earliest legal selection, including the ten-day product rule. */
  earliestPossibleDate: string;
  prematureExitAllowed: boolean;
  minimumLeadDays: number;
  restrictionMessage: string | null;
  /** True when the notice-served date is a single date rather than a range. */
  fixed: boolean;
  /** True when this window belongs to a re-raise of a lapsed request. */
  reRaise: boolean;
  /** The bill's request window (2026-11-11): its first day to its due date. */
  requestWindowOpensOn?: string | null;
  requestWindowClosesOn?: string | null;
  /** The next bill's first day, when the window opens again. */
  nextRequestWindowOpensOn?: string | null;
};

export type CreateExitRequestPayload = {
  /** Null takes the earliest, which for whole-month notice is the only option. */
  chosenCheckoutDate: string | null;
  reason: string | null;
};

export type TenancyRoomChangeRequestStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXECUTED"
  /** Nobody reviewed it within 5 days. */
  | "EXPIRED";

/**
 * A bed in a full room that a new monthly stay can be booked into ahead. The
 * server's one rule: an approved room change, or a stay certain to end soon
 * (an approved exit past its withdrawal window, or a fixed term, inside its
 * Ends-soon window).
 */
export type UpcomingVacancy = {
  roomId: string;
  availableFrom: string;
  source: "ROOM_CHANGE" | "EXIT";
};

export type TenancyRoomChangeRequest = {
  id: string;
  /** Short code shown to both sides. Display this, never the id. */
  referenceCode: string;
  tenancyId: string;
  tenantUserId: string;
  tenantName: string | null;
  propertyId: string;
  currentRoomId: string;
  targetRoomId: string;
  billingCycleId: string;
  status: TenancyRoomChangeRequestStatus;
  effectiveTransferDate: string;
  tenantReason: string | null;
  adminNotes: string | null;
  requestedRoomRentAmountPaise: number;
  executedRentAmountPaise: number | null;
  decidedByUserId: string | null;
  decidedByName: string | null;
  decidedByRole?: string | null;
  decidedAt: string | null;
  executedAt: string | null;
  /** When this stops being interactive. */
  expiresAt: string | null;
  /** The rejected request this corrected request replaces. */
  supersededRequestId: string | null;
  /** Server-computed: this rejected request may be corrected now. */
  reRaiseAllowed: boolean;
  /** Server-computed: management may still return this approval for review. */
  approvalRevertAllowed: boolean;
  /** The outgoing bed is already reserved for an incoming monthly tenant. */
  outgoingBedBooked: boolean;
  /** On the tenant's own list only (2026-11-11): the property, and the rooms from and to. */
  propertyName?: string | null;
  currentRoomNumber?: string | null;
  targetRoomNumber?: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

export type CreateRoomChangeRequestPayload = {
  reason: string | null;
  targetRoomId: string;
};

export type CreatePrematureExitRequestPayload = {
  reason: string | null;
  requestedCheckoutDate: string;
};


/**
 * Approving fixes the tenant's requested date, so no date is sent.
 *
 * <p>The server refuses any other value: changing the date here moved someone's
 * last day without their agreement, and accepted dates already in the past. A
 * different date means rejecting the request so the tenant can raise a new one.
 */
export type ApproveExitRequestPayload = {
  adminNotes?: string | null;
};

/**
 * What the account already holds, for the onboarding form to prefill.
 *
 * <p>A non-null field is rendered READ-ONLY and never written back. An owner
 * filling in an onboarding form is not editing somebody else's profile, and
 * letting them overwrite an address its owner had chosen would be a quiet way to
 * do exactly that.
 */
export type TenantPrefill = {
  permanentAddress: string | null;
  permanentAddressPincode: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
};

export type TenantLookup = {
  exists: boolean;
  fullName: string | null;
  activeTenant: boolean;
  canOnboard: boolean;
  message: string;
  /** Null for a phone with no account — everything is entered fresh. */
  prefill: TenantPrefill | null;
  /** The tenant's Verified tenant badge, for the owner to use instead of a check (2026-11-28). */
  verifiedTenant: VerifiedTenantBadge | null;
  /** The account holds the badge, whatever the answer (2026-11-29). Absent from a server before then. */
  badgeHolder?: boolean;
};

/**
 * Books a daily stay for a guest who will never open the app.
 *
 * <p>No phone lookup and no account at the end of it. What the owner fills in
 * is a register entry — the same details a hotel desk takes — written straight
 * onto the tenancy.
 *
 * <p>Monthly tenancies do not come through here. They carry an agreement, so
 * they go through onboardTenantWithAgreement instead.
 */
export type OnboardDailyStayPayload = {
  propertyId: string;
  roomId: string;
  startDate: string;
  /** Checkout day. Required — a daily stay is priced by its length. */
  plannedEndDate: string;
  guestName: string;
  guestPhone: string;
  /** The one field the owner may leave blank. */
  guestEmail?: string | null;
  guestAddress: string;
  /** Age as stated at check-in, not a date of birth. */
  /** `YYYY-MM-DD` as the guest's ID shows it. The register's age is worked out from it. */
  guestDateOfBirth: string;
  guestGender: Gender;
  // The owner declaring they checked the guest's ID proof and photograph.
  // The server rejects onboarding without it.
  /** Confirmed, which document, and its last four digits — all three or none. */
  idCheck: {
    confirmed: boolean;
    documentType: string | null;
    lastFour: string;
    /** As the owner checked it. Required on every manual check, never UNDECLARED. */
    gender: Gender | null;
    /** `YYYY-MM-DD` as the ID shows it. Required on a monthly stay (the 18+ check), null on a daily one. */
    dateOfBirth: string | null;
  };
};

export type TenancyOnboardingResult = {
  tenantAccountCreated: boolean;
  tenancy: TenancySummary;
};

/** The room's condition at move-in, as filled in at onboarding (2026-10-29). */
/** How an item is at move-in (user, 2026-11-07): set fresh for every tenancy, separate from damage levels. */
export type ItemCondition = "WORKING" | "DAMAGED" | "BROKEN";

export const ITEM_CONDITIONS: { label: string; value: ItemCondition }[] = [
  { label: "Working", value: "WORKING" },
  { label: "Damaged", value: "DAMAGED" },
  { label: "Broken", value: "BROKEN" },
];

export type MoveInChecklistInput = {
  /** Each item with 1 to 3 photos of it (2026-10-29). */
  items: { name: string; damageLevel?: DamageLevel | null; condition: ItemCondition; note: string | null; custom: boolean; photoUrls: string[]; section: MoveInSection }[];
  /** At least 1 (2026-10-29). */
  keysHandedOver: number | null;
};

/** Room: basic things and anything added. Amenities: the room's own. Bathroom: an attached bathroom's things. */
export type MoveInSection = "ROOM" | "AMENITY" | "BATHROOM";

export type MoveInChecklist = {
  tenancyId: string;
  items: MoveInChecklistItem[];
  keysHandedOver: number | null;
  recordedAt: string;
  /** 48 hours after it was recorded. */
  respondBy: string;
  /** DISPUTED and RESOLVED since 2026-11-21: a dispute waits on management, then on the tenant. */
  /** LAPSED (2026-11-27): the property left the dispute unanswered 48 hours, so the tenant's version stands. */
  status: "PENDING" | "ACCEPTED" | "NOTED" | "ACCEPTED_BY_DEFAULT" | "DISPUTED" | "RESOLVED" | "LAPSED";
  tenantNote: string | null;
  respondedAt: string | null;
  /** True for the stay's tenant while they may still answer (accept). */
  canRespond: boolean;
  /** True for the tenant while they may still dispute: one round, before any answer. */
  canDispute?: boolean;
  /** True for management while a dispute waits on them. */
  canResolve?: boolean;
  disputedAt?: string | null;
  resolvedAt?: string | null;
  /** NA to D3 and what each means at the stay's property. */
  levels: { level: DamageLevel; description: string }[];
};

/** One item on a move-in checklist, with its dispute and how it was answered (2026-11-21). */
export type MoveInChecklistItem = {
  name: string;
  damageLevel?: DamageLevel | null;
  condition: ItemCondition;
  note: string | null;
  custom: boolean;
  photoUrls: string[];
  section: MoveInSection;
  disputeReason?: string | null;
  disputePhotoUrl?: string | null;
  resolution?: "CORRECTED" | "KEPT" | "LAPSED" | null;
  resolutionNote?: string | null;
  originalCondition?: ItemCondition | null;
  originalPhotoUrls?: string[] | null;
};

/** Someone sharing the tenant's room (2026-11-11): a first name and initial, and since when. */
export type Roommate = { tenancyId: string; name: string; since: string };

/** One item in the tenant's own room and the damage level it is at (2026-11-11). */
export type MyRoomItem = {
  itemName: string;
  section: MoveInSection | null;
  level: DamageLevel | null;
  photoUrls: string[];
  updatedAt: string;
};

export const tenancyApi = api.injectEndpoints({
  endpoints: (builder) => ({
    listMyRoommates: builder.query<Roommate[], void>({
      query: () => "/api/v1/tenancies/me/roommates",
      providesTags: ["Tenancy"],
    }),
    listMyRoomItems: builder.query<MyRoomItem[], void>({
      query: () => "/api/v1/tenancies/me/room-items",
      providesTags: ["Tenancy"],
    }),
    // The move-in checklist (2026-10-29): read by the tenant and management, answered by the tenant.
    getMoveInChecklist: builder.query<MoveInChecklist | null, string>({
      query: (tenancyId) => `/api/v1/tenancies/${tenancyId}/move-in-checklist`,
      providesTags: ["Tenancy"],
    }),
    respondMoveInChecklist: builder.mutation<MoveInChecklist, { tenancyId: string; looksRight: boolean; note: string | null }>({
      query: ({ looksRight, note, tenancyId }) => ({
        body: { looksRight, note },
        method: "POST",
        url: `/api/v1/tenancies/${tenancyId}/move-in-checklist/response`,
      }),
      invalidatesTags: ["Tenancy"],
    }),
    // The tenant disputes items, a reason each (2026-11-21).
    disputeMoveInChecklist: builder.mutation<MoveInChecklist, { tenancyId: string; items: { index: number; reason: string; photoUrl: string | null }[] }>({
      query: ({ items, tenancyId }) => ({ body: { items }, method: "POST", url: `/api/v1/tenancies/${tenancyId}/move-in-checklist/dispute` }),
      invalidatesTags: ["Tenancy"],
    }),
    // Management answers every disputed item.
    resolveMoveInChecklist: builder.mutation<MoveInChecklist, {
      tenancyId: string;
      items: { index: number; condition: ItemCondition; photoUrls: string[] | null; note: string | null }[];
    }>({
      query: ({ items, tenancyId }) => ({ body: { items }, method: "POST", url: `/api/v1/tenancies/${tenancyId}/move-in-checklist/resolve` }),
      invalidatesTags: ["Tenancy"],
    }),
    lookupTenant: builder.query<TenantLookup, { phone: string; propertyId?: string }>({
      // propertyId lets the answer account for the property being onboarded
      // into — notably that this person already manages it, which the phone
      // alone cannot reveal.
      query: ({ phone, propertyId }) => ({
        url: "/api/v1/tenancies/tenant-lookup",
        params: { phone, ...(propertyId ? { propertyId } : {}) },
      }),
    }),

    onboardDailyStay: builder.mutation<TenancyOnboardingResult, OnboardDailyStayPayload>({
      query: (body) => ({ body, method: "POST", url: "/api/v1/tenancies" }),
      // A daily stay takes a room slot in the same transaction. Room pickers
      // must not keep offering the old vacancy count after it is created.
      invalidatesTags: ["Tenancy", "Property", "Notification"],
    }),

    getMyActiveTenancy: builder.query<TenantActiveTenancy, void>({
      query: () => "/api/v1/tenancies/me/active",
      providesTags: ["Tenancy"],
    }),

    listMyTenancies: builder.query<TenancySummary[], void>({
      query: () => "/api/v1/tenancies/me",
      providesTags: ["Tenancy"],
    }),

    listActivePropertyTenancies: builder.query<
      Page<TenancySummary>,
      {
        /** The card's "Ends today" / "Ends soon" chips, worked out from the checkout date on the server. */
        ending?: "TODAY" | "SOON";
        page?: number;
        propertyId: string;
        query?: string;
        size?: number;
        status?: TenancyStatus;
      }
    >({
      // "ON_NOTICE" also matches premature notice on the server, as both read "On notice".
      query: ({ ending, page = 0, propertyId, query, size = 10, status }) => ({
        params: {
          page,
          size,
          ...(query?.trim() ? { query: query.trim() } : {}),
          ...(status ? { status } : {}),
          ...(ending ? { ending } : {}),
        },
        url: `/api/v1/tenancies/properties/${propertyId}/active`,
      }),
      providesTags: ["Tenancy"],
    }),

    listPastPropertyTenancies: builder.query<Page<TenancySummary>, { page?: number; propertyId: string; query?: string; size?: number }>({
      query: ({ page = 0, propertyId, query, size = 10 }) => ({
        params: { page, size, ...(query?.trim() ? { query: query.trim() } : {}) },
        url: `/api/v1/tenancies/properties/${propertyId}/past`,
      }),
      providesTags: ["Tenancy"],
    }),
    listPropertyTenancies: builder.query<TenancySummary[], { includePast?: boolean; propertyId: string }>({
      query: ({ includePast = false, propertyId }) => ({
        params: { includePast, propertyId },
        url: "/api/v1/tenancies",
      }),
      providesTags: ["Tenancy"],
    }),

    listMyActivePropertyRooms: builder.query<TenantRoomSummary[], void>({
      query: () => "/api/v1/tenancies/me/property-rooms",
      providesTags: ["Tenancy"],
    }),

    listMyExitRequests: builder.query<TenancyExitRequest[], void>({
      query: () => "/api/v1/tenancies/me/exit-requests",
      providesTags: ["Tenancy"],
    }),

    listMyRoomChangeRequests: builder.query<TenancyRoomChangeRequest[], void>({
      query: () => "/api/v1/tenancies/me/room-change-requests",
      providesTags: ["Tenancy"],
    }),

    createRoomChangeRequest: builder.mutation<TenancyRoomChangeRequest, CreateRoomChangeRequestPayload>({
      query: (body) => ({
        body,
        method: "POST",
        url: "/api/v1/tenancies/me/room-change-requests",
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    /**
     * The dates this tenant may leave on. Fetch before showing the exit form:
     * whole-month notice yields one fixed date, sub-month a range to pick from.
     */
    getExitCheckoutWindow: builder.query<ExitCheckoutWindow, void>({
      query: () => "/api/v1/tenancies/me/exit-requests/checkout-window",
      providesTags: ["Tenancy"],
    }),

    /**
     * The single exit route. Replaced the normal/premature split, which made the
     * tenant pick a flow based on state they could not see.
     */
    createExitRequest: builder.mutation<TenancyExitRequest, CreateExitRequestPayload>({
      query: (body) => ({
        body,
        method: "POST",
        url: "/api/v1/tenancies/me/exit-requests",
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    /**
     * Tenant asks to undo an APPROVED exit. This always needs management's yes;
     * a pending request has no unilateral cancellation path.
     */
    withdrawApprovedExitRequest: builder.mutation<
      TenancyExitRequest,
      { requestId: string; reason: string | null; version: number }
    >({
      query: ({ reason, requestId, version }) => ({
        body: { reason },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/me/exit-requests/${requestId}/withdraw`,
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    // ----- Owner / manager request review -----

    listPropertyExitRequests: builder.query<TenancyExitRequest[], string>({
      query: (propertyId) => `/api/v1/tenancies/properties/${propertyId}/exit-requests`,
      providesTags: ["Tenancy"],
    }),

    listPropertyRoomChangeRequests: builder.query<TenancyRoomChangeRequest[], string>({
      query: (propertyId) => `/api/v1/tenancies/properties/${propertyId}/room-change-requests`,
      providesTags: ["Tenancy"],
    }),

    /**
     * Beds unsigned agreements hold, per room. The room's own reserved count
     * covers bookings and room changes; these sit in its occupied count instead.
     */
    listPropertyHeldBeds: builder.query<{ beds: number; roomId: string }[], string>({
      query: (propertyId) => `/api/v1/tenancies/properties/${propertyId}/held-beds`,
      providesTags: ["Tenancy", "Property"],
    }),

    listPropertyUpcomingVacancies: builder.query<UpcomingVacancy[], string>({
      query: (propertyId) => `/api/v1/tenancies/properties/${propertyId}/upcoming-vacancies`,
      providesTags: ["Tenancy"],
    }),

    approveExitRequest: builder.mutation<TenancyExitRequest, { requestId: string; payload: ApproveExitRequestPayload; version: number }>({
      query: ({ payload, requestId, version }) => ({
        body: payload,
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/exit-requests/${requestId}/approve`,
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    rejectExitRequest: builder.mutation<TenancyExitRequest, { requestId: string; adminNotes: string | null; version: number }>({
      query: ({ adminNotes, requestId, version }) => ({
        body: { adminNotes },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/exit-requests/${requestId}/reject`,
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    /**
     * Owner decides on a pending withdrawal. Approving voids the exit and the
     * tenancy returns to ACTIVE — which is why this invalidates Property and
     * Billing too: a bed stops being an upcoming vacancy and cycles resume.
     */
    decideExitWithdrawal: builder.mutation<
      TenancyExitRequest,
      { requestId: string; approved: boolean; adminNotes: string | null; version: number }
    >({
      query: ({ adminNotes, approved, requestId, version }) => ({
        body: { adminNotes, approved },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/exit-requests/${requestId}/withdrawal-decision`,
      }),
      invalidatesTags: ["Tenancy", "Notification", "Property", "BillingCycle"],
    }),

    approveRoomChangeRequest: builder.mutation<TenancyRoomChangeRequest, { requestId: string; adminNotes: string | null; version: number }>({
      query: ({ adminNotes, requestId, version }) => ({
        body: { adminNotes },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/room-change-requests/${requestId}/approve`,
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    rejectRoomChangeRequest: builder.mutation<TenancyRoomChangeRequest, { requestId: string; adminNotes: string | null; version: number }>({
      query: ({ adminNotes, requestId, version }) => ({
        body: { adminNotes },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/room-change-requests/${requestId}/reject`,
      }),
      invalidatesTags: ["Tenancy", "Notification"],
    }),

    revertRoomChangeApproval: builder.mutation<TenancyRoomChangeRequest, { requestId: string; version: number }>({
      query: ({ requestId, version }) => ({
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/room-change-requests/${requestId}/revert-approval`,
      }),
      invalidatesTags: ["Tenancy", "Notification", "Property"],
    }),
    endTenancy: builder.mutation<void, EndTenancyPayload>({
      query: ({ tenancyId, version, ...body }) => ({
        body,
        // Refused with 409 STALE if the stay changed since this screen loaded it.
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/tenancies/${tenancyId}/end`,
      }),
      // Ending a stay can deduct a deposit, raise a one-off bill and record it
      // paid, all in one call — so every money view is stale afterwards.
      invalidatesTags: ["Tenancy", "Notification", "BillingCycle", "Deposit", "Expense"],
    }),
  }),
  // Fast Refresh re-runs this whole module on every edit, so injectEndpoints
  // sees endpoints it already registered and logs an error for each one — two
  // dozen of them behind a red overlay, none of them real. Allowed in dev for
  // that reason; "throw" in production, where the module runs once and a second
  // registration really would be a duplicate name.
  overrideExisting: __DEV__ ? true : "throw",
});

export const {
  useGetMoveInChecklistQuery,
  useRespondMoveInChecklistMutation,
  useDisputeMoveInChecklistMutation,
  useResolveMoveInChecklistMutation,
  useApproveExitRequestMutation,
  useApproveRoomChangeRequestMutation,
  useEndTenancyMutation,
  useCreateExitRequestMutation,
  useDecideExitWithdrawalMutation,
  useGetExitCheckoutWindowQuery,
  useWithdrawApprovedExitRequestMutation,
  useCreateRoomChangeRequestMutation,
  useGetMyActiveTenancyQuery,
  useListMyRoomItemsQuery,
  useListMyRoommatesQuery,
  useLazyLookupTenantQuery,
  useListMyActivePropertyRoomsQuery,
  useListMyExitRequestsQuery,
  useListMyRoomChangeRequestsQuery,
  useListMyTenanciesQuery,
  useListPropertyExitRequestsQuery,
  useListPropertyRoomChangeRequestsQuery,
  useListPropertyHeldBedsQuery,
  useListPropertyUpcomingVacanciesQuery,
  useListActivePropertyTenanciesQuery,
  useListPastPropertyTenanciesQuery,
  useListPropertyTenanciesQuery,
  useOnboardDailyStayMutation,
  useRejectExitRequestMutation,
  useRejectRoomChangeRequestMutation,
  useRevertRoomChangeApprovalMutation,
} = tenancyApi;
