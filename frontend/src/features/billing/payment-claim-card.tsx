import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock3, ReceiptText, Send } from "lucide-react-native";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { TenantPersonArt } from "@/components/control-art";
import { Lightbox } from "@/components/image-carousel";
import { useToast } from "@/components/toast";
import { ClaimBillReceiptSheet } from "@/features/billing/claim-bill-receipt-sheet";
import { METHOD_ICON, METHOD_LABEL, PROOF_FIELD } from "@/features/billing/payment-methods";
import { EmptyPhotoArt } from "@/features/damage/record-damage-sheet";
import { errorMessage } from "@/features/forms/server-error";
import { ActionButton, ConfirmDialog, formatMoneyPaise } from "@/features/owner/owner-ui";
import {
  useRejectPaymentIntentMutation,
  useVerifyPaymentIntentMutation,
  type PaymentIntent,
  type PaymentIntentStatus,
} from "@/store/services/payment-intent-api";
import { useGetManagedBillingCycleQuery } from "@/store/services/billing-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

/**
 * The claim states an owner is entitled to see.
 *
 * <p>A tenant who opens a payment and never answers, or answers "it failed",
 * has told the owner nothing. The server enforces this — see
 * {@code PaymentIntentService.OWNER_VISIBLE} — and this narrows the type so the
 * card cannot be written to render a state it should never be handed.
 */
export type OwnerVisibleStatus = Extract<
  PaymentIntentStatus,
  "TENANT_CONFIRMED" | "OWNER_VERIFIED" | "OWNER_REJECTED"
>;

export type OwnerClaim = PaymentIntent & { status: OwnerVisibleStatus };

export function isOwnerVisible(claim: PaymentIntent): claim is OwnerClaim {
  return (
    claim.status === "TENANT_CONFIRMED" ||
    claim.status === "OWNER_VERIFIED" ||
    claim.status === "OWNER_REJECTED"
  );
}

/**
 * One tenant claim, with Approve and Not found while it waits on the owner.
 * Shared by the Payment claims screen and a bill card's claims sheet
 * (2026-09-28). `readOnly` keeps the actions off where the bill itself is only
 * being viewed.
 */
export function ClaimCard({ claim, readOnly = false }: { claim: OwnerClaim; readOnly?: boolean }) {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const [verify, verifyState] = useVerifyPaymentIntentMutation();
  const [reject, rejectState] = useRejectPaymentIntentMutation();
  // Which screenshot the viewer is open on, or null. An index rather than a
  // boolean: a claim can carry two, and opening the second must not start at
  // the first.
  const [viewingProofAt, setViewingProofAt] = useState<number | null>(null);
  const [confirmingApprove, setConfirmingApprove] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The bill's receipt, fetched on the chip's first tap.
  const [receiptOpen, setReceiptOpen] = useState(false);
  const receiptQuery = useGetManagedBillingCycleQuery(claim.billingCycleId, { skip: !receiptOpen });
  useEffect(() => {
    if (receiptOpen && receiptQuery.isError) {
      setReceiptOpen(false);
      setError("Could not open this bill. Try again.");
    }
  }, [receiptOpen, receiptQuery.isError]);

  const busy = verifyState.isLoading || rejectState.isLoading;
  // Only a claim still awaiting the owner has anything to press. A decided one
  // is on the screen to be READ — offering Approve on a claim already approved
  // would be an action with nothing behind it.
  const open = claim.status === "TENANT_CONFIRMED" && !readOnly;

  async function approve() {
    setConfirmingApprove(false);
    try {
      await verify({ intentId: claim.id, version: claim.version }).unwrap();
      toast.success("Payment confirmed. The bill is marked paid.");
    } catch (caught) {
      setError(errorMessage(caught) || "Could not confirm that. Try again.");
    }
  }

  // Claims only ever carry a method with proof, never cash. Older rows came
  // from the UPI sheet.
  const method = claim.method === "BANK_TRANSFER" || claim.method === "CARD" || claim.method === "CHEQUE" ? claim.method : "UPI";
  const proof = PROOF_FIELD[method];

  async function notFound() {
    setConfirmingReject(false);
    try {
      await reject({ intentId: claim.id, version: claim.version }).unwrap();
      toast.success("Marked as not received. The tenant can try again.");
    } catch (caught) {
      setError(errorMessage(caught) || "Could not update that. Try again.");
    }
  }

  return (
    <Card style={{ gap: spacing.sm + 2, padding: spacing.md }}>
      {/* The tenant leads (user, 2026-11-23): no state chip or age above them.
          A decided claim says how it went on its last timeline row instead. The
          bill chip opens that bill's receipt in a bottom-up sheet. */}
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        {/* A tight 4 between the drawing and the name (user, 2026-11-23). */}
        <TenantPersonArt size={40} />
        <View style={{ flex: 1, gap: 3, marginLeft: -6 }}>
          <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 16 }}>
            {cardName(claim.tenantName ?? "Tenant")}
          </FitText>
          <AnimatedPressable
            accessibilityLabel={`Open bill ${claim.referenceCode}`}
            accessibilityRole="button"
            disabled={receiptOpen && !receiptQuery.data}
            hitSlop={6}
            onPress={() => setReceiptOpen(true)}
            style={{
              alignItems: "center",
              alignSelf: "flex-start",
              backgroundColor: colors.surfaceSunken,
              borderRadius: 6,
              flexDirection: "row",
              gap: 5,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
            }}
          >
            {receiptOpen && receiptQuery.isFetching ? (
              <ActivityIndicator color={colors.kicker} size={13} />
            ) : (
              <ReceiptText color={colors.kicker} size={13} strokeWidth={2.2} />
            )}
            <Text style={{ color: colors.inkSoft, fontFamily: fonts.mono, fontSize: 12.5 }}>
              {claim.referenceCode}
            </Text>
            <ChevronRight color={colors.kicker} size={13} strokeWidth={2.4} />
          </AnimatedPressable>
        </View>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 20 }}>
          {formatMoneyPaise(claim.amountPaise)}
        </Text>
      </View>

      {/* How they paid, with the reference at the right (user, 2026-11-23), then the
          screenshots, or an empty state when none were sent. Each screenshot opens. */}
      <View style={{ borderTopColor: colors.border, borderTopWidth: 1, gap: spacing.sm, paddingTop: spacing.sm }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: spacing.xs }}>
            <MaterialCommunityIcons color={colors.ink} name={METHOD_ICON[method]} size={17} />
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>
              Paid by {METHOD_LABEL[method].toLowerCase() === "upi" ? "UPI" : METHOD_LABEL[method].toLowerCase()}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", flexShrink: 1, gap: 1 }}>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>{proof.shortLabel}</Text>
            <Text numberOfLines={1} style={{ color: claim.tenantReferenceText ? colors.ink : colors.muted, fontFamily: fonts.mono, fontSize: 13 }}>
              {claim.tenantReferenceText ?? "Not given"}
            </Text>
          </View>
        </View>

        {claim.proofImageUrls.length > 0 ? (
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {claim.proofImageUrls.slice(0, 3).map((url, index) => {
              const more = index === 2 ? claim.proofImageUrls.length - 3 : 0;
              return (
                <AnimatedPressable
                  accessibilityLabel={`Open payment screenshot ${index + 1}`}
                  accessibilityRole="imagebutton"
                  key={url}
                  onPress={() => setViewingProofAt(index)}
                  style={{ aspectRatio: 1, borderColor: colors.border, borderCurve: "continuous", borderRadius: 12, borderWidth: 1, flex: 1, maxWidth: "31%", overflow: "hidden" }}
                >
                  <Image source={{ uri: url }} style={{ height: "100%", width: "100%" }} />
                  {more > 0 ? (
                    <View style={{ alignItems: "center", backgroundColor: "rgba(0, 0, 0, 0.55)", bottom: 0, justifyContent: "center", left: 0, position: "absolute", right: 0, top: 0 }}>
                      <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 16 }}>+{more}</Text>
                    </View>
                  ) : null}
                </AnimatedPressable>
              );
            })}
          </View>
        ) : (
          <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 12, gap: 2, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
            <EmptyPhotoArt size={36} />
            <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 13 }}>No images attached</Text>
            {claim.tenantReferenceText ? null : (
              <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12, textAlign: "center" }}>
                Check the payment {proof.checkWhere}.
              </Text>
            )}
          </View>
        )}
      </View>

      {/* When each step happened, to the minute, in a grey box: the owner matches
          them against a statement whose rows are timestamped. */}
      <View style={{ backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 12, paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
        {claimStamps(claim).map((stamp, index) => (
          <View
            key={stamp.label}
            style={{
              alignItems: "center",
              borderTopColor: colors.border,
              borderTopWidth: index === 0 ? 0 : 1,
              flexDirection: "row",
              gap: spacing.sm,
              paddingVertical: 6,
            }}
          >
            <stamp.icon color={stamp.tone(colors)} size={14} strokeWidth={2.2} />
            <Text style={{ color: colors.muted, flex: 1, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{stamp.label}</Text>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12.5 }}>
              {stamp.value}
            </Text>
          </View>
        ))}
      </View>

      {claim.tenantNote ? (
        <Text style={[type.caption, { color: colors.muted, lineHeight: 17 }]}>{claim.tenantNote}</Text>
      ) : null}

      {open ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <ActionButton
            disabled={busy}
            label="Not found"
            onPress={() => setConfirmingReject(true)}
            variant="danger"
          />
          <ActionButton disabled={busy} label={busy ? "Saving…" : "Approve"} onPress={() => setConfirmingApprove(true)} variant="gradient" />
        </View>
      ) : null}

      {/* Asked because there is no way back. Approving runs the bill through
          recordManualPayment — it is marked paid, the deposit account opens on a
          first cycle, and the paid event moves collected money and the P&L.
          Nothing in the app un-pays a bill afterwards.

          Not styled destructive: the red button is for the answer to "are you
          sure you want to destroy this", and approving a genuine payment is the
          ordinary, correct thing to do. Irreversible is not the same as
          dangerous, and colouring it red would teach owners to hesitate over the
          action they came here to take. */}
      {confirmingApprove ? (
        <ConfirmDialog
          confirmLabel="Approve"
          message={`This marks ${claim.referenceCode} paid and counts ${formatMoneyPaise(claim.amountPaise)} as collected from ${claim.tenantName ?? "the tenant"}. It cannot be undone, so approve it only once you can see the money in your account.`}
          onCancel={() => setConfirmingApprove(false)}
          onConfirm={() => void approve()}
          title="Approve this payment?"
        />
      ) : null}

      {confirmingReject ? (
        <ConfirmDialog
          confirmLabel="Not received"
          destructive
          message={`This puts the bill back to unpaid and lets ${claim.tenantName ?? "the tenant"} try again. Any late fee for the days since it was due will apply.`}
          onCancel={() => setConfirmingReject(false)}
          onConfirm={() => void notFound()}
          title="Not in your statement?"
        />
      ) : null}

      {viewingProofAt !== null ? (
        <Lightbox
          images={claim.proofImageUrls}
          initialIndex={viewingProofAt}
          onClose={() => setViewingProofAt(null)}
        />
      ) : null}

      {receiptOpen && receiptQuery.data ? (
        <ClaimBillReceiptSheet cycle={receiptQuery.data} onClose={() => setReceiptOpen(false)} />
      ) : null}

      {error ? <AlertModal message={error} onClose={() => setError(null)} /> : null}
    </Card>
  );
}

/**
 * The claim's timeline, in the order the steps happened.
 *
 * <p>
 * {@code createdAt} is when the tenant opened the payment; {@code
 * tenantDecidedAt} is when they came back and said they had paid. They are
 * different moments and the gap between them is often minutes of the tenant
 * standing in front of a UPI app, so both are worth showing.
 *
 * <p>
 * No withdrawn step. A withdrawal is not a claim, and the owner is not sent it.
 */
function claimStamps(claim: OwnerClaim) {
  type Colors = ReturnType<typeof useTheme>["colors"];
  const stamps: {
    icon: typeof Clock3;
    label: string;
    tone: (colors: Colors) => string;
    value: string;
  }[] = [
    // The two tenant steps (user, 2026-11-24): "Started paying", then "Claimed at"
    // when they said it was paid. "Raised" and "Claimed" read as the same thing.
    { icon: Clock3, label: "Started paying", tone: (colors) => colors.kicker, value: formatStamp(claim.createdAt) },
  ];

  if (claim.tenantDecidedAt) {
    stamps.push({
      icon: Send,
      label: "Claimed at",
      tone: (colors) => colors.kicker,
      value: formatStamp(claim.tenantDecidedAt),
    });
  }
  if (claim.ownerDecidedAt) {
    // Green or red on the outcome. This is the row an owner scans a settled
    // card for, and the glyph says which way it went (the card has no status
    // chip).
    const approved = claim.status === "OWNER_VERIFIED";
    stamps.push({
      icon: approved ? CheckCircle2 : AlertTriangle,
      label: approved ? "Approved" : "Not found",
      tone: (colors) => (approved ? colors.successText : colors.danger),
      value: formatStamp(claim.ownerDecidedAt),
    });
  }
  return stamps;
}

/** No year: the screen is already filtered to one month. */
function formatStamp(value: string) {
  const date = new Date(value);
  const day = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(date);
  return `${day} · ${time}`;
}
