import { api, ifMatch } from "@/store/api";

/** A day of the week, as the server names it. */
export type VisitDay = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";

/** Numbered by start time on its day: Slot 1 is the earliest. Times are "HH:mm" or "HH:mm:ss". */
export type PropertyVisitSlot = { endTime: string; number: number; startTime: string };

/**
 * A property's visit slots (2026-09-30), all seven days Monday first. A day
 * with no slots takes no visits. Each configured day carries its own visitor
 * limit; version is null until the first save.
 */
export type PropertyVisitSlots = {
  configured: boolean;
  days: { day: VisitDay; slots: PropertyVisitSlot[]; visitorsPerSlot: number | null }[];
  propertyId: string;
  version: number | null;
};

/** These days take exactly these slots, replacing theirs. */
export type SaveVisitSlotsBody = {
  days: VisitDay[];
  slots: { endTime: string; startTime: string }[];
  visitorsPerSlot: number;
};

export type PropertyType = "PG" | "HOSTEL" | "APARTMENT" | "SOCIETY";
/** Occupancy is 1–4, then a dormitory for anything larger. */
export type RoomType = "SINGLE" | "DOUBLE" | "TRIPLE" | "FOUR_SHARING" | "DORMITORY";
export type RoomStatus = "VACANT" | "PARTIALLY_OCCUPIED" | "OCCUPIED" | "MAINTENANCE";
export type RoomConditioning = "AC" | "NON_AC";
export type BillingCollectionTiming = "CYCLE_START" | "CYCLE_END";
export type PgFor = "MALE" | "FEMALE" | "ANYONE";
export type PreferredTenantType = "STUDENT" | "PROFESSIONAL" | "ANYONE";
export type MealType = "BREAKFAST" | "LUNCH" | "DINNER" | "EVENING_SNACKS";
export type BathroomType = "ATTACHED" | "COMMON";
/**
 * What comes with a room.
 *
 * <p>Deliberately has no AC constant. Conditioning is the mold's variant, and a
 * second copy of it in this list could contradict it.
 */
/**
 * ATTACHED_TOILET and COMMON_TOILET are set by the property's bathroom type,
 * never ticked (2026-10-29). Like AC, shown answered and not answerable.
 */
export type RoomAmenity = "CUPBOARD" | "ATTACHED_TOILET" | "TV" | "GEYSER" | "BEDDING" | "COMMON_TOILET";

export type PropertyFacility =
  | "WIFI"
  | "WASHING_MACHINE"
  | "MESS"
  | "ROOM_CLEANING"
  | "GYM"
  | "PARKING"
  | "POWER_BACKUP"
  | "CCTV"
  | "SECURITY"
  | "DRINKING_WATER"
  | "HOT_WATER"
  | "COMMON_KITCHEN"
  | "REFRIGERATOR"
  | "STUDY_AREA"
  | "LIFT"
  | "AIR_CONDITIONING"
  | "HOUSEKEEPING"
  | "LAUNDRY_SERVICE";

export const PROPERTY_FACILITIES: PropertyFacility[] = [
  "WIFI",
  "WASHING_MACHINE",
  "MESS",
  "ROOM_CLEANING",
  "GYM",
  "PARKING",
  "POWER_BACKUP",
  "CCTV",
  "SECURITY",
  "DRINKING_WATER",
  "HOT_WATER",
  "COMMON_KITCHEN",
  "REFRIGERATOR",
  "STUDY_AREA",
  "LIFT",
  "AIR_CONDITIONING",
  "HOUSEKEEPING",
  "LAUNDRY_SERVICE",
];

export const ROOM_TYPES: RoomType[] = ["SINGLE", "DOUBLE", "TRIPLE", "FOUR_SHARING", "DORMITORY"];
export const ROOM_CONDITIONINGS: RoomConditioning[] = ["AC", "NON_AC"];
export const PROPERTY_TYPES: PropertyType[] = ["PG", "HOSTEL", "APARTMENT", "SOCIETY"];
export const PG_FOR_OPTIONS: PgFor[] = ["ANYONE", "MALE", "FEMALE"];
export const PREFERRED_TENANT_OPTIONS: PreferredTenantType[] = ["ANYONE", "STUDENT", "PROFESSIONAL"];
export const MEAL_TYPES: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "EVENING_SNACKS"];
export const BATHROOM_TYPES: BathroomType[] = ["ATTACHED", "COMMON"];
/** Mirrors Property.MAX_ACTIVE_PER_OWNER. Counted over ACTIVE properties only. */
export const MAX_OWNER_PROPERTIES = 4;

export const ROOM_AMENITIES: RoomAmenity[] = ["CUPBOARD", "ATTACHED_TOILET", "TV", "GEYSER", "BEDDING"];

/**
 * How much notice a tenant must give before leaving.
 *
 * An enum rather than a day count: one month from 15 Jan is 15 Feb, but *30
 * days* from 15 Jan is 14 Feb, and a billing cycle is a calendar month anchored
 * on the tenant's move-in day. The day-count answer lands a day off the cycle
 * boundary, which is why the server stopped storing one.
 */
export type NoticePeriod =
  | "FIVE_DAYS"
  | "FIFTEEN_DAYS"
  | "ONE_MONTH"
  | "TWO_MONTHS"
  | "THREE_MONTHS";

/**
 * What an owner may choose, which is narrower than what the server stores.
 *
 * FIVE_DAYS is retired. It stays in the type and in NOTICE_PERIOD_LABELS
 * because properties already on it must keep rendering everywhere they are
 * read, but it is no longer offered when registering or editing a property.
 * Five days never worked against monthly billing: notice is served inside the
 * payment window at the start of a cycle, so anything shorter than a cycle
 * lands mid-month and leaves the exit machinery with a part-month to settle.
 */
export const NOTICE_PERIOD_OPTIONS: NoticePeriod[] = [
  "FIFTEEN_DAYS",
  "ONE_MONTH",
  "TWO_MONTHS",
  "THREE_MONTHS",
];

export const NOTICE_PERIOD_LABELS: Record<NoticePeriod, string> = {
  FIVE_DAYS: "5 days",
  FIFTEEN_DAYS: "15 days",
  ONE_MONTH: "1 month",
  TWO_MONTHS: "2 months",
  THREE_MONTHS: "3 months",
};

/** Shown under the picker so an owner knows the bounds without trial and error. */
export const NOTICE_PERIOD_RANGE_HINT = "Min 15 days, max 3 months.";

/**
 * Rent grace ceiling, mirroring Property.MAX_RENT_GRACE_DAYS on the server.
 *
 * Was 30, which let the payment window span an entire cycle — the same window an
 * exit request may be raised in.
 */
export const MIN_RENT_GRACE_DAYS = 0;
export const MAX_RENT_GRACE_DAYS = 10;
export const RENT_GRACE_RANGE_HINT = `Min ${MIN_RENT_GRACE_DAYS}, max ${MAX_RENT_GRACE_DAYS} days.`;

export type OwnerProperty = {
  id: string;
  referenceCode: string;
  ownerId: string;
  name: string;
  address: string;
  area: string;
  city: string;
  state: string | null;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  type: PropertyType;
  pgFor: PgFor;
  preferredFor: PreferredTenantType;
  foodIncluded: boolean;
  includedMeals: MealType[];
  electricityIncluded: boolean;
  /** Null until the owner says. Shown on the listing as "Not specified". */
  visitorsAllowed: boolean | null;
  bathroomType: BathroomType;
  availableSharingTypes: RoomType[];
  facilities: PropertyFacility[];
  customFacilities: string[];
  dailyGuestAcRatePaise: number | null;
  dailyGuestNonAcRatePaise: number | null;
  rentLateFeePerDayPaise: number | null;
  billingCollectionTiming: BillingCollectionTiming;
  rentGraceDays: number;
  standardDepositPaise: number;
  noticePeriod: NoticePeriod;
  /**
   * Derived, and ZERO for the whole-month options — they are counted in billing
   * cycles, not days. Render `noticePeriod` via NOTICE_PERIOD_LABELS instead;
   * this exists only for the sub-month options that genuinely mean days.
   */
  noticePeriodDays: number;
  discoveryProfileCreated: boolean;
  active: boolean;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

export type OwnerRoom = {
  id: string;
  propertyId: string;
  /** The type it was cut from. Null for rooms that predate types. */
  moldId: string | null;
  amenities: RoomAmenity[];
  customAmenities: string[];
  roomNumber: string;
  floor: string | null;
  capacity: number;
  occupiedCount: number;
  /** Beds held for approved room changes that have not transferred yet. */
  reservedCount: number;
  availableVacancies: number;
  roomType: RoomType;
  conditioning: RoomConditioning;
  baseRentPaise: number;
  status: RoomStatus;
  active: boolean;
  maintenanceReason: string | null;
  maintenanceUntil: string | null;
  maintenanceMarkedByUserId: string | null;
  maintenanceMarkedByName: string | null;
  maintenanceMarkedAt: string | null;
  updatedAt: string | null;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

export type PropertyManager = {
  id: string;
  propertyId: string;
  managerUserId: string;
  managerPhone: string;
  managerFullName: string;
  managerProfilePhotoUrl: string | null;
  assignedByUserId: string;
  active: boolean;
  phoneVerified: boolean;
  profileCompleted: boolean;
  accountActive: boolean;
  createdAt: string;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

export type UpdatePropertyPayload = {
  name: string;
  address: string;
  area: string;
  city: string;
  state?: string | null;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  type: PropertyType;
  pgFor?: PgFor | null;
  preferredFor?: PreferredTenantType | null;
  foodIncluded?: boolean | null;
  includedMeals?: MealType[];
  electricityIncluded?: boolean | null;
  /** Null keeps whatever the property already says. */
  visitorsAllowed?: boolean | null;
  bathroomType?: BathroomType | null;
  availableSharingTypes?: RoomType[];
  facilities: PropertyFacility[];
  customFacilities: string[];
  dailyGuestAcRatePaise?: number | null;
  dailyGuestNonAcRatePaise?: number | null;
  rentLateFeePerDayPaise?: number | null;
  rentGraceDays: number;
  standardDepositPaise: number;
  /** Null leaves it to the server's default of one month. */
  noticePeriod: NoticePeriod | null;
};

export type CreatePropertyPayload = UpdatePropertyPayload & {
  discoveryDescription?: string | null;
  discoveryHeadline?: string | null;
  discoveryProfileImageUrl?: string | null;
  /**
   * The listing gallery, cover first. Uploaded before this call, so a failed
   * upload aborts registration rather than leaving a property with no pictures.
   */
  discoveryImages?: { url: string; publicId: string | null }[];
};

export type CreateRoomPayload = {
  roomNumber: string;
  floor: string;
  capacity: number;
  roomType: RoomType;
  conditioning: RoomConditioning;
  baseRentPaise: number;
};

export type CreateRoomRangePayload = {
  prefix: string;
  startNumber: number;
  endNumber: number;
  floor: string;
  capacity: number;
  roomType: RoomType;
  conditioning: RoomConditioning;
  baseRentPaise: number;
};

export type CreateRoomBulkPayload = {
  rooms?: CreateRoomPayload[];
  ranges?: CreateRoomRangePayload[];
};

export type AddManagerPayload = {
  phone: string;
  fullName: string;
  dateOfBirth?: string | null;
  salaryStructure: "DAILY" | "MONTHLY";
  salaryRatePaise: number;
  benefitsSummary?: string;
  employmentStartDate: string;
  employmentEndDate?: string | null;
  employmentNotes?: string;
};

export type ManagerLookup = {
  exists: boolean;
  fullName: string | null;
  alreadyAssigned: boolean;
  eligible: boolean;
  message: string;
};

// Property exit policies: the damage-charge schedule and the move-out checklist.
// Property-owned so every monthly tenancy (agreement or not) reads the same
// rates and checklist at deposit settlement.
/**
 * An item and its price at each damage level (P1.9.a, 2026-10-29). `chargePaise`
 * is D3's price: the one flat amount the deed and end tenancy still read.
 */
export type PropertyDamageCharge = {
  name: string;
  /** The highest priced level: the one amount the deed and end tenancy still read. */
  chargePaise: number;
  /** Null when the item is on the list but not priced yet (2026-10-29). */
  d1Paise: number | null;
  /** Null when the item has only D1. */
  d2Paise: number | null;
  /** Null when the item stops below D3. */
  d3Paise: number | null;
  /** The move-in checklist's sections (2026-10-29). */
  category: DamageCategory;
};

/** AMENITY is no longer used: amenities are Room or Bathroom items. COMMON_TOILET is listed, never priced (2026-10-29). */
export type DamageCategory = "ROOM" | "AMENITY" | "BATHROOM" | "COMMON_TOILET";

/** NA is no damage and costs nothing. D3 is the worst. */
export type DamageLevel = "NA" | "D1" | "D2" | "D3";

export const DAMAGE_LEVELS: DamageLevel[] = ["NA", "D1", "D2", "D3"];

export type PropertyExitPolicy = {
  damageCharges: PropertyDamageCharge[];
  /** NA, D1, D2, D3 in order, each with what it means at this property. */
  damageLevels: { level: DamageLevel; description: string }[];
  exitChecklist: string[];
  /** What the deposit may be used for at move-out. */
  permittedDeductions: DeductionCategory[];
  /**
   * What leaving before serving notice costs, in the owner's words. Null when
   * none is written. Only reaches an agreement on an INDEFINITE term — a fixed
   * term prices early departure through its own rule instead.
   *
   * <p>READ here, but written from the agreement screen, beside the term it
   * qualifies. It is not part of `UpdateExitPoliciesPayload` for that reason:
   * that request replaces everything it carries, so sending it from a screen
   * that does not show it would clear whatever the owner wrote.
   */
  prematureExitPolicy: string | null;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
  /** Whether damage is graded by level here (user, 2026-11-07). Off: no level, a manual amount. */
  damageLevelsEnabled: boolean;
};

export type DeductionCategory = "DAMAGE" | "UNPAID_DUES" | "CLEANING" | "UTILITIES";

/** What the exit-policies screen may write. Deliberately without the term rules. */
export type UpdateExitPoliciesPayload = {
  damageCharges: PropertyDamageCharge[];
  exitChecklist: string[];
  permittedDeductions: DeductionCategory[];
  /** What D1, D2 and D3 mean. Omitted keeps the current wording. */
  damageLevels?: { d1: string; d2: string; d3: string };
  /** Grade damage by level. Omitted keeps the current setting (2026-11-07). */
  damageLevelsEnabled?: boolean;
};


// ---- Manager permissions ----

// Mirrors the backend ManagerResource enum. Only the resources whose module has
// had its checks converted are actually enforced — see MANAGEABLE_RESOURCES in
// app/owner-manager-permissions.tsx, which is the list the owner can edit.
export type ManagerResource =
  | "TENANCIES"
  | "TENANCY_CREATE"
  | "TENANCY_RULES"
  | "EXIT_REQUESTS"
  | "ROOM_CHANGES"
  | "BILLING_CYCLES"
  | "DEPOSITS"
  | "EXPENSES"
  | "PNL"
  | "ROOMS"
  | "PROPERTY_SETTINGS"
  | "PROPERTY_BOARD"
  | "NEARBY_PLACES"
  | "NOTICES"
  | "CONCERNS"
  | "FOOD"
  /** The Dashboard insights, one per division, View only (2026-11-27). */
  | "DASHBOARD_BILLING"
  | "DASHBOARD_FINANCE"
  | "DASHBOARD_TENANCY"
  | "DASHBOARD_CONCERNS"
  | "DASHBOARD_LEADS"
  /**
   * The property's shared conversations — the chat screen's Tenants section.
   *
   * <p>Deliberately absent from `ACCESS_MODULES`, so it never appears on the
   * manager-permissions screen. It is granted from the chat screen's own access
   * list instead, which is the only place an owner meets this decision. The
   * resource exists here because that list reads and writes the same grant.
   */
  | "CHATS"
  /**
   * Post-visit bookings. Like `CHATS`, absent from `ACCESS_MODULES`: it is
   * granted from the bookings screen's own access list, and the permission
   * screen must keep it when it saves the grants it does list.
   */
  | "BOOKINGS"
  | "VACANCY_FINDER";

export type ManagerAccessLevel = "NONE" | "VIEW" | "MANAGE";

export type ManagerPermissions = {
  propertyId: string;
  managerUserId: string;
  // True for the property owner, whose access is total and not grantable.
  owner: boolean;
  // Always complete — every resource is present, NONE included.
  levels: Record<ManagerResource, ManagerAccessLevel>;
  /**
   * The row's version (2026-09-29). Sent back as If-Match when a screen acts
   * on it, so a record someone else changed since is refused, not overwritten.
   */
  version: number;
};

/**
 * A room type the property offers — one sharing size in one AC variant.
 *
 * <p>A template, not a parent: rooms copy from it and then diverge, so editing
 * the rent here never reprices rooms already cut from it.
 */
export type RoomMold = {
  id: string;
  propertyId: string;
  sharingType: RoomType;
  conditioning: RoomConditioning;
  bedCount: number;
  baseRentPaise: number;
  amenities: RoomAmenity[];
  customAmenities: string[];
  /** First one first: the order is which photo a listing shows. */
  images: RoomTypeImage[];
  active: boolean;
  /** How many rooms were cut from it — what makes retiring one a decision. */
  roomCount: number;
};

export type RoomTypeImage = { url: string; publicId: string | null };

/**
 * One room to create, cut from a type.
 *
 * <p>Null rent and null amenities mean "the type's". Rent is a default on a
 * mold and rooms are expected to diverge from it, so setting it here is no
 * different from editing the room a minute later.
 */
export type RoomSpec = {
  moldId: string;
  roomNumber: string;
  floor: string | null;
  baseRentPaise: number | null;
  amenities: RoomAmenity[] | null;
  customAmenities: string[] | null;
};

/**
 * Cutting rooms from types — one or sixty, of one kind or several.
 *
 * <p>A list of specs rather than one type and a list of numbers: a floor is
 * rarely uniform, and two singles, a double and a dormitory is an ordinary
 * landing. Sending that as four requests would give up the one guarantee this
 * endpoint makes, which is that the whole batch lands or none of it does.
 */
export type CreateRoomsFromMoldPayload = {
  rooms: RoomSpec[];
};

export type SaveRoomMoldPayload = {
  sharingType: RoomType;
  conditioning: RoomConditioning;
  /** Null for SINGLE–FOUR_SHARING, which carry their own count. */
  bedCount: number | null;
  baseRentPaise: number;
  amenities: RoomAmenity[];
  customAmenities: string[];
  images: RoomTypeImage[];
};

export const propertyApi = api.injectEndpoints({
  endpoints: (builder) => ({
    listMyProperties: builder.query<OwnerProperty[], void>({
      query: () => "/api/v1/properties",
      providesTags: ["Property"],
    }),

    getProperty: builder.query<OwnerProperty, string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}`,
      providesTags: ["Property"],
    }),

    createProperty: builder.mutation<OwnerProperty, CreatePropertyPayload>({
      query: (payload) => ({ body: payload, method: "POST", url: "/api/v1/properties" }),
      invalidatesTags: ["Property", "Notification"],
    }),

    updateProperty: builder.mutation<OwnerProperty, { propertyId: string; payload: UpdatePropertyPayload; version: number }>({
      query: ({ payload, propertyId, version }) => ({ body: payload, headers: ifMatch(version), method: "PATCH", url: `/api/v1/properties/${propertyId}` }),
      invalidatesTags: ["Property"],
    }),

    listPropertyRooms: builder.query<OwnerRoom[], string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}/rooms`,
      providesTags: ["Property"],
    }),

    // Owner rooms screen needs deactivated rooms too (for the deactivated
    // filter) plus the resolved maintenance marker name, so it asks for the
    // inactive-inclusive listing rather than the active-only one above.
    listAllPropertyRooms: builder.query<OwnerRoom[], string>({
      query: (propertyId) => ({
        params: { includeInactive: true },
        url: `/api/v1/properties/${propertyId}/rooms`,
      }),
      providesTags: ["Property"],
    }),

    createRoom: builder.mutation<OwnerRoom, { propertyId: string; payload: CreateRoomPayload }>({
      query: ({ payload, propertyId }) => ({ body: payload, method: "POST", url: `/api/v1/properties/${propertyId}/rooms` }),
      invalidatesTags: ["Property", "Tenancy"],
    }),

    createRoomsBulk: builder.mutation<OwnerRoom[], { propertyId: string; payload: CreateRoomBulkPayload }>({
      query: ({ payload, propertyId }) => ({ body: payload, method: "POST", url: `/api/v1/properties/${propertyId}/rooms/bulk` }),
      invalidatesTags: ["Property", "Tenancy"],
    }),

    updateRoom: builder.mutation<OwnerRoom, { propertyId: string; roomId: string; payload: CreateRoomPayload; version: number }>({
      query: ({ payload, propertyId, roomId, version }) => ({
        body: payload,
        headers: ifMatch(version),
        method: "PATCH",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}`,
      }),
      invalidatesTags: ["Property", "Tenancy"],
    }),

    markRoomStatus: builder.mutation<
      OwnerRoom,
      { propertyId: string; roomId: string; status: RoomStatus; reason?: string; until?: string | null; version: number }
    >({
      query: ({ propertyId, reason, roomId, status, until, version }) => ({
        body: { reason: reason ?? null, status, until: until ?? null },
        headers: ifMatch(version),
        method: "PATCH",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}/status`,
      }),
      invalidatesTags: ["Property", "Tenancy", "Notification"],
    }),

    updateRoomMaintenance: builder.mutation<
      OwnerRoom,
      { propertyId: string; roomId: string; reason: string; until?: string | null; version: number }
    >({
      query: ({ propertyId, reason, roomId, until, version }) => ({
        body: { reason, until: until ?? null },
        headers: ifMatch(version),
        method: "PATCH",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}/maintenance`,
      }),
      invalidatesTags: ["Property"],
    }),

    reactivateRoom: builder.mutation<OwnerRoom, { propertyId: string; roomId: string; version: number }>({
      query: ({ propertyId, roomId, version }) => ({
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}/reactivate`,
      }),
      invalidatesTags: ["Property", "Tenancy", "Notification"],
    }),

    deactivateRoom: builder.mutation<void, { propertyId: string; roomId: string; version: number }>({
      query: ({ propertyId, roomId, version }) => ({ headers: ifMatch(version), method: "DELETE", url: `/api/v1/properties/${propertyId}/rooms/${roomId}` }),
      invalidatesTags: ["Property", "Tenancy", "Notification"],
    }),

    /** What the CALLER may do here. Drives which sections the app renders. */
    listRoomMolds: builder.query<RoomMold[], { propertyId: string; includeRetired?: boolean }>({
      query: ({ includeRetired, propertyId }) => ({
        params: includeRetired ? { includeRetired: true } : undefined,
        url: `/api/v1/properties/${propertyId}/room-molds`,
      }),
      providesTags: ["Property"],
    }),

    createRoomMold: builder.mutation<RoomMold, { propertyId: string; payload: SaveRoomMoldPayload }>({
      query: ({ payload, propertyId }) => ({
        body: payload,
        method: "POST",
        url: `/api/v1/properties/${propertyId}/room-molds`,
      }),
      invalidatesTags: ["Property"],
    }),

    updateRoomMold: builder.mutation<RoomMold, { propertyId: string; moldId: string; payload: SaveRoomMoldPayload }>({
      query: ({ moldId, payload, propertyId }) => ({
        body: payload,
        method: "PUT",
        url: `/api/v1/properties/${propertyId}/room-molds/${moldId}`,
      }),
      invalidatesTags: ["Property"],
    }),

    // Retires rather than deletes: rooms already cut from it keep pointing here.
    retireRoomMold: builder.mutation<void, { propertyId: string; moldId: string }>({
      query: ({ moldId, propertyId }) => ({
        method: "DELETE",
        url: `/api/v1/properties/${propertyId}/room-molds/${moldId}`,
      }),
      invalidatesTags: ["Property"],
    }),

    restoreRoomMold: builder.mutation<void, { propertyId: string; moldId: string }>({
      query: ({ moldId, propertyId }) => ({
        method: "POST",
        url: `/api/v1/properties/${propertyId}/room-molds/${moldId}/restore`,
      }),
      invalidatesTags: ["Property"],
    }),

    createRoomsFromMold: builder.mutation<OwnerRoom[], { propertyId: string; payload: CreateRoomsFromMoldPayload }>({
      query: ({ payload, propertyId }) => ({
        body: payload,
        method: "POST",
        url: `/api/v1/properties/${propertyId}/rooms/from-mold`,
      }),
      invalidatesTags: ["Property", "Tenancy"],
    }),

    /**
     * Moves a room onto a different type.
     *
     * <p>Re-takes the bed count, rent and amenities from the new mold, so
     * anything the caller also wants changed has to be written AFTER this, not
     * before — the recut would overwrite it.
     */
    recutRoom: builder.mutation<OwnerRoom, { propertyId: string; roomId: string; moldId: string; version: number }>({
      query: ({ moldId, propertyId, roomId, version }) => ({
        body: { moldId },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}/recut`,
      }),
      invalidatesTags: ["Property", "Tenancy"],
    }),

    /** Replaces the room's list wholesale — a partial update could not remove the last one. */
    updateRoomAmenities: builder.mutation<
      OwnerRoom,
      { propertyId: string; roomId: string; amenities: RoomAmenity[]; customAmenities: string[]; version: number }
    >({
      query: ({ amenities, customAmenities, propertyId, roomId, version }) => ({
        body: { amenities, customAmenities },
        headers: ifMatch(version),
        method: "PUT",
        url: `/api/v1/properties/${propertyId}/rooms/${roomId}/amenities`,
      }),
      invalidatesTags: ["Property"],
    }),

    getMyPropertyPermissions: builder.query<ManagerPermissions, string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}/my-permissions`,
      providesTags: ["Property"],
    }),

    getManagerPermissions: builder.query<ManagerPermissions, { propertyId: string; managerUserId: string }>({
      query: ({ managerUserId, propertyId }) =>
        `/api/v1/properties/${propertyId}/managers/${managerUserId}/permissions`,
      providesTags: ["Property"],
    }),

    /** Full replacement — anything omitted is revoked. */
    replaceManagerPermissions: builder.mutation<
      ManagerPermissions,
      { propertyId: string; managerUserId: string; levels: Record<ManagerResource, ManagerAccessLevel>; version: number }
    >({
      query: ({ levels, managerUserId, propertyId, version }) => ({
        body: { levels },
        headers: ifMatch(version),
        method: "PUT",
        url: `/api/v1/properties/${propertyId}/managers/${managerUserId}/permissions`,
      }),
      invalidatesTags: ["Property", "Staff"],
    }),

    listPropertyManagers: builder.query<PropertyManager[], string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}/managers`,
      providesTags: ["Property"],
    }),

    lookupManager: builder.query<ManagerLookup, { propertyId: string; phone: string }>({
      query: ({ phone, propertyId }) => ({ params: { phone }, url: `/api/v1/properties/${propertyId}/managers/lookup` }),
    }),

    addPropertyManager: builder.mutation<PropertyManager, { propertyId: string; payload: AddManagerPayload }>({
      query: ({ payload, propertyId }) => ({ body: payload, method: "POST", url: `/api/v1/properties/${propertyId}/managers` }),
      invalidatesTags: ["Property", "Notification", "Staff"],
    }),

    removePropertyManager: builder.mutation<void, { propertyId: string; managerUserId: string; version: number }>({
      query: ({ managerUserId, propertyId, version }) => ({
        headers: ifMatch(version),
        method: "DELETE",
        url: `/api/v1/properties/${propertyId}/managers/${managerUserId}`,
      }),
      invalidatesTags: ["Property", "Staff"],
    }),

    shiftPropertyManager: builder.mutation<PropertyManager, { propertyId: string; managerUserId: string; targetPropertyId: string; version: number }>({
      query: ({ managerUserId, propertyId, targetPropertyId, version }) => ({
        body: { targetPropertyId },
        headers: ifMatch(version),
        method: "POST",
        url: `/api/v1/properties/${propertyId}/managers/${managerUserId}/shift`,
      }),
      invalidatesTags: ["Property", "Notification", "Staff"],
    }),

    getPropertyExitPolicies: builder.query<PropertyExitPolicy, string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}/exit-policies`,
      providesTags: ["Property"],
    }),

    updatePropertyExitPolicies: builder.mutation<
      PropertyExitPolicy,
      { propertyId: string; payload: UpdateExitPoliciesPayload; version: number }
    >({
      query: ({ payload, propertyId, version }) => ({
        body: payload,
        headers: ifMatch(version),
        method: "PATCH",
        url: `/api/v1/properties/${propertyId}/exit-policies`,
      }),
      invalidatesTags: ["Property", "Compliance"],
    }),

    /**
     * The premature-exit policy alone, written from the agreement screen.
     *
     * <p>Its own endpoint because the exit-policies update REPLACES every policy
     * it carries — schedule, checklist, deductions. Writing this one field
     * through it from a screen holding none of the others would clear all three.
     */
    updatePrematureExitPolicy: builder.mutation<
      PropertyExitPolicy,
      { propertyId: string; prematureExitPolicy: string; version: number }
    >({
      query: ({ prematureExitPolicy, propertyId, version }) => ({
        body: { prematureExitPolicy },
        headers: ifMatch(version),
        method: "PATCH",
        url: `/api/v1/properties/${propertyId}/premature-exit-policy`,
      }),
      invalidatesTags: ["Property", "Compliance"],
    }),

    getPropertyVisitSlots: builder.query<PropertyVisitSlots, string>({
      query: (propertyId) => `/api/v1/properties/${propertyId}/visit-slots`,
      providesTags: ["PropertyVisits"],
    }),

    /** The first save. No version yet, so the server refuses it as stale if someone set them up first. */
    createPropertyVisitSlots: builder.mutation<PropertyVisitSlots, { body: SaveVisitSlotsBody; propertyId: string }>({
      query: ({ body, propertyId }) => ({ body, method: "POST", url: `/api/v1/properties/${propertyId}/visit-slots` }),
      invalidatesTags: ["PropertyVisits"],
    }),

    savePropertyVisitSlots: builder.mutation<
      PropertyVisitSlots,
      { body: SaveVisitSlotsBody; propertyId: string; version: number }
    >({
      query: ({ body, propertyId, version }) => ({
        body,
        headers: ifMatch(version),
        method: "PUT",
        url: `/api/v1/properties/${propertyId}/visit-slots`,
      }),
      invalidatesTags: ["PropertyVisits"],
    }),

    /** These days take no visits. */
    clearPropertyVisitDays: builder.mutation<PropertyVisitSlots, { days: VisitDay[]; propertyId: string; version: number }>({
      query: ({ days, propertyId, version }) => ({
        headers: ifMatch(version),
        method: "DELETE",
        url: `/api/v1/properties/${propertyId}/visit-slots?${days.map((day) => `days=${day}`).join("&")}`,
      }),
      invalidatesTags: ["PropertyVisits"],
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
  useClearPropertyVisitDaysMutation,
  useCreatePropertyVisitSlotsMutation,
  useGetPropertyVisitSlotsQuery,
  useSavePropertyVisitSlotsMutation,
  useAddPropertyManagerMutation,
  useCreatePropertyMutation,
  useCreateRoomMoldMutation,
  useCreateRoomsFromMoldMutation,
  useRecutRoomMutation,
  useUpdateRoomAmenitiesMutation,
  useListRoomMoldsQuery,
  useRestoreRoomMoldMutation,
  useRetireRoomMoldMutation,
  useUpdateRoomMoldMutation,
  useCreateRoomMutation,
  useCreateRoomsBulkMutation,
  useDeactivateRoomMutation,
  useGetPropertyExitPoliciesQuery,
  useGetPropertyQuery,
  useListMyPropertiesQuery,
  useUpdatePrematureExitPolicyMutation,
  useUpdatePropertyExitPoliciesMutation,
  useLazyLookupManagerQuery,
  useListAllPropertyRoomsQuery,
  useGetManagerPermissionsQuery,
  useLazyGetManagerPermissionsQuery,
  useGetMyPropertyPermissionsQuery,
  useListPropertyManagersQuery,
  useReplaceManagerPermissionsMutation,
  useListPropertyRoomsQuery,
  useMarkRoomStatusMutation,
  useReactivateRoomMutation,
  useRemovePropertyManagerMutation,
  useShiftPropertyManagerMutation,
  useUpdatePropertyMutation,
  useUpdateRoomMaintenanceMutation,
  useUpdateRoomMutation,
} = propertyApi;
