import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { AlertTriangle, Check, DoorOpen, Info, LogOut, Wallet, type LucideProps } from "lucide-react-native";
import type { ComponentType } from "react";
import { AgreementTermArt, EndedTenancyArt, MoveOutChecklistArt, OverdueBillArt, PaidBillArt, UnpaidBillArt } from "@/components/control-art";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { DepositSafeArt } from "@/features/owner/home-tool-art";
import { UrgentArt } from "@/features/concerns/escalation-art";
import { InitialsAvatar } from "@/features/owner/staff-sheet-parts";
import { istToday } from "@/features/analytics/period";
import { cardName } from "@/lib/person-name";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { PINNED_FOOTER_CLEARANCE, PinnedFooter } from "@/components/pinned-footer";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SheetShell } from "@/components/sheet-shell";
import { OwnerEndTenancySkeleton } from "@/components/skeletons/owner";
import { SingleOptionPicker } from "@/components/option-picker";
import { PaymentMethodIcon } from "@/features/billing/payment-method-toggle";
import { AlertModal } from "@/components/alert-modal";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useToast } from "@/components/toast";
import { useAvailableAccounts } from "@/features/account/accounts";
import {
  ActionButton,
  ConfirmDialog,
  FormInput,
  NoticeBar,
  formatMoneyPaise,
  rupeesToPaise,
} from "@/features/owner/owner-ui";
import { DepositAccountDetail } from "@/features/billing/deposit-account-ui";
import { EndTenancyConfirm } from "@/features/tenancy/end-tenancy-confirm";
import { CheckoutElectricityCard } from "@/features/billing/checkout-electricity";
import { CheckoutDamageRecords, CheckoutExitCharges, billedDamagesOf, depositOnBill, openDamagesOf, owedDamageBillsOf } from "@/features/damage/checkout-damage-section";
import { HorizontalCardCarousel, type CarouselCard } from "@/components/horizontal-card-carousel";
import { DepositCorrectionModal, type CorrectionMode } from "@/features/billing/deposit-correction-modal";
import { SingleImageField } from "@/features/uploads/single-image-field";
import { useAppSelector } from "@/store/hooks";
import { useGetPaymentMethodsQuery } from "@/store/services/payment-intent-api";
import {
  billTitle,
  useAddDepositCorrectionMutation,
  useDeductDepositCorrectionMutation,
  useGetManagedTenancyDepositQuery,
  useListManagedTenancyBillingCyclesQuery,
} from "@/store/services/billing-api";
import type { DepositAccount } from "@/store/services/billing-api";
import { useGetTenancyDamageRecordsQuery } from "@/store/services/damage-api";
import { useGetPropertyExitPoliciesQuery, useListPropertyRoomsQuery } from "@/store/services/property-api";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import type {
  ExitCharge,
  ExitChargeInstrument,
  ExitCollectionMethod,
  ExitCustomCharge,
} from "@/store/services/tenancy-api";
import {
  useEndTenancyMutation,
  useGetMoveInChecklistQuery,
  useListPropertyTenanciesQuery,
} from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const COLLECTION_METHODS: { label: string; value: ExitCollectionMethod }[] = [
  { label: "Cash", value: "CASH" },
  { label: "UPI", value: "UPI" },
  { label: "Bank transfer", value: "BANK_TRANSFER" },
  { label: "Card", value: "CARD" },
  { label: "Cheque", value: "CHEQUE" },
  { label: "Other", value: "OTHER" },
];

const PAYMENT_METHOD_OPTIONS = COLLECTION_METHODS.filter((option) => option.value !== "OTHER");

const INSTRUMENT_OPTIONS: { label: string; value: ExitChargeInstrument }[] = [
  { label: "From deposit", value: "DEPOSIT" },
  { label: "One-off bill", value: "ONE_OFF_BILL" },
];

/**
 * End-tenancy: the one place money moves at the close of a stay.
 *
 * <p>Everything assessed here — the early-exit charge, the deposit's fate,
 * damages — is submitted as a single call and applied in one transaction. That
 * is why the screen collects it all before doing anything: a deposit deducted
 * against a tenancy that then failed to end would leave no screen showing the
 * actor what half-happened.
 *
 * <p>The dues gate blocks. The checklist does not — it is the actor's
 * assessment, recorded, and a missing towel should never be what keeps a
 * tenancy legally open.
 */
export default function OwnerEndTenancyScreen() {
  const router = useGuardedRouter();
  const { colors, type } = useTheme();
  const toast = useToast();
  // Every refusal on this screen arrives mid-operation — an instrument that
  // cannot be used, a server that says no. There is no field to correct, so
  // they all go to the modal.
  const opErrors = useFormErrors<never>();
  const { tenancyId: tenancyIdParam } = useLocalSearchParams<{ tenancyId?: string }>();
  const tenancyId = typeof tenancyIdParam === "string" ? tenancyIdParam : "";
  const moveInChecklist = useGetMoveInChecklistQuery(tenancyId, { skip: !tenancyId }).data ?? null;

  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const { managedProperties, ownedProperties } = useAvailableAccounts();
  const property = [...ownedProperties, ...managedProperties].find((item) => item.id === selectedPropertyId) ?? null;
  const propertyId = property?.id ?? "";

  const tenanciesQuery = useListPropertyTenanciesQuery({ includePast: true, propertyId }, { skip: !propertyId });
  const tenancy = tenanciesQuery.data?.find((item) => item.id === tenancyId) ?? null;
  const isDaily = tenancy?.billingType === "DAILY";
  const roomsQuery = useListPropertyRoomsQuery(propertyId, { skip: !propertyId });

  const { canManage: canManageResource } = usePropertyPermissions(propertyId);
  const canManageDeposits = canManageResource("DEPOSITS");

  const policiesQuery = useGetPropertyExitPoliciesQuery(propertyId, { skip: !propertyId });
  // The stay's own move-out checklist, set at onboarding; a stay from before reads the property's (2026-10-29).
  const checklist = tenancy?.moveOutChecklist ?? policiesQuery.data?.exitChecklist ?? [];

  const depositQuery = useGetManagedTenancyDepositQuery(tenancyId, { skip: !tenancyId || isDaily });
  const deposit = depositQuery.data ?? null;

  // Read off the TENANCY, not out of the agreement's prose.
  //
  // This used to dig the rule out of the VALIDITY clause's machine-readable
  // value, guarding against the tenancy's copy going stale — the deed was
  // stamped onto the tenancy at ACCEPTANCE, so amending the agreement afterwards
  // left the two disagreeing.
  //
  // That drift is now structurally impossible: the term is stamped at
  // ONBOARDING, and amending a pending deed re-assembles it FROM the tenancy.
  // The tenancy is the source and the document follows it, so there is one value
  // and this screen reads the one being enforced.
  const agreementRule = tenancy?.earlyExitRule?.trim() ?? "";

  const cyclesQuery = useListManagedTenancyBillingCyclesQuery(tenancyId, { skip: !tenancyId });
  // Every bill counts — rent cycles AND one-off bills. Mirrors the backend exit
  // gate, which blocks on any unpaid bill.
  const unpaidBills = useMemo(
    () => (cyclesQuery.data ?? []).filter(
      (cycle) => cycle.status === "UNPAID" || cycle.status === "OVERDUE" || cycle.status === "CONFIRMATION_PENDING",
    ),
    [cyclesQuery.data],
  );
  const duesCleared = unpaidBills.length === 0;
  const currentBill = useMemo(
    () => [...(cyclesQuery.data ?? [])]
      .filter((cycle) => cycle.category === "RENT_CYCLE" && cycle.status !== "UPCOMING" && cycle.status !== "CANCELLED")
      .sort((left, right) => {
        const periodDifference = new Date(right.periodStartDate).getTime() - new Date(left.periodStartDate).getTime();
        return periodDifference !== 0 ? periodDifference : (right.cycleNumber ?? 0) - (left.cycleNumber ?? 0);
      })[0] ?? null,
    [cyclesQuery.data],
  );
  const currentBillTitle = currentBill == null
    ? "Current bill"
    : currentBill.status === "PAID"
      ? "Current bill paid"
      : currentBill.status === "CONFIRMATION_PENDING"
        ? "Payment confirmation pending"
        : currentBill.status === "OVERDUE"
          ? "Current bill overdue"
          : "Current bill unpaid";
  const currentBillMessage = currentBill == null
    ? "No current billing cycle is available for this tenancy."
    : `${billTitle(currentBill)} (${currentBill.referenceCode}) of ${formatMoneyPaise(currentBill.totalAmountPaise)} is ${
        currentBill.status === "PAID"
          ? "paid"
          : currentBill.status === "CONFIRMATION_PENDING"
            ? "awaiting payment confirmation"
            : currentBill.status === "OVERDUE"
              ? "overdue"
              : "unpaid"
      }.`;
  const currentBillTone = currentBill == null
    ? "info" as const
    : currentBill.status === "PAID"
      ? "success" as const
      : currentBill.status === "CONFIRMATION_PENDING"
        ? "warning" as const
        : "danger" as const;

  // ---------------------------------------------------------------- 1 of 3
  // An early exit is one that ends before the day the agreement named. Only a
  // fixed term names one, so an indefinite tenancy is never "early".
  const isEarlyExit = useMemo(() => {
    if (isDaily || !tenancy?.fixedTerm || !tenancy.agreementEndDate) {
      return false;
    }
    const checkout = tenancy.checkoutDate;
    return checkout != null && checkout < tenancy.agreementEndDate;
  }, [isDaily, tenancy]);

  // An open-ended stay has no term to leave early from, so "early" means leaving
  // without serving notice — priced by the property's premature-exit policy
  // rather than the agreement's validity rule. Same charge mechanics either way,
  // which is why one section covers both.
  const prematureExitPolicy = policiesQuery.data?.prematureExitPolicy?.trim() ?? "";
  const isPrematureExit = Boolean(
    !isDaily && tenancy && !tenancy.fixedTerm && tenancy.status === "ON_PREMATURE_NOTICE",
  );
  const showsExitCharge = isEarlyExit || isPrematureExit;

  // Whichever policy governs this exit. The agreement's rule wins when there is
  // a term; otherwise the property's premature-exit policy.
  const governingRule = isEarlyExit ? agreementRule : prematureExitPolicy;

  const [earlyExitRupees, setEarlyExitRupees] = useState("");
  const [earlyExitInstrument, setEarlyExitInstrument] = useState<ExitChargeInstrument | null>(null);
  // The instrument being confirmed, held aside until the actor agrees to it.
  const [pendingInstrument, setPendingInstrument] = useState<ExitChargeInstrument | null>(null);
  // Ending a stay cannot be undone, so the footer asks first (user, 2026-10-18).
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [instrumentPreviewOpen, setInstrumentPreviewOpen] = useState(false);
  const [collectedVia, setCollectedVia] = useState<ExitCollectionMethod>("CASH");
  // Only the ways this property takes money (2026-09-28), the same list as
  // Mark paid. Cash until the property's list arrives.
  const methodsQuery = useGetPaymentMethodsQuery(propertyId, { skip: !propertyId });
  const takenMethods = methodsQuery.data?.acceptedMethods ?? ["CASH"];
  const collectionOptions = PAYMENT_METHOD_OPTIONS.filter((option) => takenMethods.includes(option.value));
  useEffect(() => {
    if (collectionOptions.length > 0 && !collectionOptions.some((option) => option.value === collectedVia)) {
      setCollectedVia(collectionOptions[0].value);
    }
  }, [collectedVia, collectionOptions]);
  /** Cloudinary URL once uploaded — never a device URI. "" while unset. */
  const [proofImageUrl, setProofImageUrl] = useState("");
  // When the charge outgrows the deposit the actor can split it: the deposit
  // takes what it covers and the rest is billed. Null means no split.
  const [splitDepositPaise, setSplitDepositPaise] = useState<number | null>(null);
  const earlyExitPaise = rupeesToPaise(earlyExitRupees) ?? 0;

  // ---------------------------------------------------------------- 2 of 3
  const [ruleInfoOpen, setRuleInfoOpen] = useState(false);
  const [depositPayable, setDepositPayable] = useState(true);
  const [depositSheetOpen, setDepositSheetOpen] = useState(false);

  // ---------------------------------------------------------------- 3 of 3
  // The records still open, ticked unless the owner waives one (2026-10-31).
  const damageRecordsQuery = useGetTenancyDamageRecordsQuery(tenancyId, { skip: !tenancyId });
  const openDamages = useMemo(() => openDamagesOf(damageRecordsQuery.data, tenancyId), [damageRecordsQuery.data, tenancyId]);
  const damageBills = useMemo(() => owedDamageBillsOf(cyclesQuery.data), [cyclesQuery.data]);
  const [waivedDamage, setWaivedDamage] = useState<Record<string, boolean>>({});
  const [damageFromDeposit, setDamageFromDeposit] = useState(false);
  const [customCharges, setCustomCharges] = useState<ExitCustomCharge[]>([]);
  const chargedDamage = openDamages.filter((entry) => !waivedDamage[entry.record.id]);
  const damageTotalPaise = chargedDamage.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const otherChargesPaise = customCharges.reduce((sum, row) => sum + row.amountPaise, 0);

  // ------------------------------------------------------------- checklist
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const [endTenancy, endState] = useEndTenancyMutation();

  // Mirrors the server's running-balance rule so the actor sees the problem
  // while they can still fix it, rather than as a rejection after submitting.
  const depositBalancePaise = deposit?.currentBalancePaise ?? 0;
  // Nothing to deduct from: offering the deposit here would only produce a
  // rejection at submit, or a split whose deposit half is zero.
  const depositUnavailable = deposit == null || depositBalancePaise <= 0;
  const depositCollectionBlocked = !isDaily && !depositPayable;

  // A forfeited deposit is the settlement itself, not a pool that can also pay
  // charges. Clear any older deposit choice immediately when the disposition
  // changes, including an inconsistent configuration loaded for editing.
  useEffect(() => {
    if (!depositCollectionBlocked) {
      return;
    }
    setEarlyExitInstrument((current) => current === "DEPOSIT" ? null : current);
    setDamageFromDeposit(false);
    setPendingInstrument((current) => current === "DEPOSIT" ? null : current);
    setSplitDepositPaise(null);
    setInstrumentPreviewOpen(false);
  }, [depositCollectionBlocked]);

  // One list, used for the payload, the deposit projection and the summary row —
  // so the three can never disagree about what is being charged.
  const earlyExitCharges = useMemo<ExitCharge[]>(() => {
    if (!showsExitCharge || earlyExitPaise <= 0 || earlyExitInstrument == null) {
      return [];
    }
    if (earlyExitInstrument === "DEPOSIT" && splitDepositPaise != null) {
      return [
        { amountPaise: splitDepositPaise, collectedVia: null, instrument: "DEPOSIT", reason: "Early exit charge" },
        {
          amountPaise: earlyExitPaise - splitDepositPaise,
          collectedVia,
          instrument: "ONE_OFF_BILL",
          reason: "Early exit charge (balance)",
        },
      ];
    }
    return [
      {
        amountPaise: earlyExitPaise,
        collectedVia: earlyExitInstrument === "ONE_OFF_BILL" ? collectedVia : null,
        instrument: earlyExitInstrument,
        reason: "Early exit charge",
      },
    ];
  }, [collectedVia, earlyExitInstrument, earlyExitPaise, showsExitCharge, splitDepositPaise]);

  const billedEarlyExitPaise = earlyExitCharges
    .filter((charge) => charge.instrument === "ONE_OFF_BILL")
    .reduce((sum, charge) => sum + charge.amountPaise, 0);
  const earlyExitFromDepositPaise = earlyExitCharges
    .filter((charge) => charge.instrument === "DEPOSIT")
    .reduce((sum, charge) => sum + charge.amountPaise, 0);
  // What the deposit can pay for damage, after the early-exit charge on it.
  const depositForDamagePaise = Math.max(depositBalancePaise - earlyExitFromDepositPaise, 0);
  const damageFromDepositPaise = damageFromDeposit ? damageTotalPaise : 0;
  // A tick or a record that changes the total can outgrow what was agreed, or leave nothing to take.
  useEffect(() => {
    if (damageFromDeposit && (damageTotalPaise <= 0 || damageTotalPaise > depositForDamagePaise)) {
      setDamageFromDeposit(false);
    }
  }, [damageFromDeposit, damageTotalPaise, depositForDamagePaise]);
  const depositDemandPaise = earlyExitFromDepositPaise + damageFromDepositPaise;
  // A charge with no instrument would be silently dropped on submit.
  const earlyExitNeedsInstrument = showsExitCharge && earlyExitPaise > 0 && earlyExitInstrument == null;
  const damageNeedsInstrument = damageTotalPaise > 0 && !damageFromDeposit;
  const overdrawnPaise = Math.max(depositDemandPaise - depositBalancePaise, 0);
  const forfeitConflict = !isDaily && !depositPayable && depositDemandPaise > 0;
  // Cash actually changes hands only when something is billed. A settlement
  // taken entirely from the deposit moves no money at move-out, so there is
  // nothing to photograph and the field would be asking for a fiction.
  const collectsMoney = billedEarlyExitPaise > 0 || otherChargesPaise > 0;

  const blockingMessage = !duesCleared
    ? unpaidBills.length === 1
      ? "Clear the outstanding bill before ending the tenancy."
      : "Clear all outstanding bills before ending the tenancy."
    : earlyExitNeedsInstrument
      ? "Choose how the early exit charge is collected."
      : damageNeedsInstrument
        ? "Choose how the damage charges are collected."
      : forfeitConflict
      ? "A deposit that is not being refunded cannot also be deducted from. Move those charges to a one-off bill."
      : overdrawnPaise > 0
        ? `The deposit is short by ${formatMoneyPaise(overdrawnPaise)}. Move the excess to a one-off bill.`
        : null;

  const toneFill = (tone: "danger" | "info" | "success" | "warning") =>
    tone === "danger"
      ? colors.dangerSoft
      : tone === "success"
        ? colors.successSoft
        : tone === "warning"
          ? colors.warningSoft
          : colors.surfaceSunken;
  const settledCount = (cyclesQuery.data ?? []).filter((cycle) => cycle.status === "PAID").length;
  const allBillsTone = duesCleared ? ("success" as const) : ("danger" as const);
  const statusCards: CarouselCard[] = !tenancy
    ? []
    : [
        ...(showsExitCharge
          ? [
              {
                fill: toneFill("warning"),
                key: "ending-early",
                node: (
                  <ExitInfoPanel
                    message={
                      isEarlyExit
                        ? tenancy.agreementEndDate
                          ? `The agreement runs to ${formatDate(tenancy.agreementEndDate)}.`
                          : "The agreement has a fixed term."
                        : "This stay is open-ended and is ending before notice was served."
                    }
                    title={isEarlyExit ? "Ending before the term" : "Ending without notice"}
                    tone="warning"
                  />
                ),
              },
            ]
          : []),
        {
          fill: toneFill(allBillsTone),
          key: "all-bills",
          node: (
            <ExitInfoPanel
              message={
                duesCleared
                  ? settledCount > 0
                    ? `All ${settledCount} bill${settledCount === 1 ? "" : "s"} on this stay are settled.`
                    : "Nothing is owed on this stay."
                  : blockingMessage ?? "Clear the outstanding bills before ending the tenancy."
              }
              title={
                duesCleared
                  ? "All bills paid"
                  : `${unpaidBills.length} bill${unpaidBills.length === 1 ? "" : "s"} unpaid`
              }
              tone={allBillsTone}
            />
          ),
        },
        ...(blockingMessage && duesCleared
          ? [
              {
                fill: toneFill("warning"),
                key: "action-needed",
                node: <ExitInfoPanel message={blockingMessage} title="Action needed" tone="warning" />,
              },
            ]
          : []),
        {
          fill: toneFill(currentBillTone),
          key: "current-bill",
          node: <ExitInfoPanel message={currentBillMessage} title={currentBillTitle} tone={currentBillTone} />,
        },
      ];

  async function end() {
    // The button is already disabled while anything is blocking, and the reason
    // is stated on screen in the "Action needed" bar — repeating it here would
    // be a second copy of a message the reader is already looking at.
    if (!tenancyId || !tenancy || blockingMessage) {
      return;
    }
    try {
      await endTenancy({
        checklistConfirmed: checklist.filter((_, index) => checked[index]),
        collectedVia: otherChargesPaise > 0 ? collectedVia : null,
        customCharges,
        // Every open record, in one list or the other. The server refuses a set that does not match.
        damages:
          openDamages.length > 0
            ? {
                recordIds: chargedDamage.map((entry) => entry.record.id),
                waivedRecordIds: openDamages.filter((entry) => waivedDamage[entry.record.id]).map((entry) => entry.record.id),
              }
            : null,
        depositPayable: isDaily || !deposit ? null : depositPayable,
        earlyExitCharges,
        // Guarded on `collectsMoney` as well as on the value: someone can
        // attach a proof, then move every charge onto the deposit, and the
        // photo would otherwise be filed against a payment that never happened.
        proofImageUrl: collectsMoney ? proofImageUrl.trim() || null : null,
        tenancyId,
        // The version this screen is showing (2026-09-28). A stay someone else
        // changed since is refused and the screen reloads.
        version: tenancy.version,
      }).unwrap();
      toast.success("Tenancy ended.");
      router.back();
    } catch (error) {
      opErrors.failFromServer(errorMessage(error) || "Could not end the tenancy. Please try again.");
    }
  }

  const loading = tenanciesQuery.isFetching && !tenancy;

  // These are the numbered move-out sections. Early-exit charging is supplementary
  // policy work, and Damage records carries its own title.
  const sections = [
    ...(!isDaily ? (["deposit"] as const) : []),
    "charges" as const,
    "checklist" as const,
  ];
  const stepCount = sections.length;
  const stepOf = (name: (typeof sections)[number]) => sections.indexOf(name) + 1;

  const loadFailed = loadFailure(tenanciesQuery, roomsQuery, policiesQuery, depositQuery, cyclesQuery, methodsQuery, damageRecordsQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      {/* No pull-to-refresh (user, 2026-10-18): at the top of the page it took
          a downward swipe on the status carousel, so the cards would not move
          until the page was scrolled. */}
      <ScreenScrollView safeAreaEdges={["top"]} refreshable={false} contentContainerStyle={{ paddingBottom: PINNED_FOOTER_CLEARANCE + spacing.lg, paddingTop: spacing.xs }}>
        <ScreenHeader
          title="End"
          italicTail="tenancy."
          subtitle={
            tenancy
              ? `Check out ${tenancy.tenantName?.trim() || "the tenant"} and settle up.`
              : "Ending a tenancy."
          }
        />

        {loading ? (
          <OwnerEndTenancySkeleton />
        ) : !tenancy ? (
          <EmptyState
            icon={DoorOpen}
            title="Tenancy unavailable"
            description="This tenancy could not be loaded for the selected property."
          />
        ) : (
          <>
            {/* An open checklist dispute, said first (user, 2026-11-21): what was there at
                move-in is not settled, so no damage can be charged to this tenant yet. */}
            {moveInChecklist?.status === "DISPUTED" || moveInChecklist?.status === "RESOLVED" ? (
              <NoticeBar
                message={moveInChecklist.status === "DISPUTED"
                  ? "The tenant disputed their move-in checklist and it is not resolved. No damage can be recorded against them until it is resolved and accepted."
                  : "The tenant has not accepted the resolved move-in checklist yet. No damage can be recorded against them until they do, or it counts as accepted."}
                title="Move-in checklist disputed"
                tone="danger"
              />
            ) : null}
            {/* Every status and warning for this exit in one sideways carousel
                (user, 2026-10-31), read before scrolling: why the button at the
                bottom will or will not move is all in one place. Ending before
                the term leads when it applies, then the bills. */}
            {/* Who is leaving, from where and when (user, 2026-11-27: the screen redesigned). */}
            <ExitSummaryCard
              checkoutDate={tenancy.checkoutDate}
              isDaily={isDaily}
              rentPaise={isDaily ? tenancy.dailyRatePaise : tenancy.rentAmountPaise}
              referenceCode={tenancy.referenceCode}
              roomNumber={roomsQuery.data?.find((room) => room.id === tenancy.roomId)?.roomNumber ?? null}
              startDate={tenancy.startDate}
              tenantName={tenancy.tenantName?.trim() || "Tenant"}
            />
            <HorizontalCardCarousel cards={statusCards} />

            {showsExitCharge ? (
              <Card>
                <SectionHead art={EndedTenancyArt} title={isEarlyExit ? "Leaving early" : "Leaving without notice"} />
                {/* The "Ending before the term" warning is the top card of the
                    deck at the top of the screen now, not repeated here. */}
                {governingRule ? (
                  <ExitInfoPanel
                    emphasis="message"
                    message={governingRule}
                    onInfo={() => setRuleInfoOpen(true)}
                    title={isEarlyExit ? "Early exit policy" : "Premature exit policy"}
                    tone="info"
                    art={AgreementTermArt}
                  />
                ) : (
                  <ExitInfoPanel
                    message={
                      isEarlyExit
                      ? "No early-exit rule was written into this agreement, so nothing is owed unless you charge it here."
                      : "No premature exit policy is set for this property, so nothing is owed unless you charge it here."
                    }
                    title="No policy configured"
                    tone="info"
                  />
                )}

                <SectionDivider />

                <FormInput
                  keyboardType="number-pad"
                  label="Charge"
                  onChangeText={(text) => {
                    setEarlyExitRupees(text);
                    // The confirmation named a figure. Change the figure and
                    // that agreement no longer covers what would happen, so it
                    // is withdrawn rather than carried over silently.
                    setEarlyExitInstrument(null);
                    setSplitDepositPaise(null);
                  }}
                  placeholder="0"
                  prefix="₹"
                  value={earlyExitRupees}
                />
                {/* <Text style={[type.description, { color: colors.muted }]}>
                  Nothing is calculated automatically, enter what the set rule works out to, or leave it empty to charge nothing.
                </Text> */}
                <InlineInfoText
                  message={"Nothing is calculated automatically, enter what the set rule works out to, or leave it empty to charge nothing."}
                />
                <ExitChoiceRow
                  disabled={earlyExitPaise <= 0}
                  label="Collect charges from"
                  onChange={(next) => {
                    // Selecting an instrument is a decision about someone's
                    // money, so it is confirmed before it sticks rather than
                    // toggled by a stray tap.
                    if (next === "DEPOSIT" && (depositUnavailable || depositCollectionBlocked)) {
                      opErrors.failFromServer(
                        depositCollectionBlocked
                          ? "Mark the deposit refundable before using it for charges."
                          : "There is no deposit to charge against.",
                      );
                      return;
                    }
                    setPendingInstrument(next);
                    setSplitDepositPaise(null);
                    setInstrumentPreviewOpen(true);
                  }}
                  options={INSTRUMENT_OPTIONS.map((option) => ({
                    ...option,
                    disabled: option.value === "DEPOSIT" && depositCollectionBlocked,
                  }))}
                  value={earlyExitInstrument}
                />
                {earlyExitCharges.length === 0 ? (
                  earlyExitPaise <= 0
                        ? <Text style={[type.description, { color: colors.muted }]}>Enter a charge above to choose how it is collected</Text>
                        : <Text style={[type.description, { color: colors.muted }]}>Choose how this charge is collected.</Text>
                ) : (
                  /* Rendered from the same list the payload is built from, so a
                     split charge shows as the two lines it actually becomes
                     rather than as one that quietly means two. */
                  <ChargeLinesBox
                    onRemove={() => {
                      setEarlyExitInstrument(null);
                      setSplitDepositPaise(null);
                    }}
                    removeLabel="Remove this charge"
                  >
                    {earlyExitCharges.map((charge, index) => (
                      <ChargeLine
                        key={`${charge.instrument}-${index}`}
                        label={charge.instrument === "DEPOSIT" ? "From deposit" : "One-off bill"}
                      >
                        <Text selectable style={[type.body, { color: colors.ink, fontSize: 13, lineHeight: 19 }]}>
                          {charge.instrument === "DEPOSIT"
                            ? `${formatMoneyPaise(charge.amountPaise)} comes off the deposit`
                            : `${formatMoneyPaise(charge.amountPaise)} billed, collected by ${
                                COLLECTION_METHODS.find((m) => m.value === charge.collectedVia)?.label ?? "cash"
                              }`}
                        </Text>
                      </ChargeLine>
                    ))}
                  </ChargeLinesBox>
                )}
              </Card>
            ) : null}

            {!isDaily ? (
              <Card>
                <SectionHead art={DepositArt} step={`Step ${stepOf("deposit")} of ${stepCount}`} title="Deposit" />
                {!deposit ? (
                  <ExitInfoPanel
                    message="This tenancy has no deposit account, so there is nothing to settle."
                    title="No deposit account"
                    tone="info"
                    art={DepositArt}
                  />
                ) : (
                  <>
                    {/* The balance as a tile of its own, the deductions read down under it
                        to what remains (user, 2026-11-27). The remainder is what the
                        refund question below is asked of. */}
                    <DepositBalanceTile
                      balancePaise={depositBalancePaise}
                      damagePaise={damageFromDepositPaise}
                      earlyExitPaise={earlyExitInstrument === "DEPOSIT" ? earlyExitPaise : 0}
                    />

                    <SectionDivider />

                    <DepositRefundChoice
                      onChange={(value) => {
                        const refundable = value === "REFUND";
                        // A Damage bill already holds deposit money, and only moving it back undoes that.
                        if (!refundable && damageBills.some((bill) => depositOnBill(bill) > 0)) {
                          opErrors.failFromServer("A Damage bill has charged this deposit. Use Move all to the bill first.");
                          return;
                        }
                        setDepositPayable(refundable);
                        if (!refundable) {
                          setEarlyExitInstrument((current) => current === "DEPOSIT" ? null : current);
                          setDamageFromDeposit(false);
                          setPendingInstrument(null);
                          setSplitDepositPaise(null);
                          setInstrumentPreviewOpen(false);
                        }
                      }}
                      value={depositPayable ? "REFUND" : "FORFEIT"}
                    />
                    <DepositSettleNotice
                      refundable={depositPayable}
                      returnPaise={Math.max(depositBalancePaise - depositDemandPaise, 0)}
                    />

                    {canManageDeposits ? (
                      <ActionButton
                        icon={Wallet}
                        label="Open deposit manager"
                        onPress={() => setDepositSheetOpen(true)}
                        variant="gradient"
                      />
                    ) : null}
                  </>
                )}
              </Card>
            ) : null}

            {!isDaily ? (
              <Card>
                <CheckoutDamageRecords
                  billed={billedDamagesOf(damageRecordsQuery.data, tenancyId, damageBills)}
                  onError={opErrors.failFromServer}
                  onToggleWaived={(recordId) => setWaivedDamage((current) => ({ ...current, [recordId]: !current[recordId] }))}
                  open={openDamages}
                  propertyId={propertyId}
                  roomId={tenancy.roomId}
                  tenancyId={tenancyId}
                  waived={waivedDamage}
                />
              </Card>
            ) : null}

            {/* Electricity (user, 2026-11-22): a drafted share joins the dues, or the room is drafted now. */}
            {!isDaily ? (
              <CheckoutElectricityCard onError={opErrors.failFromServer} propertyId={propertyId} tenancyId={tenancyId} />
            ) : null}

            <Card>
              <SectionHead art={UnpaidBillArt} step={`Step ${stepOf("charges")} of ${stepCount}`} title="Exit charges" />
              <CheckoutExitCharges
                balancePaise={depositForDamagePaise}
                bills={damageBills}
                collectedVia={collectedVia}
                collectionOptions={collectionOptions}
                customCharges={customCharges}
                depositBlocked={depositCollectionBlocked}
                fromDeposit={damageFromDeposit}
                onCollectedVia={setCollectedVia}
                onCustomCharges={setCustomCharges}
                onError={opErrors.failFromServer}
                onFromDeposit={setDamageFromDeposit}
                open={openDamages}
                propertyId={propertyId}
                tenancyId={tenancyId}
                waived={waivedDamage}
              />
            </Card>

            {/* Unnumbered, like the checklist below it — the numbered steps are
                the decisions that move money, and this only records one that
                has already been made. */}
            {collectsMoney ? (
              <Card>
                <SectionHead art={PaidBillArt} title="Collection proof" />
                <Text style={[type.description, { color: colors.muted }]}>
                  Attach a photo of the payment you collect at move-out.
                </Text>
                <SingleImageField
                  attachedLabel="Proof attached"
                  label="Photo (optional)"
                  onChange={setProofImageUrl}
                  target="PAYMENT_PROOF"
                  url={proofImageUrl}
                />
              </Card>
            ) : null}

            <Card>
              <SectionHead
                art={MoveOutChecklistArt}
                step={`Step ${stepOf("checklist")} of ${stepCount}`}
                title="Move-out checklist"
              />
              {checklist.length === 0 ? (
                <Text style={[type.description, { color: colors.muted }]}>
                  No checklist configured for this property. Add items under exit policies.
                </Text>
              ) : (
                <View style={{ gap: spacing.xs }}>
                  {checklist.map((item, index) => (
                    <CheckRow
                      key={`${item}-${index}`}
                      checked={Boolean(checked[index])}
                      label={item}
                      onToggle={() => setChecked((current) => ({ ...current, [index]: !current[index] }))}
                    />
                  ))}
                  <InlineInfoText message="Recorded as your assessment. It does not hold up the exit and can be skipped for now." />
                </View>
              )}
            </Card>
          </>
        )}
      </ScreenScrollView>

      {tenancy ? (
        <PinnedFooter>
          <ActionButton
            disabled={endState.isLoading || Boolean(blockingMessage)}
            // The logout mark every End tenancy button carries (user, 2026-10-28).
            icon={LogOut}
            label={endState.isLoading ? "Ending..." : "End tenancy"}
            onPress={() => setConfirmEndOpen(true)}
            variant="dangerFilled"
          />
        </PinnedFooter>
      ) : null}

      {confirmEndOpen && tenancy ? (
        <EndTenancyConfirm
          billedPaise={billedEarlyExitPaise + otherChargesPaise}
          depositHeldPaise={depositBalancePaise}
          depositPayable={depositPayable}
          fromDepositPaise={depositDemandPaise}
          hasDeposit={!isDaily && deposit != null}
          onCancel={() => setConfirmEndOpen(false)}
          onConfirm={() => {
            setConfirmEndOpen(false);
            void end();
          }}
          roomNumber={roomsQuery.data?.find((room) => room.id === tenancy.roomId)?.roomNumber ?? null}
          tenantName={tenancy.tenantName?.trim() || "This tenant"}
          waivedPaise={openDamages.reduce((sum, entry) => sum + (waivedDamage[entry.record.id] ? entry.amountPaise : 0), 0)}
        />
      ) : null}

      {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}

      {instrumentPreviewOpen && pendingInstrument === "DEPOSIT" ? (
        <DepositDeductionSheet
          balancePaise={depositBalancePaise}
          chargePaise={earlyExitPaise}
          onCancel={() => {
            setInstrumentPreviewOpen(false);
            setPendingInstrument(null);
          }}
          onContinue={() => setInstrumentPreviewOpen(false)}
          onSplit={(fromDepositPaise) => {
            setSplitDepositPaise(fromDepositPaise);
            setInstrumentPreviewOpen(false);
          }}
        />
      ) : null}

      {instrumentPreviewOpen && pendingInstrument === "ONE_OFF_BILL" ? (
        <BillPreviewSheet
          amountPaise={earlyExitPaise}
          method={collectedVia}
          onCancel={() => {
            setInstrumentPreviewOpen(false);
            setPendingInstrument(null);
          }}
          onChangeMethod={setCollectedVia}
          options={collectionOptions}
          onContinue={() => setInstrumentPreviewOpen(false)}
          tenantName={tenancy?.tenantName?.trim() || "the tenant"}
        />
      ) : null}

      {pendingInstrument === "DEPOSIT" && !instrumentPreviewOpen ? (
        <ConfirmDialog
          bullets={
            splitDepositPaise != null
              ? [
                  `${formatMoneyPaise(splitDepositPaise)} comes off the deposit, leaving ${formatMoneyPaise(0)}.`,
                  `${formatMoneyPaise(earlyExitPaise - splitDepositPaise)} is billed and recorded paid — collect it at move-out.`,
                ]
              : [
                  `${formatMoneyPaise(earlyExitPaise)} comes off the deposit when the tenancy ends.`,
                  `${formatMoneyPaise(Math.max(depositBalancePaise - earlyExitPaise, 0))} would remain before any damage charges.`,
                ]
          }
          confirmLabel={splitDepositPaise != null ? "Split charge" : "Deduct"}
          footnote="Nothing moves until you end the tenancy."
          message={
            splitDepositPaise != null
              ? "The charge is larger than the deposit, so it is split across both."
              : "The early exit charge will be taken from this tenant's deposit."
          }
          onCancel={() => {
            setPendingInstrument(null);
            setSplitDepositPaise(null);
          }}
          onConfirm={() => {
            setEarlyExitInstrument("DEPOSIT");
            setPendingInstrument(null);
          }}
          title={splitDepositPaise != null ? "Split this charge?" : "Deduct from deposit?"}
        />
      ) : null}

      {pendingInstrument === "ONE_OFF_BILL" && !instrumentPreviewOpen ? (
        <ConfirmDialog
          bullets={[
            `A one-off bill of ${formatMoneyPaise(earlyExitPaise)} is raised against this tenancy.`,
            "It is recorded as paid, because the money is collected at move-out.",
          ]}
          confirmLabel="Create bill"
          footnote="Nothing is created until you end the tenancy."
          message="The early exit charge will be billed instead of taken from the deposit."
          onCancel={() => setPendingInstrument(null)}
          onConfirm={() => {
            setEarlyExitInstrument("ONE_OFF_BILL");
            setPendingInstrument(null);
          }}
          title="Create a one-off bill?"
        />
      ) : null}

      {ruleInfoOpen ? (
        <InfoModal onClose={() => setRuleInfoOpen(false)} title="How it works">
          <Text style={[type.modalDescription, { color: colors.muted }]}>{
            isEarlyExit
              ? "This is the rule as accepted with the tenant when the agreement was signed. It may differ from any later changes to your agreement settings, which apply only to agreements issued after them."
              : "This is the property's current premature exit policy, shown in open-ended agreements."
          }</Text>
          <Text style={[type.modalDescription, { color: colors.muted }]}>Please act according to the agreement rule.</Text>
        </InfoModal>
      ) : null}

      {depositSheetOpen && deposit ? (
        <DepositSheet
          deposit={deposit}
          onClose={() => setDepositSheetOpen(false)}
          tenancyId={deposit.tenancyId}
        />
      ) : null}
    </View>
  );
}

/**
 * How one charge is collected, as the lines it becomes: one box, a rule between
 * the deposit line and the bill line, and ONE Remove for the whole charge
 * (user, 2026-09-28). A Remove on the first line only read as removing that line.
 */
function ChargeLinesBox({
  children,
  onRemove,
  removeLabel,
}: {
  children: ReactNode;
  onRemove: () => void;
  removeLabel: string;
}) {
  const { colors, fonts } = useTheme();
  const lines = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: 12,
        paddingVertical: spacing.xs,
      }}
    >
      <View style={{ flex: 1 }}>
        {lines.map((line, index) => (
          <View
            key={index}
            style={{
              borderTopColor: colors.border,
              borderTopWidth: index === 0 ? 0 : 1,
              paddingTop: index === 0 ? 0 : spacing.xs,
              paddingBottom: index === lines.length - 1 ? 0 : spacing.xs,
            }}
          >
            {line}
          </View>
        ))}
      </View>
      {/* A red button, not a red word (user, 2026-09-28). */}
      <AnimatedPressable
        accessibilityLabel={removeLabel}
        accessibilityRole="button"
        hitSlop={6}
        onPress={onRemove}
        style={{
          backgroundColor: colors.danger,
          borderCurve: "continuous",
          borderRadius: radii.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs + 2,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12.5 }}>Remove</Text>
      </AnimatedPressable>
    </View>
  );
}

function ChargeLine({ children, label }: { children: ReactNode; label: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[type.eyebrow, { color: colors.kicker }]}>{label}</Text>
      {children}
    </View>
  );
}

/** A billed exit charge is settled on the spot, so its line says so in green. */
function RecordedPaidPill() {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ backgroundColor: colors.successSoft, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 }}>
      <Text style={{ color: colors.successText, fontFamily: fonts.sansBold, fontSize: 11.5 }}>Recorded paid</Text>
    </View>
  );
}

/**
 * What the early-exit charge does to the deposit, before it is agreed to.
 *
 * <p>Shown as its own step rather than folded into the confirmation, because
 * the number that matters — what is left afterwards — is the one the actor is
 * about to answer a payability question about.
 */
function DepositDeductionSheet({
  balancePaise,
  chargePaise,
  label = "Early exit charge",
  onCancel,
  onContinue,
  onSplit,
}: {
  balancePaise: number;
  chargePaise: number;
  label?: string;
  onCancel: () => void;
  onContinue: () => void;
  /** Take what the deposit covers and bill the rest. Null where no split applies. */
  onSplit: ((fromDepositPaise: number) => void) | null;
}) {
  const { colors, fonts, type } = useTheme();
  const remaining = balancePaise - chargePaise;
  const short = remaining < 0;
  const shortfall = Math.abs(remaining);

  return (
    <SheetShell animated onClose={onCancel} title="Deduct from deposit">
      <Row label="Deposit held" value={formatMoneyPaise(balancePaise)} />
      <Row label={label} value={`− ${formatMoneyPaise(chargePaise)}`} />
      <View style={{ backgroundColor: colors.border, height: 1 }} />
      <Row
        label={short ? "Short by" : "Remaining"}
        strong
        tone={short ? colors.danger : colors.ink}
        value={formatMoneyPaise(shortfall)}
      />

      {short ? (
        <>
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            <AlertTriangle color="#FFFFFF" fill={colors.danger} size={17} strokeWidth={2.2} />
            <Text style={[type.caption, { color: colors.danger, flex: 1, lineHeight: 18 }]}>
              The deposit does not cover this charge on its own.
            </Text>
          </View>
          {/* Splitting keeps the deposit doing the work it can, instead of
              forcing an all-or-nothing choice that makes the actor round the
              figure or abandon the deposit entirely. */}
          <View style={{ borderColor: colors.borderStrong, borderWidth: 1, gap: spacing.xs, padding: spacing.md }}>
            {/* A grey pill, centred, in black at the heaviest weight: the
                heading of the way out, so it reads before the figures. */}
            <View
              style={{
                alignSelf: "center",
                backgroundColor: colors.neutralSoft,
                borderRadius: 999,
                marginBottom: spacing.xxs,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xxs + 2,
              }}
            >
              <Text style={[type.eyebrow, { color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13, letterSpacing: 1.6 }]}>
                Split it
              </Text>
            </View>
            <Row label="From deposit" value={formatMoneyPaise(balancePaise)} />
            <Row label="Collected as a bill" value={formatMoneyPaise(shortfall)} />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Cancel" onPress={onCancel} variant="secondary" />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                disabled={onSplit == null}
                label={onSplit == null ? "Not enough deposit" : "Split charge"}
                onPress={() => onSplit?.(balancePaise)}
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <Text style={[type.modalDescription, { color: colors.muted }]}>
            Damage charges below are taken from what is left.
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Cancel" onPress={onCancel} variant="secondary" />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton label="Continue" onPress={onContinue} />
            </View>
          </View>
        </>
      )}
    </SheetShell>
  );
}

/**
 * The Deposit manager's account view, with its Add and Deduct (2026-09-28), so
 * a deposit can be corrected without leaving the exit. The balance on this
 * screen refetches after a correction: both read the same cached account.
 */
function DepositSheet({
  deposit,
  onClose,
  tenancyId,
}: {
  deposit: DepositAccount;
  onClose: () => void;
  tenancyId: string;
}) {
  const [correctionMode, setCorrectionMode] = useState<CorrectionMode | null>(null);
  const [addCorrection, addState] = useAddDepositCorrectionMutation();
  const [deductCorrection, deductState] = useDeductDepositCorrectionMutation();

  async function submitCorrection(amountPaise: number, reason: string) {
    const payload = { amountPaise, reason, tenancyId, version: deposit.version };
    if (correctionMode === "add") {
      await addCorrection(payload).unwrap();
    } else {
      await deductCorrection(payload).unwrap();
    }
    setCorrectionMode(null);
  }

  return (
    <SheetShell animated onClose={onClose} title="Deposit account">
      <DepositAccountDetail
        busy={addState.isLoading || deductState.isLoading}
        canManage
        deposit={deposit}
        onAdd={() => setCorrectionMode("add")}
        onDeduct={() => setCorrectionMode("deduct")}
      />
      {correctionMode ? (
        <DepositCorrectionModal
          balancePaise={deposit.currentBalancePaise}
          mode={correctionMode}
          onCancel={() => setCorrectionMode(null)}
          onSubmit={submitCorrection}
        />
      ) : null}
    </SheetShell>
  );
}

/**
 * What raising a one-off bill will produce, before it is agreed to.
 *
 * <p>The deposit path shows its arithmetic, so this one does too. A charge is
 * the same decision either way and should not feel lighter because it happens
 * to leave the deposit alone.
 */
function BillPreviewSheet({
  amountPaise,
  existingBillPaise = 0,
  method,
  onCancel,
  onChangeMethod,
  onContinue,
  options,
  reason = "Early exit charge",
  tenantName,
}: {
  amountPaise: number;
  /** Already going onto this exit's bill, so this charge joins it. */
  existingBillPaise?: number;
  method: ExitCollectionMethod;
  onCancel: () => void;
  onChangeMethod: (method: ExitCollectionMethod) => void;
  onContinue: () => void;
  /** The ways the property takes money. */
  options: { label: string; value: ExitCollectionMethod }[];
  reason?: string;
  tenantName: string;
}) {
  const { colors } = useTheme();

  return (
    <SheetShell animated onClose={onCancel} title="One-off bill">
      <Row label="Billed to" value={tenantName} />
      <Row label="Reason" value={reason} />
      <View style={{ backgroundColor: colors.border, height: 1 }} />
      {existingBillPaise > 0 ? (
        <>
          <Row label="Already on this bill" value={formatMoneyPaise(existingBillPaise)} />
          <Row label="This charge" value={`+ ${formatMoneyPaise(amountPaise)}`} />
          <View style={{ backgroundColor: colors.border, height: 1 }} />
          <Row label="Bill total" strong value={formatMoneyPaise(existingBillPaise + amountPaise)} />
        </>
      ) : (
        <Row label="Amount" strong value={formatMoneyPaise(amountPaise)} />
      )}

      {/* The same single-choice payment picker as Billing's Mark paid flow. */}
      <SingleOptionPicker<ExitCollectionMethod>
        centered
        emptyLabel="Select how it was paid"
        label="Payment method"
        onChange={onChangeMethod}
        optionIcon={(value) => <PaymentMethodIcon method={value} />}
        options={options}
        required
        showIcon={false}
        title="Payment method"
        value={method}
      />

      <NoticeBar
        message="This bill is recorded as already paid. Collect the money from the tenant during the exit — nothing will chase it afterwards."
        title="Collect this manually"
        tone="warning"
      />

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <ActionButton label="Cancel" onPress={onCancel} variant="secondary" />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton label="Continue" onPress={onContinue} />
        </View>
      </View>
    </SheetShell>
  );
}

function Row({
  label,
  strong,
  tone,
  value,
}: {
  label: string;
  strong?: boolean;
  tone?: string;
  value: string;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={[type.body, { color: colors.muted, fontSize: 13, lineHeight: 19 }]}>
        {label}
      </Text>
      <Text
        selectable
        style={[strong ? type.bodyStrong : type.body, { color: tone ?? colors.ink, fontSize: 13, lineHeight: 19 }]}
      >
        {value}
      </Text>
    </View>
  );
}

function SectionDivider() {
  const { colors } = useTheme();
  return <View style={{ borderBottomColor: colors.border, borderBottomWidth: 1 }} />;
}

function InlineInfoText({ message }: { message: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.xs }}>
      <View
        style={{
          alignItems: "center",
          backgroundColor: colors.surfaceSunken,
          borderRadius: 999,
          height: 18,
          justifyContent: "center",
          width: 18,
        }}
      >
        <Info color={colors.muted} size={11} strokeWidth={2.4} />
      </View>
      <Text style={[type.description, { color: colors.muted, flex: 1 }]}>
        {message}
      </Text>
    </View>
  );
}

/**
 * A status or policy panel (redesigned 2026-11-27): the tone's own colour art on
 * a soft tint, title over message. Info sits on the sunken grey, never pale blue.
 */
function ExitInfoPanel({
  art,
  emphasis = "title",
  message,
  onInfo,
  onTrailingInfo,
  trailingInfoLabel = "More information",
  title,
  tone,
}: {
  art?: ComponentType<{ size?: number }>;
  emphasis?: "message" | "title";
  message: string;
  onInfo?: () => void;
  onTrailingInfo?: () => void;
  trailingInfoLabel?: string;
  title: string;
  tone: "danger" | "info" | "success" | "warning";
}) {
  const { colors, fonts, type } = useTheme();
  const PanelArt: ComponentType<{ size?: number }> = art
    ?? (tone === "danger" ? OverdueBillArt : tone === "success" ? PaidBillArt : tone === "warning" ? UrgentArt : AgreementTermArt);
  const panelBackground = tone === "danger"
    ? colors.dangerSoft
    : tone === "success"
      ? colors.successSoft
      : tone === "warning"
        ? colors.warningSoft
        : colors.surfaceSunken;
  const titleColor = tone === "danger" ? colors.danger : tone === "success" ? colors.successText : tone === "warning" ? colors.warningText : colors.ink;
  const badge = <PanelArt size={34} />;
  return (
    <View
      style={{
        alignItems: "flex-start",
        backgroundColor: panelBackground,
        borderColor: tone === "info" ? colors.border : "transparent",
        borderCurve: "continuous",
        borderRadius: 14,
        borderWidth: tone === "info" ? 1 : 0,
        flexDirection: "row",
        gap: spacing.sm,
        padding: 12,
      }}
    >
      {onInfo ? (
        <AnimatedPressable accessibilityLabel="About this policy" accessibilityRole="button" hitSlop={10} onPress={onInfo}>
          {badge}
        </AnimatedPressable>
      ) : badge}
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        {emphasis === "message" ? (
          <>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.5 }}>{title.toUpperCase()}</Text>
            <Text selectable style={[type.bodyStrong, { color: colors.ink, fontSize: 15, lineHeight: 21 }]}>{message}</Text>
          </>
        ) : (
          <>
            <Text style={{ color: titleColor, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20 }}>{title}</Text>
            <Text selectable style={[type.body, { color: colors.inkSoft, fontSize: 13, lineHeight: 19 }]}>{message}</Text>
          </>
        )}
      </View>
      {onTrailingInfo ? (
        <AnimatedPressable
          accessibilityLabel={trailingInfoLabel}
          accessibilityRole="button"
          hitSlop={10}
          onPress={onTrailingInfo}
          style={{ alignItems: "center", alignSelf: "flex-start", borderColor: colors.border, borderRadius: 999, borderWidth: 1, height: 28, justifyContent: "center", width: 28 }}
        >
          <CircleHelp color={colors.muted} size={16} strokeWidth={2.2} />
        </AnimatedPressable>
      ) : null}
    </View>
  );
}

function ExitChoiceRow<T extends string>({
  disabled,
  label,
  onChange,
  options,
  value,
}: {
  disabled?: boolean;
  label: string;
  onChange: (value: T) => void;
  options: readonly { disabled?: boolean; label: string; value: T }[];
  value: T | null;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[type.label, { color: disabled ? colors.kicker : colors.muted }]}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        {options.map((option) => {
          const selected = option.value === value;
          const optionDisabled = Boolean(disabled || option.disabled);
          return (
            <AnimatedPressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: optionDisabled }}
              disabled={optionDisabled}
              key={option.value}
              onPress={() => onChange(option.value)}
              style={{
                alignItems: "center",
                // The pick wears a blue border, not a pale blue fill (2026-11-27).
                backgroundColor: colors.surface,
                borderColor: selected ? colors.primary : colors.border,
                borderCurve: "continuous",
                borderRadius: 14,
                borderWidth: selected ? 1.5 : 1,
                flex: 1,
                flexDirection: "row",
                gap: spacing.xs,
                minHeight: 50,
                opacity: optionDisabled ? 0.45 : 1,
                paddingHorizontal: spacing.sm,
              }}
            >
              <View
                style={{
                  alignItems: "center",
                  borderColor: selected ? colors.primary : colors.borderStrong,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  height: 20,
                  justifyContent: "center",
                  width: 20,
                }}
              >
                {selected ? (
                  <View style={{ backgroundColor: colors.primary, borderRadius: 999, height: 10, width: 10 }} />
                ) : null}
              </View>
              <FitText
                numberOfLines={2}
                style={[
                  type.bodyStrong,
                  { color: optionDisabled ? colors.kicker : colors.ink, flex: 1, fontSize: 13, lineHeight: 18 },
                ]}
              >
                {option.label}
              </FitText>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A section's head (2026-11-27): its colour art, the title, the step it is, and
 * a rule the full width of the card under it.
 */
function SectionHead({
  accessory,
  art: Art,
  step,
  title,
}: {
  accessory?: ReactNode;
  art: ComponentType<LucideProps> | ComponentType<{ size?: number }>;
  step?: string;
  title: string;
}) {
  const { colors, fonts } = useTheme();
  const ArtMark = Art as ComponentType<{ size?: number }>;
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <ArtMark size={30} />
        <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.display, fontSize: 19 }}>{title}</FitText>
        {accessory}
        {step ? <CountChip label={step} /> : null}
      </View>
      <View style={{ backgroundColor: colors.border, height: 1, marginHorizontal: -spacing.lg }} />
    </View>
  );
}

function CountChip({ label }: { label: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ backgroundColor: colors.neutralSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text numberOfLines={1} style={{ color: colors.neutralText, fontFamily: fonts.sansBold, fontSize: 11.5 }}>{label}</Text>
    </View>
  );
}

/** Who is leaving: their initials, name, code and room, then moved in, checkout and rent. */
function ExitSummaryCard({
  checkoutDate,
  isDaily,
  referenceCode,
  rentPaise,
  roomNumber,
  startDate,
  tenantName,
}: {
  checkoutDate: string | null;
  isDaily: boolean;
  referenceCode: string;
  rentPaise: number | null;
  roomNumber: string | null;
  startDate: string;
  tenantName: string;
}) {
  const { colors, fonts, type } = useTheme();
  return (
    <Card style={{ gap: spacing.md, padding: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
        <InitialsAvatar name={tenantName} size={48} tone="manager" />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>{cardName(tenantName)}</FitText>
          <Text numberOfLines={1} style={[type.caption, { color: colors.muted }]}>
            {referenceCode}{roomNumber ? ` · Room ${roomNumber}` : ""}
          </Text>
        </View>
      </View>
      <View style={{ backgroundColor: colors.border, height: 1, marginHorizontal: -spacing.md }} />
      <View style={{ flexDirection: "row" }}>
        <SummaryFact label="Moved in" value={formatDate(startDate)} />
        <View style={{ backgroundColor: colors.border, marginHorizontal: spacing.sm, width: 1 }} />
        <SummaryFact label="Checkout" value={checkoutDate ? formatDate(checkoutDate) : "Not set"} />
        <View style={{ backgroundColor: colors.border, marginHorizontal: spacing.sm, width: 1 }} />
        <SummaryFact label={isDaily ? "Daily rate" : "Rent"} value={rentPaise != null ? formatMoneyPaise(rentPaise) : "–"} />
      </View>
    </Card>
  );
}

function SummaryFact({ label, value }: { label: string; value: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
      <Text style={[type.caption, { color: colors.muted }]}>{label}</Text>
      <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{value}</FitText>
    </View>
  );
}

/** The deposit held, then what comes off it, down to what remains. */
function DepositBalanceTile({ balancePaise, damagePaise, earlyExitPaise }: { balancePaise: number; damagePaise: number; earlyExitPaise: number }) {
  const { colors, fonts, type } = useTheme();
  const deducted = earlyExitPaise + damagePaise;
  return (
    <View style={{ borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, gap: spacing.sm, padding: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.caption, { color: colors.muted }]}>Deposit held</Text>
          <Text selectable style={[type.metric, { color: colors.ink, fontSize: 24, lineHeight: 29 }]}>{formatMoneyPaise(balancePaise)}</Text>
        </View>
        <DepositSafeArt size={40} />
      </View>
      {deducted > 0 ? (
        <>
          <View style={{ borderColor: colors.border, borderStyle: "dashed", borderTopWidth: 1 }} />
          {earlyExitPaise > 0 ? <Row label="Early exit charge" tone={colors.danger} value={`− ${formatMoneyPaise(earlyExitPaise)}`} /> : null}
          {damagePaise > 0 ? <Row label="Damage charges" tone={colors.danger} value={`− ${formatMoneyPaise(damagePaise)}`} /> : null}
          <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>Remaining</Text>
            <Text selectable style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{formatMoneyPaise(Math.max(balancePaise - deducted, 0))}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** The deposit's art, at the size a section head or panel asks for. */
function DepositArt({ size = 30 }: { size?: number }) {
  return <RupeeSackArt size={size} />;
}

/** The deposit (user, 2026-11-27): a gold sack with the rupee on it, as on the listing. */
function RupeeSackArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 64 64" width={size}>
      <Path d="M23 22C12 30 6 40 6 48c0 9 9 13 26 13s26-4 26-13c0-8-6-18-17-26Z" fill="#D4952F" />
      <Path d="M23 22C14 30 10 39 10 46c0 7 6 11 14 12-6-3-8-8-6-15 2-8 7-15 11-21Z" fill="#E8B04E" />
      <Path d="M23 21h18l4.5-10c1-2.2-1.2-4.2-3.4-3.2L38.6 9.6l-3.4-3.4a2.6 2.6 0 0 0-3.6 0L28.4 9.4 24.9 7.8c-2.2-1-4.4 1-3.4 3.2Z" fill="#D4952F" />
      <Rect fill="#8E5A1E" height={6} rx={3} width={24} x={20} y={19} />
      <Path d="M25 35h14M25 40h14M28 35c7 0 7 10-.5 10l9 8" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.2} />
    </Svg>
  );
}

/**
 * Refundable or not (user, 2026-11-27): two tiles, the pick ticked in a green
 * checkbox with a green border.
 */
function DepositRefundChoice({ onChange, value }: { onChange: (value: "FORFEIT" | "REFUND") => void; value: "FORFEIT" | "REFUND" }) {
  const { colors, fonts, type } = useTheme();
  const options = [
    { label: "Refundable", value: "REFUND" as const },
    { label: "Not refundable", value: "FORFEIT" as const },
  ];
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[type.label, { color: colors.muted }]}>Settle remaining deposit as</Text>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <AnimatedPressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => onChange(option.value)}
              style={{
                alignItems: "center",
                backgroundColor: colors.surface,
                borderColor: selected ? colors.successText : colors.border,
                borderCurve: "continuous",
                borderRadius: radii.card,
                borderWidth: selected ? 1.5 : 1,
                flex: 1,
                flexDirection: "row",
                gap: spacing.sm,
                minHeight: 50,
                paddingHorizontal: spacing.sm,
              }}
            >
              <View
                style={{
                  alignItems: "center",
                  backgroundColor: selected ? colors.successText : colors.surface,
                  borderColor: selected ? colors.successText : colors.borderStrong,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  height: 22,
                  justifyContent: "center",
                  width: 22,
                }}
              >
                {selected ? <Check color="#FFFFFF" size={14} strokeWidth={3} /> : null}
              </View>
              <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>{option.label}</FitText>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * What settling the deposit means for the tenant (user, 2026-11-27): a card of
 * its own, its art and the figure on an amber head, the duty under it.
 */
function DepositSettleNotice({ refundable, returnPaise }: { refundable: boolean; returnPaise: number }) {
  const { colors, fonts, type } = useTheme();
  const owed = refundable && returnPaise > 0;
  const title = !refundable ? "Deposit not refundable" : owed ? "Refund the tenant" : "Nothing left to return";
  const detail = !refundable
    ? "Nothing is returned to the tenant when you settle the deposit. A deposit you retain cannot also be used to cover charges."
    : owed
      ? "Return this when you settle the deposit. Transferring the funds to the tenant is solely your responsibility."
      : "No amount remains after deposit deductions. If any funds are owed to the tenant, transferring them is solely your responsibility.";
  return (
    <View style={{ borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, overflow: "hidden" }}>
      <View style={{ alignItems: "center", backgroundColor: colors.warningSoft, flexDirection: "row", gap: spacing.sm, padding: 12 }}>
        {refundable ? <RefundNoteArt size={42} /> : <DepositKeptArt size={42} />}
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text style={{ color: colors.warningText, fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.5 }}>{title.toUpperCase()}</Text>
          {owed ? (
            <Text selectable style={[type.metric, { color: colors.ink, fontSize: 22, lineHeight: 27 }]}>{formatMoneyPaise(returnPaise)}</Text>
          ) : (
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20 }}>{refundable ? "Nothing to return" : "Kept by you"}</Text>
          )}
        </View>
      </View>
      <Text selectable style={[type.body, { color: colors.inkSoft, fontSize: 13, lineHeight: 19, padding: 12 }]}>{detail}</Text>
    </View>
  );
}

/** A blue banknote with the rupee, and an amber badge with the arrow back to the tenant. */
function RefundNoteArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 64 64" width={size}>
      <Rect fill="#2F6CD9" height={32} rx={6} width={48} x={4} y={12} />
      <Rect fill="#DCE8FF" height={24} rx={4} width={40} x={8} y={16} />
      <Circle cx={28} cy={28} fill="#2F6CD9" r={8.5} />
      <Path d="M24.4 23.6h7.2M24.4 26.6h7.2M25.8 23.6c4.2 0 4.2 6-.2 6l4.8 4.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} />
      <Circle cx={13} cy={28} fill="#9DB9EA" r={2.2} />
      <Circle cx={43} cy={28} fill="#9DB9EA" r={2.2} />
      <Circle cx={48} cy={48} fill="#F5A524" r={13} stroke="#FFFFFF" strokeWidth={2.4} />
      <Path d="M54 48H42.6M47.4 42.8 42.2 48l5.2 5.2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
    </Svg>
  );
}

/** The grey deposit safe with a red padlock badge: the deposit stays with you. */
function DepositKeptArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 64 64" width={size}>
      <Rect fill="#5E6678" height={44} rx={7} width={46} x={4} y={6} />
      <Rect fill="#8B93A5" height={36} rx={5} width={38} x={8} y={10} />
      <Circle cx={27} cy={28} fill="#5E6678" r={10} />
      <Circle cx={27} cy={28} fill="#C3C9D6" r={6.6} />
      <Circle cx={27} cy={28} fill="#3B4252" r={2.2} />
      <Rect fill="#3B4252" height={11} rx={2} width={4} x={40} y={22.5} />
      <Circle cx={48} cy={48} fill="#E5484D" r={13} stroke="#FFFFFF" strokeWidth={2.4} />
      <Path d="M44 46v-3a4 4 0 0 1 8 0v3" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.4} />
      <Rect fill="#FFFFFF" height={8.5} rx={2} width={12} x={42} y={45.5} />
      <Circle cx={48} cy={49.6} fill="#E5484D" r={1.4} />
    </Svg>
  );
}

/** One checklist item as a row of its own, ticked in blue (2026-11-27). */
function CheckRow({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: checked ? colors.primary : colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: checked ? 1.5 : 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 2,
      }}
    >
      <View
        style={{
          alignItems: "center",
          backgroundColor: checked ? colors.primary : "transparent",
          borderColor: checked ? colors.primary : colors.borderStrong,
          borderCurve: "continuous",
          borderRadius: 7,
          borderWidth: 1.5,
          height: 22,
          justifyContent: "center",
          width: 22,
        }}
      >
        {checked ? <Check color="#FFFFFF" size={14} strokeWidth={3} /> : null}
      </View>
      <Text style={{ color: colors.ink, flex: 1, fontFamily: checked ? fonts.sansBold : fonts.sansMedium, fontSize: 14 }}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
import { CircleHelp } from "lucide-react-native";
import { InfoModal } from "@/components/info-modal";
import { FitText } from "@/components/fit-text";
