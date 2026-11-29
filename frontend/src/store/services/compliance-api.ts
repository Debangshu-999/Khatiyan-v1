import { api, ifMatch } from "@/store/api";
import { idempotent } from "@/lib/press-key";
import type { MoveInChecklistInput } from "@/store/services/tenancy-api";
import type { TenancySummary } from "@/store/services/tenancy-api";
import type { VerificationGrant } from "@/store/services/verification-api";

/** The manual ID check on a stay. Gender and the age check are absent on old declarations. */
export type TenantManualCheck = {
  documentType: string | null;
  lastFour: string | null;
  gender: string | null;
  ageChecked: boolean;
  checkedAt: string | null;
  checkedByName: string | null;
  checkedByRole?: "OWNER" | "MANAGER" | null;
};

/** How a stay's tenant was verified. All empty means nobody verified them. */
export type TenantIdentityChecks = {
  ekycChecks: VerificationGrant[];
  manualCheck: TenantManualCheck | null;
  verifiedBeforeKhatiyan: boolean;
  /** The tenant's Verified tenant badge, whatever this stay used (2026-11-28). Null without one. */
  verifiedTenant: import("@/store/services/auth-api").VerifiedTenantBadge | null;
};

export type AgreementStatus = "DRAFT" | "PENDING_ACCEPTANCE" | "ACCEPTED" | "CANCELLED";

/**
 * MAIN and MISC are both platform-authored with fixed wording — an owner decides
 * whether they appear, never what they say. CUSTOM is the owner's own prose, and
 * the reason nothing in the main run is locked: you drop the deposit clause and
 * write your own in its position.
 */
export type ClauseKind = "MAIN" | "MISC" | "CUSTOM";

/** The fourteen, in the order they are numbered. */
export const MAIN_CLAUSE_TYPES = [
  "PERIOD",
  "RENT",
  "RENT_DUE_DATE",
  "SECURITY_DEPOSIT",
  "DEPOSIT_PAYMENT",
  "USAGE_DAMAGES_REPAIRS",
  "NO_TENANCY",
  "POSSESSION",
  "ALTERATION",
  "INSPECTION",
  "CANCELLATION",
  "EARLY_EXIT",
  "OTHER_CHARGES",
  "FURNITURE_APPLIANCES",
] as const;

export type MainClauseType = (typeof MAIN_CLAUSE_TYPES)[number];

/** Short names for the clause picker. The deed itself carries its own headings. */
export const MAIN_CLAUSE_LABELS: Record<MainClauseType, string> = {
  ALTERATION: "Alteration",
  CANCELLATION: "Cancellation",
  DEPOSIT_PAYMENT: "Deposit payment",
  EARLY_EXIT: "Early exit",
  FURNITURE_APPLIANCES: "Furniture and appliances",
  INSPECTION: "Inspection",
  NO_TENANCY: "No tenancy",
  OTHER_CHARGES: "Other charges",
  PERIOD: "Period",
  POSSESSION: "Possession",
  RENT: "Rent",
  // The constant is still RENT_DUE_DATE; the clause is about a payment WINDOW,
  // because our cycles run on the tenancy's own anniversary with a grace period
  // rather than on a fixed calendar date.
  RENT_DUE_DATE: "Rent payment",
  SECURITY_DEPOSIT: "Security deposit",
  USAGE_DAMAGES_REPAIRS: "Usage, damages and repairs",
};

export type MiscClauseType =
  | "PROPERTY_CONDITION_ON_VACATING"
  | "PAINTING_AND_CLEANING_CHARGES"
  | "ELECTRICITY_AND_WATER_CHARGES"
  | "FURNITURE_NO_ALTERATIONS"
  | "FURNITURE_DAMAGE_LIABILITY"
  | "REFUNDABLE_DEPOSIT_CLEANING"
  | "SECURITY_ILLEGAL_ACTIVITY"
  | "PETS_NOT_PERMITTED"
  | "PETS_DAMAGE_LIABILITY"
  | "GST_REGISTRATION_PROHIBITED";

/**
 * How a run of clause text is set.
 *
 * <p>`PLACEHOLDER` is not an empty gap — it carries the NAME of a value that
 * onboarding will supply ("Rent Day", "Execution Date"), and renders underlined,
 * the way a printed form shows what goes on each line.
 */
export type SegmentStyle = "PLAIN" | "VALUE" | "PLACEHOLDER";

export type ClauseSegment = {
  text: string;
  style: SegmentStyle;
};

export type ClauseParagraph = {
  bullet: boolean;
  segments: ClauseSegment[];
};

export type AgreementClause = {
  kind: ClauseKind;
  mainType: MainClauseType | null;
  miscType: MiscClauseType | null;
  heading: string;
  body: ClauseParagraph[];
  /**
   * The clause's number WITHIN ITS SECTION, not its position in the document.
   * The main run numbers 1..n; the miscellaneous section starts again at 1.
   */
  displayOrder: number;
};

export type PartyBlock = {
  /** "BETWEEN" or "AND". */
  heading: string;
  /** "Landlord" or "Tenant". */
  role: string;
  body: ClauseParagraph[];
};

/**
 * Everything above clause 1.
 *
 * <p>The execution date inside `execution` is always a placeholder. A reader
 * renders the agreement's `acceptedAt` in its place once accepted — filling it
 * server-side would move the content hash at the instant of signing.
 */
export type AgreementPreamble = {
  title: string;
  execution: ClauseParagraph[];
  landlord: PartyBlock;
  tenant: PartyBlock;
  recitals: ClauseParagraph[];
};

/** A whole deed, for screens with no agreement row behind them. */
export type AgreementDeed = {
  preamble: AgreementPreamble;
  clauses: AgreementClause[];
};

export type CustomClauseSpec = {
  heading: string;
  body: string;
  /** 1-based, against the SURVIVING main run. Past the end lands at the end. */
  position: number;
};

/**
 * The owner's choices about a deed, as opposed to the deed itself.
 *
 * <p>`excludedMainClauses` names what is OFF rather than what is on, so a clause
 * added in a later release defaults to present rather than silently missing from
 * every property configured before it existed.
 */
export type AgreementTemplate = {
  excludedMainClauses: MainClauseType[];
  miscClauses: MiscClauseType[];
  customClauses: CustomClauseSpec[];
  /** Null means indefinite. */
  defaultValidityMonths: number | null;
  defaultEarlyExitRule: string;
};

export type PropertyAgreementSettings = {
  propertyId: string;
  template: AgreementTemplate;
  /** The deed those choices produce, with onboarding's values as placeholders. */
  preview: AgreementDeed;
  /** Main clauses the owner has dropped, and can put back. */
  availableMainClauses: MainClauseType[];
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

export type TenancyAgreement = {
  id: string;
  tenancyId: string;
  propertyId: string;
  status: AgreementStatus;
  preamble: AgreementPreamble | null;
  clauses: AgreementClause[];
  contentHash: string | null;
  acceptedByUserId: string | null;
  acceptedAt: string | null;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

/** Re-exported from the auth API, which owns the shape. */
import type { Gender } from "@/store/services/auth-api";
export type { Gender } from "@/store/services/auth-api";

/**
 * The tenant's particulars, collected at onboarding.
 *
 * <p>Only fields the account has BLANK are written back — the form renders
 * already-set ones read-only, because an owner filling this in is not editing the
 * tenant's profile. The email lands unverified.
 */
/**
 * The particulars the deed names the tenant by.
 *
 * <p>No email. A deed is fixed at signing but an account is not, so a tenant who
 * changes their address afterwards would leave the document asserting a contact
 * that no longer reaches them. The phone they authenticate with goes on the deed
 * instead, and that cannot drift the same way.
 */
export type TenantDetailsInput = {
  permanentAddress: string;
  permanentAddressPincode: string;
  dateOfBirth?: string | null;
  gender?: Gender | null;
};

export type OnboardWithAgreementPayload = {
  tenantPhone: string;
  tenantName?: string | null;
  propertyId: string;
  roomId: string;
  rentAmountPaise?: number | null;
  depositAmountPaise?: number | null;
  startDate: string;
  /**
   * The owner's own declaration that they checked an ID.
   *
   * <p>One of two routes, and the server refuses a request carrying both or
   * neither. Omitted when the owner ordered checks instead — they are
   * declaring nothing, because the tenant has not done them yet.
   */
  idCheck?: {
    confirmed: boolean;
    documentType: string | null;
    lastFour: string;
    /** As the owner checked it. Required on every manual check, never UNDECLARED. */
    gender: Gender | null;
    /** `YYYY-MM-DD` as the ID shows it. Required on a monthly stay (the 18+ check), null on a daily one. */
    dateOfBirth: string | null;
  } | null;
  /**
   * The declaration wording as displayed; the server refuses a mismatch.
   *
   * <p>Only sent with a declaration. Sending it on the other route would mean
   * recording a statement nobody made.
   */
  idCheckStatementText?: string | null;
  /**
   * Checks the TENANT will run on themselves, instead of the owner declaring.
   *
   * <p>Costs the owner money, so the server refuses the whole onboarding if
   * their Service balance will not carry it. That refusal is the only point at
   * which a paid check can be refused at all.
   */
  /** attempts left out for Aadhaar, which has no limit on tries (2026-11-28). */
  verification?: { serviceCode: string; attempts?: number }[] | null;
  /** Onboard on the tenant's Verified tenant badge: no check, no ID declaration (2026-11-28). */
  useVerifiedTenantBadge?: boolean;
  device: {
    appVersion: string | null;
    brand: string | null;
    installId: string | null;
    model: string | null;
    osBuild: string | null;
    osVersion: string | null;
    platform: string | null;
  };
  tenant: TenantDetailsInput;
  /** Omit to use the property's stored template. */
  template?: AgreementTemplate | null;
  /**
   * This tenancy's agreement term. Omit to use the property default; send
   * `{ months: null }` for indefinite. The nesting is what distinguishes
   * "not specified" from "no fixed term".
   */
  term?: { months: number | null; earlyExitRule?: string | null };
  /** The room's condition at move-in (2026-10-29). Null when the step was skipped. */
  moveInChecklist?: MoveInChecklistInput | null;
  /** This stay's own move-out checklist (2026-10-29). */
  moveOutChecklist?: string[] | null;
};

export type OnboardWithAgreementResult = {
  tenantAccountCreated: boolean;
  tenancy: TenancySummary;
  agreement: TenancyAgreement;
};

/**
 * A person already living here, onto Khatiyan from their next bill
 * (existing-tenant onboarding, 2026-10-28). Ordinary onboarding with what came
 * before kept: when they moved in, the deposit already held (never billed),
 * what they owed at the switch (an opening one-off bill) and how their
 * agreement carries over.
 */
export type OnboardExistingTenantPayload = {
  tenantPhone: string;
  tenantName?: string | null;
  propertyId: string;
  roomId: string;
  rentAmountPaise: number;
  depositHeldPaise: number;
  /** `YYYY-MM-DD`, before the first Khatiyan bill. */
  movedInOn: string;
  /** `YYYY-MM-DD`, today to a month ahead: their next rent day. */
  firstBillOn: string;
  openingDuesPaise?: number | null;
  openingDuesNote?: string | null;
  idCheck?: OnboardWithAgreementPayload["idCheck"];
  idCheckStatementText?: string | null;
  verification?: OnboardWithAgreementPayload["verification"];
  useVerifiedTenantBadge?: boolean;
  /** The owner declares their identity was verified before Khatiyan, instead of either check. */
  verifiedBefore?: boolean | null;
  /** EXISTING_TENANT_VERIFIED_DECLARATION as shown, when `verifiedBefore`. */
  verifiedBeforeStatementText?: string | null;
  device: OnboardWithAgreementPayload["device"];
  /** Required for a deed signed in the app. On paper it may be left for the tenant to fill in. */
  tenant?: TenantDetailsInput | null;
  /** PAPER keeps their paper agreement, its photos on file. IN_APP issues a deed they sign. */
  agreement: "PAPER" | "IN_APP";
  /** 1 to 10 on PAPER, none on IN_APP. */
  paperAgreementPhotoUrls?: string[] | null;
  template?: AgreementTemplate | null;
  /** From the first Khatiyan bill. On paper, what is left of the paper agreement. */
  term?: { months: number | null; earlyExitRule?: string | null };
  /** The room's condition at the switch (2026-10-29). Null when the step was skipped. */
  moveInChecklist?: MoveInChecklistInput | null;
  /** This stay's own move-out checklist (2026-10-29). */
  moveOutChecklist?: string[] | null;
};

/** On PAPER no deed is written, so `agreement` is null and the stay has started. */
export type OnboardExistingTenantResult = {
  tenantAccountCreated: boolean;
  tenancy: TenancySummary;
  agreement: TenancyAgreement | null;
};

/**
 * Whether a tenant can be onboarded here yet, and whose problem it is if not.
 *
 * <p>The gate is on the property OWNER, because the owner is the party the deed
 * names. `actorIsOwner` decides the wording: a manager cannot edit somebody
 * else's profile, so telling them to complete their own would send them to a
 * screen where everything is already filled in.
 */
export type OnboardingReadiness = {
  landlordReady: boolean;
  actorIsOwner: boolean;
  ownerName: string | null;
};

/** What the onboarding review screen asks for when previewing the deed. */
export type AgreementPreviewQuery = {
  propertyId: string;
  roomId?: string | null;
  rentAmountPaise?: number | null;
  depositAmountPaise?: number | null;
  startDate?: string | null;
  validityMonths?: number | null;
  earlyExitRule?: string | null;
  template?: AgreementTemplate | null;
  /**
   * Who the deed will name as Tenant, as far as the form knows so far.
   *
   * <p>Omitted by the settings screen, which has no tenant. Sent by onboarding
   * so the preview shows the document about to be issued rather than a blank
   * form — every field resolves as it is answered and the rest stay
   * placeholders, so it is watchable while the form is still being filled in.
   */
  tenant?: {
    fullName?: string | null;
    phone?: string | null;
    permanentAddress?: string | null;
    permanentAddressPincode?: string | null;
    dateOfBirth?: string | null;
    gender?: Gender | null;
  } | null;
  /**
   * Render as the PROPERTY's template rather than one tenancy's deed.
   *
   * <p>Onboarding values become named placeholders, and the term comes from the
   * template's own defaults rather than from this query. The settings screen sets
   * it because it previews an unsaved draft and has no tenant, room or rent to
   * state — without it the preview fell through to the tenancy path and rendered
   * every agreement as indefinite.
   */
  templateOnly?: boolean;
};

/** One clause from the opt-in library, as the picker shows it. */
export type MiscClauseOption = {
  type: MiscClauseType;
  heading: string;
  body: string;
};

/** A versioned click-wrap wording, held by the server. */
export type LegalStatement = {
  key: string;
  version: number;
  text: string;
};

/** What the server says is about to be signed, and where the code went. */
export type AgreementSigningChallenge = {
  contentHash: string;
  sentTo: string;
  statementText: string;
  statementKey: string;
  statementVersion: number;
};

/**
 * Step two of signing.
 *
 * <p>`contentHash` and `statementText` are sent to be CHECKED, not stored: the
 * server compares both against its own copies and refuses either mismatch.
 */
export type AcceptAgreementBody = {
  otp: string;
  contentHash: string;
  statementText: string;
  device: {
    appVersion: string | null;
    brand: string | null;
    installId: string | null;
    model: string | null;
    osBuild: string | null;
    osVersion: string | null;
    platform: string | null;
  };
};

export const complianceApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getPropertyAgreementSettings: builder.query<PropertyAgreementSettings, string>({
      query: (propertyId) => ({ url: `/api/v1/compliance/properties/${propertyId}/agreement-settings` }),
      providesTags: ["Compliance"],
    }),

    updatePropertyAgreementSettings: builder.mutation<
      PropertyAgreementSettings,
      { propertyId: string; template: AgreementTemplate; version: number }
    >({
      query: ({ propertyId, template, version }) => ({
        body: { template },
        headers: ifMatch(version),
        method: "PUT",
        url: `/api/v1/compliance/properties/${propertyId}/agreement-settings`,
      }),
      invalidatesTags: ["Compliance"],
    }),

    /**
     * A POST that reads nothing, because the query no longer fits in a URL.
     *
     * <p>The preview depends on the room, the term and the clause selection for
     * this stay — a whole template. Encoding an exclusion set and a list of
     * custom clauses into query parameters would be a URL nobody could debug.
     */
    previewTenancyAgreement: builder.query<AgreementDeed, AgreementPreviewQuery>({
      query: (body) => ({
        body,
        method: "POST",
        url: `/api/v1/compliance/properties/${body.propertyId}/agreement-preview`,
      }),
      providesTags: ["Compliance"],
    }),

    /**
     * Whether onboarding can start at this property.
     *
     * <p>Read on arrival so the screen can block with an explanation, instead of
     * letting someone fill in a tenant's details and collect a refusal at submit.
     */
    getOnboardingReadiness: builder.query<OnboardingReadiness, string>({
      query: (propertyId) => ({
        url: `/api/v1/compliance/properties/${propertyId}/onboarding-readiness`,
      }),
      providesTags: ["Compliance", "Profile"],
    }),

    onboardTenantWithAgreement: builder.mutation<OnboardWithAgreementResult, OnboardWithAgreementPayload>({
      query: (body) => ({ body, method: "POST", url: "/api/v1/compliance/tenancies/onboard-with-agreement" }),
      // The pending tenancy holds the room immediately, before the agreement is
      // accepted. Refresh the room list as well so another onboarding flow sees
      // the reduced vacancy count instead of reusing its pre-creation cache.
      invalidatesTags: ["Compliance", "Tenancy", "Property", "Notification"],
    }),

    onboardExistingTenant: builder.mutation<OnboardExistingTenantResult, OnboardExistingTenantPayload>({
      query: (body) => ({ body, method: "POST", url: "/api/v1/compliance/tenancies/onboard-existing" }),
      // The stay holds a bed at once and, on paper, starts billing: rooms, bills and deposits all move.
      invalidatesTags: ["Compliance", "Tenancy", "Property", "Notification", "BillingCycle", "Deposit"],
    }),

    getTenancyAgreement: builder.query<TenancyAgreement, string>({
      query: (tenancyId) => ({ url: `/api/v1/compliance/tenancies/${tenancyId}/agreement` }),
      providesTags: ["Compliance"],
    }),

    /**
     * Amends a pending deed by replacing its template.
     *
     * <p>Replaces the old custom-clauses-only edit: dropping a main clause and
     * writing your own wording in its place is ONE action, and a request that
     * could only append prose could not express it.
     */
    updateTenancyAgreementTemplate: builder.mutation<
      TenancyAgreement,
      { tenancyId: string; template: AgreementTemplate; version: number }
    >({
      query: ({ template, tenancyId, version }) => ({
        body: { template },
        headers: ifMatch(version),
        method: "PUT",
        url: `/api/v1/compliance/tenancies/${tenancyId}/agreement/template`,
      }),
      invalidatesTags: ["Compliance"],
    }),

    getMyAgreement: builder.query<TenancyAgreement, void>({
      query: () => ({ url: "/api/v1/compliance/me/agreement" }),
      providesTags: ["Compliance"],
    }),

    /**
     * The opt-in clause library, with its full wording.
     *
     * <p>Served rather than bundled. The picker shows each clause's whole text —
     * that is the entire basis on which an owner ticks it — and a second copy in
     * TypeScript would drift from the one written into agreements, leaving no way
     * to tell which of the two a given owner had read.
     */
    listMiscClauses: builder.query<MiscClauseOption[], void>({
      query: () => "/api/v1/compliance/misc-clauses",
    }),

    /**
     * The wording for one click-wrap.
     *
     * <p>Fetched rather than kept in the bundle. The server refuses an
     * acceptance whose text does not match its own copy, so a build shipping
     * its own version of these words would simply stop working — which is the
     * point: what somebody agreed to cannot be decided by their app.
     */
    getLegalStatement: builder.query<LegalStatement, string>({
      query: (key) => `/api/v1/compliance/legal-statements/${key}`,
    }),

    /**
     * Step one of signing: sends the code and says what is about to be signed.
     *
     * <p>Returns the agreement's content hash, which step two sends back. The
     * server refuses a mismatch, so a signature cannot attach to a deed that
     * changed while it was being read.
     */
    startAgreementSigning: builder.mutation<AgreementSigningChallenge, { version: number }>({
      query: ({ version }) => ({ headers: { ...ifMatch(version), ...idempotent("agreement-signing") }, method: "POST", url: "/api/v1/compliance/me/agreement/signing-code" }),
    }),

    acceptMyAgreement: builder.mutation<TenancyAgreement, AcceptAgreementBody & { version: number }>({
      query: ({ version, ...body }) => ({ body, headers: ifMatch(version), method: "POST", url: "/api/v1/compliance/me/agreement/accept" }),
      invalidatesTags: ["Compliance", "Tenancy", "BillingCycle", "Deposit", "Profile"],
    }),

    declineMyAgreement: builder.mutation<void, { version: number }>({
      query: ({ version }) => ({ headers: ifMatch(version), method: "POST", url: "/api/v1/compliance/me/agreement/decline" }),
      invalidatesTags: ["Compliance", "Tenancy", "Profile"],
    }),

    /**
     * Owner/manager withdraws a tenancy the tenant never accepted.
     *
     * <p>Invalidates Property as well as Tenancy: the pending stay was holding
     * a bed, and cancelling frees it. The owner dashboard is tagged "Tenancy",
     * so the action centre's unsigned-agreement count refreshes with the list.
     */
    cancelPendingTenancy: builder.mutation<void, { reason?: string; tenancyId: string; version: number }>({
      query: ({ reason, tenancyId, version }) => ({
        body: { reason },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/compliance/tenancies/${tenancyId}/agreement/cancel`,
      }),
      invalidatesTags: ["Compliance", "Tenancy", "Property"],
    }),

    /**
     * When each of a property's unsigned agreements expires: the nightly run
     * that removes it, not merely the end of the acceptance window.
     */
    getPendingAgreementDeadlines: builder.query<{ tenancyId: string; expiresAt: string }[], string>({
      query: (propertyId) => ({ url: `/api/v1/compliance/properties/${propertyId}/pending-agreements` }),
      providesTags: ["Compliance", "Tenancy"],
    }),

    /** The checks a pending stay's tenant was asked to complete, for "Provide attempts". */
    getPendingStayChecks: builder.query<VerificationGrant[], string>({
      query: (tenancyId) => ({ url: `/api/v1/compliance/tenancies/${tenancyId}/verification` }),
      providesTags: ["Verification"],
    }),

    /** How this stay's tenant was verified, for the tenant profile. */
    getTenantIdentityChecks: builder.query<TenantIdentityChecks, string>({
      query: (tenancyId) => ({ url: `/api/v1/compliance/tenancies/${tenancyId}/identity-checks` }),
      providesTags: ["Verification"],
    }),

    /**
     * Gives a pending stay's tenant more verification attempts, or orders a
     * check that was not ordered at onboarding. The tenant is notified.
     */
    provideVerificationAttempts: builder.mutation<
      VerificationGrant[],
      { tenancyId: string; verification: { serviceCode: string; attempts: number }[] }
    >({
      query: ({ tenancyId, verification }) => ({
        body: { verification },
        method: "POST",
        url: `/api/v1/compliance/tenancies/${tenancyId}/verification-attempts`,
      }),
      invalidatesTags: ["Verification", "Compliance"],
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
  useAcceptMyAgreementMutation,
  useStartAgreementSigningMutation,
  useGetLegalStatementQuery,
  useCancelPendingTenancyMutation,
  useDeclineMyAgreementMutation,
  useGetMyAgreementQuery,
  useGetOnboardingReadinessQuery,
  useGetPendingAgreementDeadlinesQuery,
  useGetPropertyAgreementSettingsQuery,
  useGetTenancyAgreementQuery,
  useListMiscClausesQuery,
  useOnboardTenantWithAgreementMutation,
  useOnboardExistingTenantMutation,
  usePreviewTenancyAgreementQuery,
  useGetPendingStayChecksQuery,
  useGetTenantIdentityChecksQuery,
  useLazyGetTenantIdentityChecksQuery,
  useUpdatePropertyAgreementSettingsMutation,
  useUpdateTenancyAgreementTemplateMutation,
  useProvideVerificationAttemptsMutation,
} = complianceApi;
