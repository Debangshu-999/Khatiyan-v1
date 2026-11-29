import { api } from "@/store/api";

/**
 * A problem report (2026-11-28). The answer is 202 with no body: the reference
 * code stays with us and is never shown to the reporter.
 */
export type SubmitBugReportPayload = {
  areaKey: string;
  areaLabel: string;
  description: string;
  photoUrls: string[];
  accountType: string | null;
  propertyId: string | null;
  appVersion: string | null;
  deviceModel: string | null;
  osVersion: string | null;
};

export const BUG_REPORT_MIN_LENGTH = 10;
export const BUG_REPORT_MAX_LENGTH = 2000;
export const BUG_REPORT_MAX_PHOTOS = 3;

export const supportApi = api.injectEndpoints({
  endpoints: (builder) => ({
    submitBugReport: builder.mutation<void, SubmitBugReportPayload>({
      query: (body) => ({ body, method: "POST", url: "/api/v1/support/bug-reports" }),
    }),
  }),
  // Fast Refresh re-registers endpoints on every edit: allowed in dev, a real duplicate in production.
  overrideExisting: __DEV__ ? true : "throw",
});

export const { useSubmitBugReportMutation } = supportApi;
