import { useEffect, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { AppSwitch } from "@/components/app-switch";
import { CircleCheck } from "lucide-react-native";

import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { AlertModal } from "@/components/alert-modal";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { HowItWorksSheet } from "@/components/how-it-works-sheet";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { OwnerPaymentDetailsSkeleton } from "@/components/skeletons/owner";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { ActionButton, FormInput } from "@/features/owner/owner-ui";
import { FieldError } from "@/components/field-error";
import { ScannedUpiAddress } from "@/features/billing/payout-fields";
import { DeskTab } from "@/features/billing/pay-bill-sheet";
import { PhoneCodeArt } from "@/components/control-art";
import { PinnedFooter, PINNED_FOOTER_CLEARANCE } from "@/components/pinned-footer";
import { UpiQrField } from "@/features/billing/upi-qr-field";
import { PaymentMethodToggle } from "@/features/billing/payment-method-toggle";
import { METHOD_LABEL, METHOD_ORDER, type TenderMethod } from "@/features/billing/payment-methods";
import { useAppSelector } from "@/store/hooks";
import {
  useGetPropertyPaymentDetailsQuery,
  useLookupIfscQuery,
  useUpdatePropertyPaymentDetailsMutation,
  type IfscLookup,
} from "@/store/services/payment-intent-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * A crisper corner than the app's default 14 on these fields.
 *
 * <p>Local to this screen. Bank and UPI details are transcribed from a
 * statement or a banking app, and the squarer box reads as a form to copy into
 * rather than a soft settings control.
 */
const FIELD_RADIUS = 6;

/** Four letters, a zero, six letters or digits: every Indian branch code. */
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const IFSC_NOT_FOUND = "No bank branch uses this IFSC. Check your cheque book or passbook.";
const ACCOUNT_MISMATCH = "Account numbers do not match.";

/** Each method's How it works: its title, then what happens in order. */
// No How it works for Card and Cheque (user, 2026-11-22): their desk card says it.
const METHOD_HELP: Partial<Record<TenderMethod, { steps: string[]; title: string }>> = {
  BANK_TRANSFER: {
    steps: ["Tenants transfer to this account quoting the bill reference.", "They then raise a claim, and you confirm it."],
    title: "How bank transfer works",
  },
  CASH: {
    steps: ["Tenants hand over cash at your desk.", "No claim is raised, you mark the bill paid."],
    title: "How cash works",
  },
  UPI: {
    steps: [
      // The QR is the source of the address (user, 2026-11-22).
      "Upload your UPI payment QR. Your UPI address is read from it.",
      "Tenants pay from their UPI app.",
      "They then raise a claim, and you confirm it.",
    ],
    title: "How UPI works",
  },
};

/**
 * Where this property's rent should be paid to.
 *
 * <p>
 * <b>Owner only</b>, to read as well as to write. This is their payout
 * destination and their bank account — a manager who runs the bills has no
 * business seeing which account the money lands in, and the server refuses them
 * too.
 *
 * <p>
 * Everything is optional. An owner collecting only in cash saves this empty and
 * their tenants are simply never offered a Pay button.
 */
export default function OwnerPaymentDetailsScreen() {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const propertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const hydrated = useAppSelector((state) => state.auth.hydrated);
  const detailsQuery = useGetPropertyPaymentDetailsQuery(propertyId ?? "", { skip: !propertyId });
  const [save, saveState] = useUpdatePropertyPaymentDetailsMutation();
  const form = useFormErrors<
    "bankAccountConfirm" | "bankAccountNumber" | "bankIfsc" | "payeeName" | "upiPhone" | "upiQr" | "upiVpa"
  >();

  const [upiVpa, setUpiVpa] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [upiPhone, setUpiPhone] = useState("");
  const [upiQrImageUrl, setUpiQrImageUrl] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  // Typed a second time and matched before saving (user, 2026-09-29). A digit
  // wrong sends a tenant's rent to someone else, and nothing here can check
  // an account number against the bank for free.
  const [bankAccountConfirm, setBankAccountConfirm] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [bankAccountHolder, setBankAccountHolder] = useState("");
  // Checked against the bank directory once the code is well formed, which is
  // also the debounce: nothing goes out mid-word. A directory that cannot be
  // reached blocks nothing, only a definite "no such branch" does.
  const ifscCode = bankIfsc.trim();
  const ifscWellFormed = IFSC_PATTERN.test(ifscCode);
  const ifscLookup = useLookupIfscQuery(ifscCode, { skip: !ifscWellFormed });
  const ifscMissing = ifscWellFormed && !ifscLookup.isFetching && ifscLookup.data?.status === "NOT_FOUND";
  // Live, once something is typed in the second field: a mismatch is said
  // under it and holds Save back. An empty second field is asked for on Save.
  const accountMismatch =
    bankAccountConfirm.trim().length > 0 && bankAccountConfirm.trim() !== bankAccountNumber.trim();
  // Which ways the property takes money, and whether cash needs the tenant's
  // code (2026-09-28). Cash only, no code, until the owner changes it.
  const [accepted, setAccepted] = useState<Set<TenderMethod>>(() => new Set<TenderMethod>(["CASH"]));
  const [cashOtp, setCashOtp] = useState(false);
  /** The method the owner just tried to untick while it was the last one on. */
  const [lastMethod, setLastMethod] = useState<TenderMethod | null>(null);

  // Seeded once the server copy lands, keyed on the property so switching
  // workspaces reloads rather than carrying one property's payout details onto
  // another — which is the one mistake here that moves money to the wrong place.
  const held = detailsQuery.data;
  useEffect(() => {
    if (!held) {
      return;
    }
    setUpiVpa(held.upiVpa ?? "");
    setPayeeName(held.payeeName ?? "");
    setUpiPhone(held.upiPhone ?? "");
    setUpiQrImageUrl(held.upiQrImageUrl ?? "");
    setBankAccountNumber(held.bankAccountNumber ?? "");
    // The saved number was matched when it was saved.
    setBankAccountConfirm(held.bankAccountNumber ?? "");
    setBankIfsc(held.bankIfsc ?? "");
    setBankAccountHolder(held.bankAccountHolder ?? "");
    setAccepted(new Set(held.acceptedMethods.filter((method): method is TenderMethod => method !== "OTHER")));
    setCashOtp(held.cashOtpRequired);
  }, [held, propertyId]);

  /**
   * One method is always on (user, 2026-09-28): unticking the last one is
   * refused with a warning, rather than leaving tenants no way to pay.
   */
  function toggleMethod(method: TenderMethod) {
    if (accepted.has(method) && accepted.size === 1) {
      setLastMethod(method);
      return;
    }
    setAccepted((current) => {
      const next = new Set(current);
      if (next.has(method)) {
        next.delete(method);
      } else {
        next.add(method);
      }
      return next;
    });
    form.clearField("upiVpa");
    form.clearField("bankAccountNumber");
  }
  const heldMethods = (held?.acceptedMethods ?? []).filter((method) => method !== "OTHER");
  const methodsChanged =
    heldMethods.length !== accepted.size || heldMethods.some((method) => !accepted.has(method as TenderMethod));

  /**
   * The four UPI details go together: all of them, or none.
   *
   * <p>
   * Each covers a way a tenant pays. The QR is scanned from a second device,
   * the address powers Scan and pay on the phone they are holding, the phone
   * number is what many UPI apps pay to, and the receiver name is how the
   * tenant checks the money is going to the right person. A partial set leaves
   * some tenants a picture with no button, or a button with no name to check.
   * The server enforces the same rule.
   */
  const upiFilled = {
    payeeName: Boolean(payeeName.trim()),
    upiPhone: Boolean(upiPhone.trim()),
    upiQr: Boolean(upiQrImageUrl),
    upiVpa: Boolean(upiVpa.trim()),
  };
  const anyUpi = Object.values(upiFilled).some(Boolean);

  const isDirty =
    Boolean(held) &&
    (upiVpa.trim() !== (held?.upiVpa ?? "") ||
      payeeName.trim() !== (held?.payeeName ?? "") ||
      upiPhone.trim() !== (held?.upiPhone ?? "") ||
      upiQrImageUrl !== (held?.upiQrImageUrl ?? "") ||
      bankAccountNumber.trim() !== (held?.bankAccountNumber ?? "") ||
      bankIfsc.trim() !== (held?.bankIfsc ?? "") ||
      bankAccountHolder.trim() !== (held?.bankAccountHolder ?? "") ||
      methodsChanged ||
      cashOtp !== (held?.cashOtpRequired ?? false));

  function clearUpiErrors() {
    form.clearField("upiQr");
    form.clearField("upiVpa");
    form.clearField("upiPhone");
    form.clearField("payeeName");
  }

  async function submit() {
    // Both halves of the bank reference or neither — the server refuses one
    // without the other, because a tenant cannot transfer to an account number
    // with no IFSC.
    const account = bankAccountNumber.trim();
    const ifsc = bankIfsc.trim();
    const confirm = bankAccountConfirm.trim();
    // A ticked UPI or bank transfer needs its details: tenants are offered it.
    const takesUpi = accepted.has("UPI");
    const takesBank = accepted.has("BANK_TRANSFER");
    const incomplete = takesUpi ? "Needed to take UPI." : "Add this too, or clear the other UPI details.";
    const needUpi = anyUpi || takesUpi;
    // No scanned QR: said in a dialog, not on the UPI card (user, 2026-11-22). The
    // address is read from the QR, so without one there is nothing to save.
    if (needUpi && (!upiFilled.upiQr || !upiFilled.upiVpa)) {
      form.failFromServer(upiFilled.upiQr
        ? "Upload your UPI QR again. The UPI address is read from it, and this one has not been read yet."
        : "Upload your UPI QR before saving. The UPI address is read from it.");
      return;
    }
    const cleared = form.validate({
      ...(needUpi && !upiFilled.upiPhone ? { upiPhone: incomplete } : {}),
      ...(needUpi && !upiFilled.payeeName ? { payeeName: incomplete } : {}),
      ...(takesBank && !account ? { bankAccountNumber: "Needed to take bank transfers." } : {}),
      ...(account && !confirm ? { bankAccountConfirm: "Re-enter the account number." } : {}),
      ...(account && confirm && confirm !== account ? { bankAccountConfirm: ACCOUNT_MISMATCH } : {}),
      ...(takesBank && !ifsc ? { bankIfsc: "Needed to take bank transfers." } : {}),
      ...(ifsc && !IFSC_PATTERN.test(ifsc) ? { bankIfsc: "Enter a valid IFSC. It is 11 characters: 4 letters, a 0, then 6 letters or digits." } : {}),
      ...(ifscMissing ? { bankIfsc: IFSC_NOT_FOUND } : {}),
      ...(!takesBank && Boolean(account) !== Boolean(ifsc)
        ? account
          ? { bankIfsc: "Add the IFSC as well, or clear the account number." }
          : { bankAccountNumber: "Add the account number as well, or clear the IFSC." }
        : {}),
    });
    if (!cleared || !propertyId) {
      return;
    }

    try {
      await save({
        // The setup as loaded (2026-09-29). 0 before its first save.
        version: held?.version ?? 0,
        bankAccountHolder: bankAccountHolder.trim() || null,
        bankAccountNumber: account || null,
        bankIfsc: ifsc || null,
        payeeName: payeeName.trim() || null,
        propertyId,
        upiPhone: upiPhone.trim() || null,
        upiQrImageUrl: upiQrImageUrl || null,
        upiVpa: upiVpa.trim() || null,
        acceptedMethods: METHOD_ORDER.filter((method) => accepted.has(method)),
        cashOtpRequired: cashOtp,
      }).unwrap();
      toast.success("Payment setup saved.");
    } catch (caught) {
      form.failFromServer(errorMessage(caught) || "Could not save that. Try again.");
    }
  }

  // The selected property is read from persisted state, which rehydrates
  // asynchronously — so before it lands `propertyId` is null and this screen
  // told an owner who HAS one selected to go and select one. The shape first,
  // and the empty state only once we know it is true.
  const loadFailed = loadFailure(detailsQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  if (!hydrated) {
    return (
      <ScreenScrollView
        safeAreaEdges={["top", "bottom"]}
        surface={colors.surface}
      >
        <ScreenHeader
          title="Payment"
          italicTail="setup."
          subtitle="How your tenants can pay. Tick the ways you take money."
        />
        <OwnerPaymentDetailsSkeleton />
      </ScreenScrollView>
    );
  }

  if (!propertyId) {
    return (
      <ScreenScrollView safeAreaEdges={["top", "bottom"]}>
        <EmptyState
          description="Payment setup is per property. Choose one on Home first."
          title="Select a property"
        />
      </ScreenScrollView>
    );
  }

  const showSave = !detailsQuery.isLoading;
  return (
    <View style={{ backgroundColor: colors.surface, flex: 1 }}>
    <ScreenScrollView
      bottomPaddingCovered={showSave}
      contentContainerStyle={{ paddingBottom: (showSave ? PINNED_FOOTER_CLEARANCE : 0) + spacing.lg }}
      safeAreaEdges={["top", "bottom"]}
      surface={colors.surface}
    >
      <ScreenHeader
        title="Payment"
        italicTail="setup."
        subtitle="How your tenants can pay. Tick the ways you take money."
      />

      {/* The screen's shape: two sections, each a card of fields, and the save
          button. One card stood in for all of it — and worse, the form beneath
          rendered its inputs EMPTY while the saved details were still arriving,
          so an owner with a UPI address on file was shown a blank form telling
          them they had none. */}
      {detailsQuery.isLoading ? (
        <OwnerPaymentDetailsSkeleton />
      ) : (
        <>
          <MethodBlock
            checked={accepted.has("CASH")}
            method="CASH"
            onToggle={() => toggleMethod("CASH")}
          >
            {/* Its own grey panel, so the one setting cash has reads as a
                control and not as more of the explanation above it. */}
            <View
              style={{
                backgroundColor: colors.surfaceSunken,
                borderCurve: "continuous",
                borderRadius: radii.card,
                padding: spacing.md,
              }}
            >
              <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                {/* The phone-and-code art, as the signing code uses (user, 2026-11-22). */}
                <PhoneCodeArt size={38} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.bodyStrong, { color: colors.ink }]}>Verify cash with OTP</Text>
                  <Text style={[type.description, { color: colors.muted }]}>The tenant shares a code sent to their phone before you mark the bill paid.</Text>
                </View>
                <AppSwitch accessibilityLabel="Verify cash with OTP" onChange={setCashOtp} value={cashOtp} />
              </View>
            </View>
          </MethodBlock>

          <MethodBlock
            checked={accepted.has("UPI")}
            method="UPI"
            onToggle={() => toggleMethod("UPI")}
          >
            <Card>
              {/* Changing any one UPI detail can resolve another's "add this
                  too" error (clearing everything is a valid answer), so each
                  change clears all four rather than only its own. */}
              <UpiQrField
                error={form.errors.upiQr}
                onChange={(value) => {
                  setUpiQrImageUrl(value);
                  // Clearing the QR clears the address read from it (user, 2026-11-22).
                  if (!value) setUpiVpa("");
                  clearUpiErrors();
                }}
                // The UPI address comes from the QR alone (user, 2026-11-22), and its
                // name when the QR carries one; the owner can still edit the name.
                onScanned={(found, url) => {
                  setUpiQrImageUrl(url);
                  setUpiVpa(found.vpa);
                  if (found.name) setPayeeName(found.name);
                  clearUpiErrors();
                }}
                payeeName={payeeName}
                required={anyUpi}
                // No label over the QR here (user, 2026-11-22): How it works says what it is for.
                showLabel={false}
                url={upiQrImageUrl}
                vpa={upiVpa}
              />

              {/* Read from the QR (user, 2026-11-22): shown, never typed, with the bank its
                  handle belongs to. Phone and name are always there; Save needs the scan. */}
              {upiVpa.trim() ? (
                <ScannedUpiAddress error={form.errors.upiVpa} vpa={upiVpa.trim()} />
              ) : form.errors.upiVpa ? (
                <FieldError message="Add your UPI QR above. The UPI address is read from it." />
              ) : null}
              <FormInput
                error={form.errors.upiPhone}
                keyboardType="number-pad"
                label="UPI phone number"
                maxLength={10}
                onChangeText={(text) => {
                  setUpiPhone(text.replace(/[^0-9]/g, ""));
                  clearUpiErrors();
                }}
                placeholder="10 digits"
                radius={FIELD_RADIUS}
                required={anyUpi}
                value={upiPhone}
              />
              <FormInput
                error={form.errors.payeeName}
                label="Receiver name"
                onChangeText={(text) => {
                  setPayeeName(text);
                  clearUpiErrors();
                }}
                placeholder="What tenants will see in their UPI app"
                radius={FIELD_RADIUS}
                required={anyUpi}
                value={payeeName}
              />

            </Card>
          </MethodBlock>

          <MethodBlock
            checked={accepted.has("BANK_TRANSFER")}
            method="BANK_TRANSFER"
            onToggle={() => toggleMethod("BANK_TRANSFER")}
          >
            <Card>
              <FormInput
                label="Account holder"
                onChangeText={setBankAccountHolder}
                placeholder="Name on the account"
                radius={FIELD_RADIUS}
                value={bankAccountHolder}
              />
              <FormInput
                error={form.errors.bankAccountNumber}
                keyboardType="number-pad"
                label="Account number"
                maxLength={18}
                onChangeText={(text) => {
                  const digits = text.replace(/[^0-9]/g, "");
                  // A changed number is typed again from scratch.
                  if (digits !== bankAccountNumber) {
                    setBankAccountConfirm("");
                  }
                  setBankAccountNumber(digits);
                  form.clearField("bankAccountNumber");
                  form.clearField("bankAccountConfirm");
                }}
                placeholder=""
                radius={FIELD_RADIUS}
                value={bankAccountNumber}
              />
              <FormInput
                error={form.errors.bankAccountConfirm ?? (accountMismatch ? ACCOUNT_MISMATCH : undefined)}
                keyboardType="number-pad"
                label="Re-enter account number"
                maxLength={18}
                noPaste
                onChangeText={(text) => {
                  setBankAccountConfirm(text.replace(/[^0-9]/g, ""));
                  form.clearField("bankAccountConfirm");
                }}
                placeholder=""
                radius={FIELD_RADIUS}
                value={bankAccountConfirm}
              />
              <FormInput
                autoCapitalize="characters"
                error={form.errors.bankIfsc ?? (ifscMissing ? IFSC_NOT_FOUND : undefined)}
                label="IFSC"
                maxLength={11}
                onChangeText={(text) => {
                  setBankIfsc(text.toUpperCase());
                  form.clearField("bankIfsc");
                }}
                // Not an example code: every well-formed example is somebody's
                // real branch (HDFC0001234 is HDFC Park Street, Jaipur), and
                // owners typed it in as a dummy.
                placeholder="On your cheque book or passbook"
                radius={FIELD_RADIUS}
                value={bankIfsc}
              />
              {ifscWellFormed ? <IfscBranchNote fetching={ifscLookup.isFetching} lookup={ifscLookup.data} /> : null}
            </Card>
          </MethodBlock>

          {/* The same card tenants see in Pay for these two (user, 2026-11-22). */}
          <MethodBlock
            checked={accepted.has("CARD")}
            method="CARD"
            onToggle={() => toggleMethod("CARD")}
          >
            <DeskTab message="Pay by card at the desk, then raise a claim so the property can confirm it." method="CARD" />
          </MethodBlock>

          <MethodBlock
            checked={accepted.has("CHEQUE")}
            method="CHEQUE"
            onToggle={() => toggleMethod("CHEQUE")}
          >
            <DeskTab message="Hand over a cheque at the desk, then raise a claim so the property can confirm it." method="CHEQUE" />
          </MethodBlock>

        </>
      )}

      {form.serverError ? <AlertModal message={form.serverError} onClose={form.dismissServerError} /> : null}
      {lastMethod ? (
        <AlertModal
          message={`${METHOD_LABEL[lastMethod]} is the only way tenants can pay right now. Tick another method before turning it off.`}
          onClose={() => setLastMethod(null)}
          tone="warning"
        />
      ) : null}
    </ScreenScrollView>
    {/* Save fixed at the foot (user, 2026-11-22). */}
    {showSave ? (
      <PinnedFooter>
        {/* Bank transfer is never saved against an IFSC with no branch
              (user, 2026-09-28), nor while the check is still out. */}
          <ActionButton
            disabled={
              saveState.isLoading ||
              form.blocked ||
              !isDirty ||
              ifscMissing ||
              (ifscWellFormed && ifscLookup.isFetching) ||
              accountMismatch
            }
            label={saveState.isLoading ? "Saving…" : "Save payment setup"}
            onPress={() => void submit()}
          />
      </PinnedFooter>
    ) : null}
    </View>
  );
}

/**
 * One payment method in Payment setup: a heading with its checkbox at the right
 * and a ? beside its name that opens how it works, then its settings. Everything
 * stays open whether it is ticked or not, so an owner can read what a method
 * does before turning it on.
 */
function MethodBlock({
  checked,
  children,
  method,
  onToggle,
}: {
  checked: boolean;
  children?: ReactNode;
  method: TenderMethod;
  onToggle: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const help = METHOD_HELP[method];

  return (
    <View style={{ gap: spacing.sm }}>
      <PaymentMethodToggle checked={checked} method={method} onHelp={help ? () => setHelpOpen(true) : undefined} onToggle={onToggle} />
      {children}
      {helpOpen && help ? (
        <HowItWorksSheet
          eyebrow="Payment setup"
          onClose={() => setHelpOpen(false)}
          steps={help.steps.map((step) => ({ body: step, title: step }))}
          title={help.title}
        />
      ) : null}
    </View>
  );
}

/**
 * The branch an IFSC belongs to, named back while the owner types, so a
 * mistyped code is caught before a tenant sends money to it. Quiet when the
 * directory could not be reached: that is not the owner's mistake. A code with
 * no branch shows as the field's own error instead.
 */
function IfscBranchNote({ fetching, lookup }: { fetching: boolean; lookup: IfscLookup | undefined }) {
  const { colors, fonts, type } = useTheme();
  if (fetching) {
    return <Text style={[type.caption, { color: colors.muted, marginTop: -spacing.xs }]}>Checking branch…</Text>;
  }
  if (lookup?.status !== "FOUND") {
    return null;
  }
  return (
    <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.xs, marginTop: -spacing.xs }}>
      <CircleCheck color={colors.successText} size={15} strokeWidth={2.4} style={{ marginTop: 1 }} />
      <Text selectable style={{ color: colors.successText, flex: 1, fontFamily: fonts.sansBold, fontSize: 12.5, lineHeight: 18 }}>
        {[lookup.bank, [lookup.branch, lookup.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
}
