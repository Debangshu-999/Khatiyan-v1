import { useRef, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { AppSwitch } from "@/components/app-switch";
import { ChevronRight, Info, LockKeyhole } from "lucide-react-native";
import { AnimatedPressable } from "@/components/animated-pressable";
import { BillingCyclesArt } from "@/components/control-art";
import { PinnedFooter, PINNED_FOOTER_CLEARANCE } from "@/components/pinned-footer";

import { LoadFailed } from "@/components/load-failed";
import { AlertModal } from "@/components/alert-modal";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { OwnerPaymentDetailsSkeleton } from "@/components/skeletons/owner";
import { useToast } from "@/components/toast";
import { PaymentMethodBand, PaymentMethodIcon } from "@/features/billing/payment-method-toggle";
import { BankDetailsFields, IFSC_PATTERN, UpiDetailsFields } from "@/features/billing/payout-fields";
import { billPaymentFields, bookingPaymentDraft, bookingPaymentDirty, bookingPaymentErrors, bookingPaymentPayload, type BookingPaymentErrors } from "@/features/booking/booking-payment-setup";
import { useBookingProperty } from "@/features/booking/use-booking-property";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { ActionButton, NoticeBar } from "@/features/owner/owner-ui";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useGetPropertyPaymentDetailsQuery, useLookupIfscQuery, useUpdatePropertyPaymentDetailsMutation, type PropertyPaymentDetails } from "@/store/services/payment-intent-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** Payout destinations stay owner-only, even for a manager with booking access. */
export default function OwnerBookingPaymentSetupScreen() {
  const scope = useBookingProperty();
  const { colors } = useTheme();
  const query = useGetPropertyPaymentDetailsQuery(scope.property?.id ?? "", {
    skip: !scope.property || !scope.owner || Boolean(scope.error),
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const details = query.currentData;
  if (scope.property && scope.owner && !scope.error && details) {
    return <BookingPaymentSetupEditor key={scope.property.id} propertyId={scope.property.id} propertyName={scope.property.name}
      details={details} readError={query.isError ? errorMessage(query.error) : null} onReload={() => query.refetch().unwrap()} />;
  }
  const failed = scope.error || (scope.owner && query.isError ? query.error : null);
  const loading = scope.loading || Boolean(scope.property && scope.owner && !details && !query.isError);
  return <ScreenScrollView safeAreaEdges={["top", "bottom"]} surface={colors.surface}>
    <ScreenHeader title="Payment" italicTail="setup." subtitle="Where booking token payments are sent." />
    {loading ? <OwnerPaymentDetailsSkeleton /> : failed ? <LoadFailed error={failed} onReload={() => { if (scope.error) scope.retry(); else void query.refetch(); }} /> : <EmptyState icon={LockKeyhole} title={scope.property ? "Owner only" : "Select a property"}
      description={scope.property ? "Only the property owner can view or change payment details." : "Choose an active property on Home before setting up booking payments."} />}
  </ScreenScrollView>;
}

function BookingPaymentSetupEditor({ propertyId, propertyName, details, readError, onReload }: {
  propertyId: string; propertyName: string; details: PropertyPaymentDetails; readError: string | null;
  onReload: () => Promise<PropertyPaymentDetails>;
}) {
  const { colors, fonts, type } = useTheme();
  const router = useGuardedRouter();
  const toast = useToast();
  const [baseline, setBaseline] = useState(details);
  const [draft, setDraft] = useState(() => bookingPaymentDraft(details));
  const [save, saveState] = useUpdatePropertyPaymentDetailsMutation();
  const busy = useRef(false);
  const form = useFormErrors<keyof BookingPaymentErrors>();
  const changed = details.version > baseline.version;
  const locked = saveState.isLoading || changed || Boolean(readError);
  const displayed = draft.useBilling ? billPaymentFields(baseline) : draft;
  const ifsc = displayed.bank.ifsc.trim();
  const lookup = useLookupIfscQuery(ifsc, { skip: !IFSC_PATTERN.test(ifsc) });
  const ifscMissing = !draft.useBilling && IFSC_PATTERN.test(ifsc) && !lookup.isFetching && lookup.data?.status === "NOT_FOUND";
  const mismatch = !draft.useBilling && draft.bank.confirm.trim().length > 0 && draft.bank.confirm.trim() !== draft.bank.account.trim();
  const dirty = bookingPaymentDirty(baseline, draft);

  async function submit(nextDraft = draft) {
    if (busy.current || locked || !bookingPaymentDirty(baseline, nextDraft)) return false;
    const errors = bookingPaymentErrors(nextDraft, !nextDraft.useBilling && ifscMissing);
    // No scanned QR: said in a dialog, as on Billing's Payment setup (user, 2026-11-22).
    if (!nextDraft.useBilling && (errors.upiQr || errors.upiVpa)) {
      form.failFromServer(nextDraft.upi.upiQrImageUrl
        ? "Upload your UPI QR again. The UPI address is read from it, and this one has not been read yet."
        : "Upload your UPI QR before saving. The UPI address is read from it.");
      return false;
    }
    if (!form.validate(errors)) return false;
    busy.current = true;
    try {
      const saved = await save(bookingPaymentPayload(propertyId, baseline, nextDraft)).unwrap();
      setBaseline(saved);
      setDraft(bookingPaymentDraft(saved));
      toast.success("Booking payment setup saved.");
      return true;
    } catch (caught) {
      form.failFromServer(errorMessage(caught) || "Could not save payment setup. Try again.");
      return false;
    } finally { busy.current = false; }
  }

  async function chooseSource(useBilling: boolean) {
    if (busy.current || locked) return;
    const nextDraft = { ...draft, useBilling };
    setDraft(nextDraft);
    form.clearAll();
    // Inherited details have no save button: choosing them applies the source immediately.
    // Keep an unsaved separate draft when Billing is already the saved source.
    if (useBilling && !baseline.tokenUsesBillDetails && !await submit(nextDraft)) setDraft(draft);
  }

  async function reload() {
    if (busy.current) return;
    try {
      const latest = await onReload();
      setBaseline(latest); setDraft(bookingPaymentDraft(latest)); form.clearAll();
    } catch (caught) { form.failFromServer(errorMessage(caught)); }
  }

  // Save fixed at the foot, as on Billing's Payment setup (user, 2026-11-22), while there is one.
  const showSave = !draft.useBilling;
  return <View style={{ backgroundColor: colors.surface, flex: 1 }}>
  <ScreenScrollView
    bottomPaddingCovered={showSave}
    contentContainerStyle={{ paddingBottom: (showSave ? PINNED_FOOTER_CLEARANCE : 0) + spacing.lg }}
    safeAreaEdges={["top", "bottom"]}
    surface={colors.surface}
    onRefresh={() => void reload()}
  >
    <ScreenHeader title="Payment" italicTail="setup." subtitle={`Booking token payment details for ${propertyName}.`} />
    {changed || readError ? <>
      <NoticeBar tone="warning" title="Reload payment details" message={readError || "Payment details changed elsewhere. Reload before saving."} />
      <ActionButton label="Reload details" onPress={() => void reload()} variant="secondary" />
    </> : null}
    {/* Where booking tokens are paid (user, 2026-11-22): the billing art, the choice with
        its switch, and while it is on, a link row to Billing's own setup. */}
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
          <BillingCyclesArt size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            {/* "Use billing payment", without "details" (user, 2026-11-22). */}
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16, lineHeight: 21 }}>Use billing payment</Text>
            <Text style={[type.description, { color: colors.muted }]}>
              {draft.useBilling ? "Booking tokens go to the same UPI and bank account as rent." : "Booking tokens go to separate details, entered below."}
            </Text>
          </View>
          <AppSwitch accessibilityLabel="Use billing payment details" disabled={locked}
            onChange={(useBilling) => void chooseSource(useBilling)} value={draft.useBilling} />
        </View>
        {draft.useBilling ? (
          <AnimatedPressable
            accessibilityLabel="Edit billing payment details"
            accessibilityRole="button"
            onPress={() => router.push("/owner-payment-details")}
            style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 12, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
          >
            <Info color={colors.muted} size={16} strokeWidth={2.2} />
            <Text style={[type.caption, { color: colors.inkSoft, flex: 1, lineHeight: 17 }]}>Details shown are read only</Text>
            <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 13 }}>Edit</Text>
            <ChevronRight color={colors.primary} size={16} strokeWidth={2.4} />
          </AnimatedPressable>
        ) : null}
        {form.errors.details ? <Text style={[type.description, { color: colors.danger }]}>{form.errors.details}</Text> : null}
      </View>
    </Card>
    <BookingPaymentSection method="UPI" title="UPI payment" description="Tenants pay the booking token from their UPI app, then submit proof for your team to confirm.">
      <UpiDetailsFields value={displayed.upi} readOnly={draft.useBilling || locked}
        errors={{ upiQr: form.errors.upiQr, upiVpa: form.errors.upiVpa, upiPhone: form.errors.upiPhone, payeeName: form.errors.payeeName }}
        onChange={(upi) => { if (!draft.useBilling && !locked) { setDraft((current) => ({ ...current, upi })); form.clearAll(); } }} />
    </BookingPaymentSection>
    <BookingPaymentSection method="BANK_TRANSFER" title="Bank transfer" description="Tenants transfer the booking token to this account, then submit proof for your team to confirm.">
      <BankDetailsFields value={displayed.bank} readOnly={draft.useBilling || locked} ifscFetching={lookup.isFetching} ifscLookup={lookup.data}
        errors={{ account: form.errors.account, confirm: form.errors.confirm, ifsc: form.errors.ifsc }}
        onChange={(bank) => { if (!draft.useBilling && !locked) { setDraft((current) => ({ ...current, bank })); form.clearAll(); } }} />
    </BookingPaymentSection>
    {form.serverError ? <AlertModal message={form.serverError} onClose={form.dismissServerError} /> : null}
  </ScreenScrollView>
  {showSave ? (
    <PinnedFooter>
      <ActionButton disabled={locked || form.blocked || !dirty || mismatch || ifscMissing} label={saveState.isLoading ? "Saving…" : "Save payment setup"} onPress={() => void submit()} />
    </PinnedFooter>
  ) : null}
  </View>;
}

function BookingPaymentSection({ children, method, title, description }: {
  children: ReactNode; method: "UPI" | "BANK_TRANSFER"; title: string; description: string;
}) {
  const { colors, fonts } = useTheme();
  return <View style={{ gap: spacing.sm }}>
    {/* The same grey band Payment setup's own method rows sit on (user, 2026-10-11). */}
    <PaymentMethodBand>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: 32 }}>
        <PaymentMethodIcon method={method} size={20} />
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>{title}</Text>
      </View>
    </PaymentMethodBand>
    <NoticeBar title="How it works" message={description} tone="info" />
    <Card>{children}</Card>
  </View>;
}
