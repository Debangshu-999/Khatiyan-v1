import type { PropsWithChildren, ReactNode } from "react";
import { ActionButton } from "@/features/owner/owner-ui";
import { MoveInChecklistProfileCard } from "@/features/tenancy/move-in-dispute";
import { useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ClipboardList } from "lucide-react-native";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { ActionCard } from "@/components/action-card";
import { useGetMoveInChecklistQuery, type MoveInChecklist } from "@/store/services/tenancy-api";
import { openDialer } from "@/lib/dial";
import { openWhatsApp, whatsappNumber } from "@/lib/whatsapp";
import { WhatsAppIcon } from "@/components/whatsapp-icon";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { BadgeCheck, ChevronRight, Info, MessageCircle, Phone } from "lucide-react-native";
import { useGetTenantIdentityChecksQuery } from "@/store/services/compliance-api";
import { VerifiedTenantModal } from "@/features/account/verified-tenant-modal";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
// Written here, now shared — the tenant's side of a stay renders the same rows.
import { CardRule, FieldPair, FieldRow, FlatCard, ReadonlyField } from "@/components/field-card";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { Section } from "@/components/section";
import { AlertModal } from "@/components/alert-modal";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { ConfirmDialog } from "@/features/owner/owner-ui";
import { useGetManagedTenancyDepositQuery, useGetMyTenancyDepositQuery } from "@/store/services/billing-api";
import { useAppSelector } from "@/store/hooks";
import {
  tenancyStatusLabel,
  useGetMyActiveTenancyQuery,
  useListPropertyTenanciesQuery,
  type TenancyStatus,
  type TenancySummary,
  type TenantActiveTenancy,
} from "@/store/services/tenancy-api";
import { useListTenantThreadsQuery, useOpenTeamThreadMutation, type ChatThread } from "@/store/services/chat-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";
import { PaperAgreementPhotos } from "@/features/compliance/paper-agreement-photos";
import { TenantVerificationSection } from "@/features/tenancy/tenant-verification-section";
import { istToday } from "@/features/analytics/period";

export default function OwnerActiveTenancyDetailScreen() {
  return <TenancyProfile viewer="owner" />;
}

type ProfileParams = {
  agreementValidityMonths?: string;
  billingStarted?: string;
  billingType?: string;
  dailyRatePaise?: string;
  depositAmountPaise?: string;
  fixedTerm?: string;
  guestStay?: string;
  plannedEndDate?: string;
  referenceCode?: string;
  rentAmountPaise?: string;
  roomLabel?: string;
  startDate?: string;
  status?: string;
  tenantName?: string;
  tenantPhone?: string;
  tenantPhoneVerified?: string;
  tenantProfileCompleted?: string;
  tenancyId?: string;
  userId?: string;
};

/**
 * The tenant's own stay, in the shape the owner's screen is opened with (user,
 * 2026-11-15): their view of the tenant profile reads only their own data, never
 * anything passed in when the screen opens.
 */
function paramsFromOwnStay(mine: TenantActiveTenancy | undefined): ProfileParams {
  if (!mine) return {};
  const stay = mine.tenancy;
  const text = (value: number | null | undefined) => (value == null ? "" : String(value));
  return {
    agreementValidityMonths: text(stay.agreementValidityMonths),
    billingStarted: stay.billingStarted ? "true" : "false",
    billingType: stay.billingType,
    dailyRatePaise: text(stay.dailyRatePaise),
    depositAmountPaise: text(stay.depositAmountPaise),
    fixedTerm: stay.fixedTerm ? "true" : "false",
    guestStay: "false",
    plannedEndDate: stay.plannedEndDate ?? "",
    referenceCode: stay.referenceCode,
    rentAmountPaise: text(stay.rentAmountPaise),
    roomLabel: mine.room?.roomNumber ?? "",
    startDate: stay.startDate,
    status: stay.status,
    tenantName: mine.user?.fullName ?? stay.tenantName ?? "",
    tenantPhone: mine.user?.phone ?? stay.tenantPhone ?? "",
    tenantPhoneVerified: (mine.user?.phoneVerified ?? stay.tenantPhoneVerified) ? "true" : "false",
    tenantProfileCompleted: (mine.user?.profileCompleted ?? stay.tenantProfileCompleted) ? "true" : "false",
    tenancyId: stay.id,
    userId: mine.user?.id ?? stay.userId ?? "",
  };
}

/** The route's fields from a stay in the property's list, for a profile opened by its id alone. */
function paramsFromSummary(stay: TenancySummary, roomLabel: string): ProfileParams {
  const text = (value: number | null | undefined) => (value == null ? "" : String(value));
  return {
    agreementValidityMonths: text(stay.agreementValidityMonths),
    billingStarted: stay.billingStarted ? "true" : "false",
    billingType: stay.billingType,
    dailyRatePaise: text(stay.dailyRatePaise),
    depositAmountPaise: text(stay.depositAmountPaise),
    fixedTerm: stay.fixedTerm ? "true" : "false",
    guestStay: stay.guestStay ? "true" : "false",
    plannedEndDate: stay.plannedEndDate ?? "",
    referenceCode: stay.referenceCode,
    rentAmountPaise: text(stay.rentAmountPaise),
    roomLabel,
    startDate: stay.startDate,
    status: stay.status,
    tenantName: stay.tenantName ?? "",
    tenantPhone: stay.tenantPhone ?? "",
    tenantPhoneVerified: stay.tenantPhoneVerified ? "true" : "false",
    tenantProfileCompleted: stay.tenantProfileCompleted ? "true" : "false",
    tenancyId: stay.id,
    userId: stay.userId ?? "",
  };
}

/**
 * The tenant profile. The owner opens it from a stay's card. The tenant opens
 * their own from Your profile (user, 2026-11-15): the same screen, read-only,
 * from their own data, with no Call or Chat.
 */
export function TenancyProfile({ viewer }: { viewer: "owner" | "tenant" }) {
  const router = useGuardedRouter();
  const tenantView = viewer === "tenant";
  const mineQuery = useGetMyActiveTenancyQuery(undefined, { skip: !tenantView });
  const mine = mineQuery.data;
  const routeParams = useLocalSearchParams<{
    agreementValidityMonths?: string;
    billingStarted?: string;
    billingType?: string;
    dailyRatePaise?: string;
    depositAmountPaise?: string;
    fixedTerm?: string;
    guestStay?: string;
    plannedEndDate?: string;
    referenceCode?: string;
    rentAmountPaise?: string;
    roomLabel?: string;
    startDate?: string;
    status?: string;
    tenantName?: string;
    tenantPhone?: string;
    tenantPhoneVerified?: string;
    tenantProfileCompleted?: string;
    tenancyId?: string;
    userId?: string;
  }>();
  // Opened with only the stay's id (the action centre's dispute rows, 2026-11-21): the rest
  // is read from the property's stays rather than carried in the route.
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const tenanciesQuery = useListPropertyTenanciesQuery(
    { includePast: true, propertyId: selectedPropertyId ?? "" },
    { skip: tenantView || !selectedPropertyId },
  );
  const listedStay = tenantView ? null : tenanciesQuery.data?.find((item) => item.id === routeParams.tenancyId) ?? null;
  const params: ProfileParams = tenantView
    ? paramsFromOwnStay(mine)
    : !routeParams.tenantName && listedStay
      ? paramsFromSummary(listedStay, stringParam(routeParams.roomLabel))
      : routeParams;
  const { colors, fonts, type } = useTheme();
  // Both refusals here happen on tap, with nothing on screen to correct.
  const opErrors = useFormErrors<never>();
  // A daily guest has no account, so the three "is this person set up" fields
  // below have nothing to report. They are not pending — there is nothing to
  // verify and nothing to complete, and showing them half-done reads as work
  // outstanding rather than a stay that never needed any.
  const guestStay = stringParam(params.guestStay) === "true";
  const tenantName = stringParam(params.tenantName) || "Unnamed tenant";
  const tenantPhone = stringParam(params.tenantPhone);
  const roomLabel = stringParam(params.roomLabel) || "-";
  const rentAmountPaise = numberParam(params.rentAmountPaise);
  const dailyRatePaise = numberParam(params.dailyRatePaise);
  const depositAmountPaise = numberParam(params.depositAmountPaise);
  const billingType = stringParam(params.billingType) || "-";
  const billingAmount = billingType === "DAILY" ? dailyRatePaise ?? rentAmountPaise : rentAmountPaise ?? dailyRatePaise;
  const tenancyId = stringParam(params.tenancyId);
  // The same read the verification section makes (cached): it carries the tenant's badge.
  const identityChecks = useGetTenantIdentityChecksQuery(tenancyId, { skip: !tenancyId });
  const verifiedTenant = identityChecks.data?.verifiedTenant ?? null;
  const [badgeOpen, setBadgeOpen] = useState(false);

  // A deposit account is only created once the tenant's first cycle is paid, so
  // its presence is our "first cycle paid" signal. Until then we hold back the
  // amount and show UNPAID.
  // Daily stays are billed per night and never carry a security deposit, so the
  // deposit ledger does not apply to them.
  // Read from the tenancy record rather than threaded through as more route
  // params: whether a stay is fixed-term, and the date it ends, are exactly the
  // fields a stale param would get wrong — and the caller had neither.
  const tenancy = tenantView
    ? mine?.tenancy ?? null
    : tenanciesQuery.data?.find((item) => item.id === tenancyId) ?? null;
  const moveInQuery = useGetMoveInChecklistQuery(tenancyId ?? "", { skip: !tenancyId });

  // The Tenants roster, which carries a row per tenancy whether or not a
  // conversation exists behind it. Skipped for a guest — there is no account to
  // hold a thread, and asking would be a query whose answer cannot be used.
  const tenantThreadsQuery = useListTenantThreadsQuery(selectedPropertyId ?? "", {
    skip: tenantView || !selectedPropertyId || guestStay,
  });
  const existingThread = tenantThreadsQuery.data?.find((thread) => thread.originId === tenancyId) ?? null;
  const [openTeamThread] = useOpenTeamThreadMutation();
  const [confirmChat, setConfirmChat] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Only a fixed term has an end date to state. An indefinite stay runs until
  // somebody gives notice, so it states a planned checkout instead, blank rather
  // than inventing a date from a notice period that has not been served.
  // The params hold it until the record loads, so a definite stay never shows
  // the indefinite label or a blank date on the way in.
  const fixedTerm = tenancy ? Boolean(tenancy.fixedTerm) : stringParam(params.fixedTerm) === "true";
  const agreementMonths = tenancy ? tenancy.agreementValidityMonths ?? null : numberParam(params.agreementValidityMonths);
  const agreedEndDate = fixedTerm
    ? tenancy?.checkoutDate ?? tenancy?.agreementEndDate ?? (stringParam(params.plannedEndDate) || null)
    : null;
  // An existing tenant's stay counts from when they really moved in, before Khatiyan (P1.1, 2026-10-28).
  const stayStartDate = tenancy?.movedInOn ?? tenancy?.startDate ?? (stringParam(params.startDate) || null);
  const transitioned = Boolean(tenancy?.transitioned);
  const paperPhotos = tenancy?.agreementOnPaper ? tenancy.paperAgreementPhotoUrls ?? [] : [];

  /**
   * The date this stay ends, whichever field actually holds it.
   *
   * <p>A daily stay always has a checkout, but it lives in `plannedEndDate` —
   * `endDate` stays null while the stay is running. Reading only the fixed-term
   * fields left every daily guest with a blank End date AND a blank Stay
   * duration, on a stay whose whole point is that it ends on a known day.
   */
  const isDaily = billingType === "DAILY";
  const plannedEndDate = stringParam(params.plannedEndDate) || tenancy?.plannedEndDate || null;
  const stayEndDate = isDaily ? plannedEndDate : fixedTerm ? agreedEndDate : tenancy?.checkoutDate ?? plannedEndDate;
  const stayEndLabel = isDaily ? "Checkout" : fixedTerm ? "End date" : "Planned checkout";
  // How long they have stayed so far, not how long the stay will run: up to today,
  // or to the day it ended. ISO dates, so the earlier one sorts first.
  const today = istToday();
  const stayedUntil = tenancy?.endDate && tenancy.endDate < today ? tenancy.endDate : today;

  const depositEligible = billingType !== "DAILY";
  const managedDepositQuery = useGetManagedTenancyDepositQuery(tenancyId, { skip: tenantView || !tenancyId || !depositEligible });
  // The tenant reads their own deposit account, never the owner's ledger.
  const ownDepositQuery = useGetMyTenancyDepositQuery(tenancyId, { skip: !tenantView || !tenancyId || !depositEligible });
  const depositQuery = tenantView ? ownDepositQuery : managedDepositQuery;
  const depositAccount = depositQuery.data;
  const firstCyclePaid = Boolean(depositAccount);
  const securityValue = !depositEligible
    ? "Not eligible"
    : depositQuery.isLoading
      ? "…"
      : firstCyclePaid
        ? formatMoney(depositAccount?.currentBalancePaise ?? depositAmountPaise)
        : "UNPAID";

  function openDepositManager() {
    if (!tenancyId) {
      opErrors.failFromServer("This tenancy has no deposit ledger yet.");
      return;
    }
    router.push({ params: { tenancyId }, pathname: tenantView ? "/tenancy-deposit" : "/owner-deposit-manager" });
  }

  async function handleCall() {
    if (!tenantPhone) {
      opErrors.failFromServer("No phone number available for this tenant.");
      return;
    }
    openDialer(tenantPhone);
  }

  /**
   * The tenant's team thread, opened or created.
   *
   * <p>Creating one is a visible act — it puts a row in the property's Tenants
   * list and can notify the tenant — so an existing conversation opens straight
   * away and a new one asks first. The roster answers which case this is: a
   * tenant with no conversation yet still has a row, with a null `id`.
   */
  function handleChat() {
    // The server refuses this outright for a guest, and rightly: a guest stay
    // has no account, so there is no second person to put in the thread.
    if (guestStay) {
      opErrors.failFromServer("This is a guest stay with no account, so there is nobody to chat with.");
      return;
    }
    if (!tenancyId) {
      opErrors.failFromServer("This tenancy has no conversation yet.");
      return;
    }
    if (existingThread?.id) {
      router.push(threadRoute(existingThread.id, existingThread));
      return;
    }
    setConfirmChat(true);
  }

  async function startChat() {
    setConfirmChat(false);
    try {
      const opened = await openTeamThread(tenancyId).unwrap();
      if (opened.id) {
        router.push(threadRoute(opened.id, opened));
      }
    } catch (error) {
      opErrors.failFromServer(errorMessage(error) || "Could not start this conversation.");
    }
  }

  const loadFailed = loadFailure(tenantView ? mineQuery : tenanciesQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }
  if (tenantView && !mine) {
    return (
      <ScreenScrollView safeAreaEdges={["top", "bottom"]} surface={colors.surface}>
        <ScreenHeader title="Tenant" italicTail="profile." subtitle="Your stay as your property sees it." />
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      </ScreenScrollView>
    );
  }

  return (
    <ScreenScrollView
      safeAreaEdges={["top", "bottom"]}
      surface={colors.surface}
    >
      {/* No eyebrow row and no back arrow, matching the owner's own profile.
          The way back is the device gesture. */}
      <ScreenHeader
        title="Tenant"
        italicTail="profile."
        subtitle={tenantView ? "Your stay as your property sees it." : "Stay, rent and contact details for this tenant."}
      />

      <View style={{ alignItems: "center", gap: spacing.md }}>
        <InitialsAvatar name={tenantName} photoUrl={tenancy?.tenantPhotoUrl ?? mine?.user?.profilePhotoUrl ?? null} />
        <View style={{ alignItems: "center", gap: spacing.xxs }}>
          {/* The green badge after a Verified tenant's name (user, 2026-11-28). */}
          {/* The name centred on its own, the badge outside it: an equal spacer on the left
              balances the badge on the right (user, 2026-11-28). Tapping the badge opens it. */}
          <View style={{ alignItems: "center", flexDirection: "row" }}>
            {verifiedTenant ? <View style={{ width: 23 }} /> : null}
            {/* The whole name and its badge open the badge (user, 2026-11-28). */}
            <AnimatedPressable
              accessibilityLabel={verifiedTenant ? `${cardName(tenantName)}, verified tenant. Open the badge` : undefined}
              accessibilityRole={verifiedTenant ? "button" : undefined}
              disabled={!verifiedTenant}
              hitSlop={8}
              onPress={() => setBadgeOpen(true)}
              style={{ alignItems: "center", flexDirection: "row", gap: 3 }}
            >
              <FitText style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 20, }}>
                {cardName(tenantName)}
              </FitText>
              {verifiedTenant ? <BadgeCheck color="#FFFFFF" fill="#4ADE80" size={20} strokeWidth={2.2} /> : null}
            </AnimatedPressable>
          </View>
          {badgeOpen && verifiedTenant ? <VerifiedTenantModal badge={verifiedTenant} maskDob onClose={() => setBadgeOpen(false)} /> : null}
          {/* The reference code alone. The room already has its own field in
              Rent details, and repeating it in brackets here made the code look
              like it contained the room. */}
          <Text style={[type.caption, { color: colors.muted, textAlign: "center" }]}>
            {params.referenceCode ?? "-"}
          </Text>
        </View>
        {/* Calling or chatting with yourself means nothing: the owner's view only. */}
        {tenantView ? null : (
          <View style={{ flexDirection: "row", gap: spacing.sm, width: "100%" }}>
            <ProfileActionButton icon={Phone} label="Call now" onPress={handleCall} primary />
            <ProfileActionButton icon={MessageCircle} label="Chat" onPress={handleChat} />
            {/* Their WhatsApp, from the owner's own number (user, 2026-11-15), when the phone is a mobile. */}
            {whatsappNumber(tenantPhone) ? (
              <ProfileActionButton gap={4} icon={WhatsAppIcon} label="WhatsApp" onPress={() => void openWhatsApp(tenantPhone)} />
            ) : null}
          </View>
        )}
      </View>

      {/* Flat cards with ruled rows, the same shape as the owner's own profile.
          This screen used boxed values in a grid, so the two places that answer
          "who is this person and what are their details" looked like different
          products. */}
      <View style={{ gap: spacing.sm }}>
        <SectionTitle title="Rent details" />
        <FlatCard>
          <FieldPair
            left={<ReadonlyField label={transitioned ? "First Khatiyan bill" : "Start date"} value={formatDate(stringParam(params.startDate))} />}
            right={<ReadonlyField label="Room" value={roomLabel} />}
          />
          {transitioned ? (
            <>
              <CardRule />
              <FieldRow>
                <ReadonlyField label="Moved in on" value={formatDate(tenancy?.movedInOn ?? null)} />
              </FieldRow>
            </>
          ) : null}
          <CardRule />
          {/* Blank for an indefinite agreement until someone gives notice — see above. */}
          <FieldPair
            left={<ReadonlyField label={stayEndLabel} value={formatDate(stayEndDate)} />}
            right={<ReadonlyField label="Current stay" value={formatDuration(stayStartDate, stayedUntil)} />}
          />
          <CardRule />
          {/* Rent and the deposit account side by side, like the rows above (user, 2026-11-28). */}
          <FieldPair
            left={<ReadonlyField
              label={billingType === "DAILY" ? "Daily rent" : "Monthly rent"}
              value={formatMoney(billingAmount)}
            />}
            right={
            /* Names what it opens. The row is a doorway into the deposit
                ledger, not a standalone figure — and every other screen calls
                that the deposit account. */
            <ReadonlyField
              label="Deposit account"
              value={securityValue}
              tone={!depositEligible || firstCyclePaid ? "default" : "danger"}
              {...(depositEligible
                ? { onPress: openDepositManager }
                : {
                    // A dialog, not a toast. This explains WHY a field reads
                    // "Not eligible", and a message that slides away on its own
                    // is the wrong home for the answer to a question the reader
                    // just asked by tapping.
                    onInfoPress: () =>
                      setInfoMessage(
                        "Daily tenancies are billed per night and do not carry a refundable security deposit.",
                      ),
                  })}
            />}
          />
        </FlatCard>
      </View>

      {/* The room's condition at move-in, when one was recorded (2026-10-29). */}
      {moveInQuery.data ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle title="Move-in checklist" />
          {/* Its status as a chip, and Resolve inside it while disputed (user, 2026-11-21). */}
          <MoveInChecklistProfileCard
            checklist={moveInQuery.data}
            onOpen={() => router.push({ pathname: "/move-in-checklist", params: { role: tenantView ? "tenant" : "owner", tenancyId } })}
            onResolve={!tenantView && moveInQuery.data.canResolve ? () => router.push({ pathname: "/owner-resolve-dispute", params: { tenancyId } }) : undefined}
            tenantView={tenantView}
          />
        </View>
      ) : null}

      {/* Their paper agreement carries over, its pages on file (P1.1, 2026-10-28). */}
      {paperPhotos.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle title="Paper agreement" />
          <FlatCard>
            <View style={{ gap: spacing.md, padding: spacing.md }}>
              <Text style={[type.description, { color: colors.muted }]}>
                Kept from before Khatiyan. Nothing was signed in the app. Tap a page to read it.
              </Text>
              <PaperAgreementPhotos urls={paperPhotos} />
            </View>
          </FlatCard>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <SectionTitle title="Tenant details" />
        <FlatCard>
          <FieldRow>
            <ReadonlyField label={guestStay ? "Guest name" : "Tenant name"} value={tenantName} />
          </FieldRow>
          <CardRule />
          <FieldRow>
            <ReadonlyField
              label="Phone"
              prefix={<DialCodePrefix />}
              status={guestStay ? undefined : params.tenantPhoneVerified === "true" ? "Verified" : "Pending"}
              value={formatLocalPhone(tenantPhone)}
            />
          </FieldRow>
          <CardRule />
          <FieldRow>
            <ReadonlyField
              label="Tenant ID"
              mono
              value={stringParam(params.referenceCode) || shortId(stringParam(params.tenancyId))}
            />
          </FieldRow>
          <CardRule />
          {guestStay ? (
            <FieldRow>
              <ReadonlyField label="Account" value="No account, guest stay" />
            </FieldRow>
          ) : (
            <FieldPair
              left={<ReadonlyField label="User ID" mono value={shortId(stringParam(params.userId))} />}
              right={
                <ReadonlyField
                  label="Profile completion"
                  value={params.tenantProfileCompleted === "true" ? "Complete" : "Basic"}
                />
              }
            />
          )}
        </FlatCard>
      </View>

      <TenantVerificationSection tenancyId={tenancyId} />

      <View style={{ gap: spacing.sm }}>
        <SectionTitle title="Tenancy details" />
        <FlatCard>
          <FieldPair
            left={
              <ReadonlyField
                label="Tenancy status"
                value={stringParam(params.status) ? tenancyStatusLabel(stringParam(params.status) as TenancyStatus) : "-"}
                valueLines={2}
              />
            }
            right={<ReadonlyField label="Billing type" value={humanizeToken(billingType)} />}
          />
          <CardRule />
          <FieldPair
            left={<ReadonlyField label="Billing started" value={params.billingStarted === "true" ? "Yes" : "No"} />}
            right={<ReadonlyField label="Agreement type" value={agreementTypeLabel(isDaily, fixedTerm, agreementMonths)} />}
          />
          <CardRule />
          <FieldRow>
            <ReadonlyField label="Internal tenancy ID" mono value={shortId(stringParam(params.tenancyId))} />
          </FieldRow>
        </FlatCard>
      </View>
      {confirmChat ? (
        <ConfirmDialog
          confirmLabel="Start chat"
          message={`Do you want to start a chat with ${tenantName}?`}
          onCancel={() => setConfirmChat(false)}
          onConfirm={() => void startChat()}
          title="Start a conversation"
        />
      ) : null}

      {infoMessage ? <AlertModal message={infoMessage} onClose={() => setInfoMessage(null)} /> : null}

      {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}
    </ScreenScrollView>
  );
}

function InitialsAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const { colors, fonts } = useTheme();
  // Their profile photo, or the initials without one or if it will not load (user, 2026-11-01).
  const [failed, setFailed] = useState(false);
  return (
    <View
      // No fill, and the same 40px initials as the owner profile. The tinted
      // disc made the tenant avatar read as a placeholder next to the owner's.
      style={{
        alignItems: "center",
        // A dark ring round the initials when there is no photo (user, 2026-11-28).
        borderColor: photoUrl && !failed ? colors.border : colors.ink,
        borderRadius: 54,
        borderWidth: photoUrl && !failed ? 1 : 2,
        height: 108,
        justifyContent: "center",
        overflow: "hidden",
        width: 108,
      }}
    >
      {photoUrl && !failed ? (
        <Image
          accessibilityIgnoresInvertColors
          onError={() => setFailed(true)}
          resizeMode="cover"
          source={{ uri: photoUrl }}
          style={{ height: 108, width: 108 }}
        />
      ) : (
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 40, letterSpacing: 0.5 }}>
          {initialsFor(name)}
        </Text>
      )}
    </View>
  );
}

function ProfileActionButton({
  gap = spacing.sm,
  icon: Icon,
  label,
  onPress,
  primary,
}: {
  /** Closer for the WhatsApp mark, whose picture carries its own margin (user, 2026-11-15). */
  gap?: number;
  icon: typeof Phone;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: primary ? colors.primary : colors.ink,
        borderRadius: 12,
        flex: 1,
        flexDirection: "row",
        gap,
        justifyContent: "center",
        minHeight: 48,
      }}
    >
      <Icon color={primary ? colors.onPrimary : colors.surface} size={16} strokeWidth={2.2} />
      <Text style={{ color: primary ? colors.onPrimary : colors.surface, fontFamily: fonts.sansBold, fontSize: 14, }}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/**
 * Section heading for this screen.
 *
 * <p>Delegates to the shared {@link Section}, exactly as the owner profile
 * does. This screen kept drawing a lone terracotta line of bold sans after the
 * owner side had moved on, which left the two profiles — the same kind of
 * screen, reached from the same app — looking like different products.
 */
function SectionTitle({ title }: { title: string }) {
  return <Section title={title} />;
}

/**
 * The flag and "+91", set apart by a hairline.
 *
 * <p>The same chip the owner's own profile uses. Not a picker: every number in
 * this app is Indian, the field is read-only, and a control offering one choice
 * reads as something that failed to load.
 */
function DialCodePrefix() {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
      <Text style={{ fontSize: 16 }}>{String.fromCodePoint(0x1f1ee, 0x1f1f3)}</Text>
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>+91</Text>
      <View style={{ backgroundColor: colors.borderStrong, height: 20, marginLeft: spacing.xs, width: 1 }} />
    </View>
  );
}

/**
 * The number without its country code, grouped 5-5.
 *
 * <p>Takes the last ten digits rather than stripping a "+91" prefix, so it reads
 * the same whether the stored value carries the code or not — guest phones were
 * written without it for a long time.
 */
function formatLocalPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) {
    return phone.trim() || "-";
  }
  const local = digits.slice(-10);
  return `${local.slice(0, 5)} ${local.slice(5)}`;
}

/**
 * The chat route, with the header seeded from the thread we already hold.
 *
 * <p>Same shape as the chats tab builds, so a thread opened from here and the
 * same thread opened from the list arrive with an identical header instead of
 * one of them flashing a placeholder.
 */
function threadRoute(
  threadId: string,
  thread: Pick<ChatThread, "counterpartPhotoUrl" | "counterpartUserId" | "kind" | "title">,
) {
  const query = new URLSearchParams({ title: thread.title });
  if (thread.counterpartPhotoUrl) {
    query.set("photo", thread.counterpartPhotoUrl);
  }
  // Only when the other side is the PROPERTY rather than a person.
  if (thread.kind === "TEAM" && thread.counterpartUserId === null) {
    query.set("team", "1");
  }
  return `/chat/${threadId}?${query.toString()}`;
}

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length ? parts : ["Khatiyan", "User"])
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function stringParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function numberParam(value: string | string[] | undefined) {
  const raw = stringParam(value);
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function shortId(value: string) {
  return value ? value.slice(0, 8).toUpperCase() : "-";
}

function humanizeToken(value: string) {
  if (!value || value === "-") {
    return "-";
  }
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** A daily stay has no agreement. */
function agreementTypeLabel(isDaily: boolean, fixedTerm: boolean, months: number | null) {
  if (isDaily) {
    return "No agreement";
  }
  if (!fixedTerm) {
    return "Indefinite";
  }
  return months ? `Definite (${months} ${months === 1 ? "month" : "months"})` : "Definite";
}

function formatMoney(value?: number | null) {
  if (value == null) {
    return "Not set";
  }
  return `₹${Math.round(value / 100).toLocaleString("en-IN")}`;
}

/**
 * Span between two dates in months, to one decimal: "4.8 months" (user,
 * 2026-11-01), never years or days.
 *
 * <p>Calendar months, not 30-day blocks: a stay from the 5th of one month to the
 * 5th of the next is exactly one month. The days left over count as a share of
 * the month they fall in.
 */
function formatDuration(start?: string | null, end?: string | null) {
  if (!start || !end) {
    return "-";
  }
  const from = new Date(`${start}T00:00:00`);
  const to = new Date(`${end}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    return "-";
  }

  // Up to 30 days it counts days, the first day included (user, 2026-11-21): "1 day" on move-in day.
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (days <= 30) {
    return `${days} ${days === 1 ? "day" : "days"}`;
  }

  let whole = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  // Borrow a month when the day-of-month has not come round yet.
  const anniversary = new Date(from);
  anniversary.setMonth(from.getMonth() + whole);
  if (anniversary > to) {
    whole -= 1;
    anniversary.setMonth(anniversary.getMonth() - 1);
  }
  const next = new Date(anniversary);
  next.setMonth(anniversary.getMonth() + 1);
  const months = whole + (to.getTime() - anniversary.getTime()) / (next.getTime() - anniversary.getTime());

  // One decimal, dropped when it is a whole number: "6 months", not "6.0 months".
  const shown = Math.round(months * 10) / 10;
  return `${shown} ${shown === 1 ? "month" : "months"}`;
}

function formatDate(value?: string | null) {
  if (!value) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}
