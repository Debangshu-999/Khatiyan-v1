import { api } from "@/store/api";
import type { BillingCycle } from "@/store/services/billing-api";

/**
 * Electricity billing (P1.6.d, user 2026-11-22): a property bills by each room's
 * units or by a fixed charge, never both. Units are a 24-hour draft split by
 * nights; each share then becomes its own one-off Electricity bill.
 */
export type ElectricityMode = "OFF" | "UNITS" | "FIXED";

export type ElectricitySettings = {
  propertyId: string;
  mode: ElectricityMode;
  enabledOn: string | null;
  fixedAmountPaise: number | null;
  fixedBillDay: number | null;
  nextFixedBillOn: string | null;
  hasDrafts: boolean;
  /** Per room: a bill has gone out from the start day, so it can no longer change. */
  startLocked: boolean;
  version: number;
};

export type ElectricityShare = {
  tenancyId: string;
  tenantName: string;
  nights: number;
  amountPaise: number;
  billReferenceCode: string | null;
};

export type ElectricityEntry = {
  id: string;
  roomId: string;
  roomNumber: string;
  periodStart: string;
  periodEnd: string;
  units: number;
  ratePaise: number;
  totalPaise: number;
  photoUrls: string[];
  status: "DRAFT" | "ISSUED" | "DISCARDED";
  goesLiveAt: string;
  issuedAt: string | null;
  earlyForExit: boolean;
  shares: ElectricityShare[];
  version: number;
};

export type ElectricityRoom = {
  roomId: string;
  roomNumber: string;
  floor: string | null;
  tenants: number;
  periodStart: string | null;
  canBillFrom: string | null;
  canBillNow: boolean;
  lastIssued: ElectricityEntry | null;
  draft: ElectricityEntry | null;
};

export type ElectricityOverview = { settings: ElectricitySettings; rooms: ElectricityRoom[] };

export type ElectricityPreview = { periodStart: string; periodEnd: string; totalPaise: number; shares: ElectricityShare[] };

export type FixedElectricityCharge = {
  tenancyId: string;
  tenantName: string;
  periodStart: string;
  periodEnd: string;
  nights: number;
  amountPaise: number;
  billReferenceCode: string | null;
};

export type ElectricityExit = {
  mode: ElectricityMode;
  roomId: string;
  roomNumber: string;
  draftShare: ElectricityShare | null;
  shareBilled: boolean;
  canDraftForExit: boolean;
  periodStart: string | null;
};

export type SaveElectricityDraft = {
  roomId: string;
  units: number;
  ratePaise: number;
  photoUrls: string[];
  exitTenancyId?: string | null;
};

const base = (propertyId: string) => `/api/v1/billing/properties/${propertyId}/electricity`;

export const electricityApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getElectricity: builder.query<ElectricityOverview, string>({
      query: (propertyId) => base(propertyId),
      providesTags: ["Electricity"],
    }),

    updateElectricitySettings: builder.mutation<
      ElectricitySettings,
      { propertyId: string; mode: ElectricityMode; fixedAmountPaise?: number | null; fixedBillDay?: number | null; /** Per room: the day billing starts from (2026-11-23). */ startsOn?: string | null }
    >({
      query: ({ propertyId, ...body }) => ({ body, method: "PUT", url: `${base(propertyId)}/settings` }),
      invalidatesTags: ["Electricity"],
    }),

    previewElectricity: builder.mutation<
      ElectricityPreview,
      { propertyId: string; roomId: string; units: number; ratePaise: number; exitTenancyId?: string | null }
    >({
      query: ({ propertyId, ...body }) => ({ body, method: "POST", url: `${base(propertyId)}/preview` }),
    }),

    saveElectricityDraft: builder.mutation<ElectricityEntry, { propertyId: string; payload: SaveElectricityDraft }>({
      query: ({ propertyId, payload }) => ({ body: payload, method: "POST", url: `${base(propertyId)}/drafts` }),
      invalidatesTags: ["Electricity"],
    }),

    discardElectricityDraft: builder.mutation<void, { propertyId: string; entryId: string }>({
      query: ({ propertyId, entryId }) => ({ method: "DELETE", url: `${base(propertyId)}/drafts/${entryId}` }),
      invalidatesTags: ["Electricity"],
    }),

    getRoomElectricityHistory: builder.query<ElectricityEntry[], { propertyId: string; roomId: string }>({
      query: ({ propertyId, roomId }) => `${base(propertyId)}/rooms/${roomId}/history`,
      providesTags: ["Electricity"],
    }),

    getFixedElectricityCharges: builder.query<FixedElectricityCharge[], string>({
      query: (propertyId) => `${base(propertyId)}/fixed-charges`,
      providesTags: ["Electricity"],
    }),

    getTenancyElectricity: builder.query<ElectricityExit, string>({
      query: (tenancyId) => `/api/v1/billing/tenancies/${tenancyId}/electricity`,
      providesTags: ["Electricity"],
    }),

    billElectricityShareForExit: builder.mutation<BillingCycle, string>({
      query: (tenancyId) => ({ method: "POST", url: `/api/v1/billing/tenancies/${tenancyId}/electricity/bill-share` }),
      invalidatesTags: ["Electricity", "BillingCycle"],
    }),
  }),
  overrideExisting: __DEV__ ? true : "throw",
});

export const {
  useBillElectricityShareForExitMutation,
  useDiscardElectricityDraftMutation,
  useGetElectricityQuery,
  useGetFixedElectricityChargesQuery,
  useGetRoomElectricityHistoryQuery,
  useGetTenancyElectricityQuery,
  usePreviewElectricityMutation,
  useSaveElectricityDraftMutation,
  useUpdateElectricitySettingsMutation,
} = electricityApi;
