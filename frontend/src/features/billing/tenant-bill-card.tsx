import { useState, type ComponentType, type ReactNode } from "react";
import { Text, View } from "react-native";
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  History,
  Info,
  ReceiptText,
  RefreshCw,
  XCircle,
  type LucideProps,
} from "lucide-react-native";

import { CardNameRow, CardStatus, cardText, smallerCardText } from "@/components/card-name-row";
import { AnimatedPressable } from "@/components/animated-pressable";
import { PaymentWindowModal } from "@/features/billing/payment-window-modal";
import { BookingTokenNote } from "@/features/billing/booking-token-note";
import { billTitle, bookingTokenPaise, electricityChargeLabel, isDamageBill, type BillingCycle } from "@/store/services/billing-api";
import { BillTotal } from "@/features/owner/bill-views";
import type { PaymentIntent } from "@/store/services/payment-intent-api";
import { UnpaidBillGlyph } from "@/components/billing-vector-icons";
import { PaymentClaimsIcon } from "@/components/artwork-icon";
import { LatePaidBillArt, OverdueBillTicketArt, PaidBillArt, UnpaidBillArt, UnpaidBillTicketArt, UpcomingBillArt } from "@/components/control-art";
import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { CARD_EDGE_WIDTH, cardEdgeColor, cardShadow, useSoftShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The compact bill card used only on tenant-facing billing surfaces.
 *
 * Keeping its visual building blocks local prevents owner billing cards from
 * inheriting tenant UI changes while both sides continue to use the same bill
 * data and payment flow.
 */
export function TenantBillCard({
  cycle,
  onPay,
  onViewBill,
  onViewIntents,
  openAttempt,
}: {
  cycle: BillingCycle;
  /** Null when this bill cannot be paid from the app right now. */
  onPay: (() => void) | null;
  onViewBill: () => void;
  onViewIntents: () => void;
  /** An unfinished attempt on THIS bill, if there is one. */
  openAttempt: PaymentIntent | null;
}) {
  const softShadow = useSoftShadow();
  const { colors, fonts, type } = useTheme();
  const [windowInfoOpen, setWindowInfoOpen] = useState(false);
  const awaitingConfirmation = cycle.status === "CONFIRMATION_PENDING";
  const unanswered = openAttempt?.status === "CREATED";
  const paid = cycle.status === "PAID";
  const payLabel = payButtonLabel(cycle, openAttempt);
  const discount = tenantDiscountBreakdown(cycle);
  const token = bookingTokenPaise(cycle);
  const overdue = cycle.status === "OVERDUE";
  const cancelled = cycle.status === "CANCELLED";
  const claimOpen = Boolean(openAttempt && (openAttempt.status === "CREATED" || openAttempt.status === "TENANT_CONFIRMED"));
  const summary =
    cycle.category === "RENT_CYCLE"
      ? `Rent for ${formatTenantDate(cycle.periodStartDate)} to ${formatTenantDate(cycle.periodEndDate)}`
      : // An electricity line reads as on the receipt (user, 2026-11-24).
        electricityChargeLabel(cycle.lineItems?.[0]?.label ?? "")
        ?? (cycle.lineItems?.[0]?.label ?? (isDamageBill(cycle) ? "Damage bill" : "One-off bill")).replace(/^Damage DMG-\d{4}-\d+: /, "Damage bill: ");
  return (
    // A ticket (user, 2026-11-27, a complete makeover): the bill's art, title
    // and status on top, the amount large with the due date beside it, then a
    // perforated tear with notches cut into both edges, and below it the
    // payment window, the claims and the two actions.
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        opacity: cancelled ? 0.82 : 1,
        ...cardShadow(colors.shadow),
      }}
    >
      <View>
      <View style={{ gap: spacing.md, padding: spacing.md, paddingBottom: spacing.sm }}>
        <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.md }}>
          <BillStatusArt cycle={cycle} />
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <FitText numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: cardText(19), lineHeight: 24 }}>
              {billTitle(cycle, { withPeriod: false })}
            </FitText>
            <FitText numberOfLines={1} style={[smallerCardText(type.caption), { color: colors.kicker, fontFamily: fonts.sansMedium }]}>
              {cycle.referenceCode}
            </FitText>
          </View>
        </View>

        <View style={{ alignItems: "flex-end", flexDirection: "row", gap: spacing.md, justifyContent: "space-between" }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <BillTotal cycle={cycle} size={30} />
          </View>
          <DueChip cycle={cycle} />
        </View>

        <FitText numberOfLines={2} style={[smallerCardText(type.description), { color: colors.muted }]}>
          {summary}
        </FitText>
      </View>

      <TearLine />

      <View style={{ gap: spacing.sm, padding: spacing.md, paddingTop: spacing.sm }}>
        {/* The bill's policies and its claims as two quiet links, where they used
            to be two bare glyphs under the receipt, and the status at the right end
            as the Verified mark in settings: a filled icon and bold words, no chip
            (user, 2026-11-27). */}
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.lg }}>
          <AnimatedPressable
            accessibilityLabel={`Bill policies for ${cycle.referenceCode}`}
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setWindowInfoOpen(true)}
            style={{ alignItems: "center", flexDirection: "row", gap: 5 }}
            tapLockMs={0}
          >
            <CircleHelp color={colors.primary} size={15} strokeWidth={2.4} />
            <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: cardText(12.5) }}>Bill policies</Text>
          </AnimatedPressable>
          <AnimatedPressable
            accessibilityLabel={`Payment claims for ${cycle.referenceCode}`}
            accessibilityRole="button"
            hitSlop={8}
            onPress={onViewIntents}
            style={{ alignItems: "center", flexDirection: "row", gap: 5 }}
            tapLockMs={0}
          >
            <View>
              <PaymentClaimsIcon size={16} />
              {/* A claim still waiting to be resolved, by the tenant or the property (user, 2026-11-11). */}
              {claimOpen ? (
                <View
                  pointerEvents="none"
                  style={{ backgroundColor: colors.danger, borderColor: colors.surface, borderRadius: 999, borderWidth: 1.5, height: 9, position: "absolute", right: -3, top: -3, width: 9 }}
                />
              ) : null}
            </View>
            <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: cardText(12.5) }}>Claims</Text>
          </AnimatedPressable>
          <TenantBillStatusMark cycle={cycle} />
        </View>

        {awaitingConfirmation ? (
          <Text style={[smallerCardText(type.caption), { color: colors.jade, lineHeight: 17 }]}>
            Waiting for the property to confirm your payment. No late fee is added while this is open.
          </Text>
        ) : null}

        {unanswered ? (
          // A pale purple box with a purple edge, pointing at the button (user, 2026-11-11).
          <View style={{ backgroundColor: "#F4F3FF", borderColor: "#9E77ED", borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
            <Text style={[smallerCardText(type.caption), { color: "#53389E", lineHeight: 18 }]}>
              You started a payment for this bill. Tell us how it went before paying again. Click on <Text style={{ fontWeight: "800" }}>Finish payment</Text>.
            </Text>
          </View>
        ) : null}

        {/* View bill, then the way to pay on the thumb's side (user, 2026-11-27). */}
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <TenantBillAction icon={ReceiptText} label="View bill" onPress={onViewBill} variant="secondary" />
          <TenantBillAction
            disabled={!onPay || cycle.status === "UPCOMING"}
            icon={paid ? CheckCircle2 : payLabel === "Pay now" ? Banknote : undefined}
            label={payLabel}
            onPress={() => onPay?.()}
            variant={paid ? "paid" : "primary"}
          />
        </View>

        {/* Under the two buttons, the card's last word (user, 2026-11-27). */}
        {cancelled && cycle.cancellationReason ? (
          <Text style={[smallerCardText(type.caption), { color: colors.muted, lineHeight: 17 }]}>
            Cancelled by the property: {cycle.cancellationReason}
          </Text>
        ) : null}
      </View>

      </View>

      {windowInfoOpen ? (
        <PaymentWindowModal cycle={cycle} onClose={() => setWindowInfoOpen(false)} />
      ) : null}
    </View>
  );
}

/** The due date on its own chip: red once the bill is overdue, the paid date once paid. */
export function DueChip({ cycle }: { cycle: BillingCycle }) {
  const { colors, fonts } = useTheme();
  const overdue = cycle.status === "OVERDUE";
  const paidOn = cycle.status === "PAID" && cycle.paidAt ? cycle.paidAt : null;
  return (
    <View
      style={{
        alignItems: "center",
        borderColor: overdue ? colors.danger : colors.border,
        borderCurve: "continuous",
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: "row",
        flexShrink: 0,
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
      }}
    >
      <ColorCalendarIcon size={18} />
      <View>
        <Text style={{ color: overdue ? colors.danger : colors.muted, fontFamily: fonts.sansMedium, fontSize: cardText(10.5) }}>
          {paidOn ? "Paid on" : "Due"}
        </Text>
        <Text style={{ color: overdue ? colors.danger : colors.ink, fontFamily: fonts.sansBold, fontSize: cardText(13.5) }}>
          {formatTenantDate(paidOn ?? cycle.rentDueDate)}
        </Text>
      </View>
    </View>
  );
}

/**
 * The ticket's tear: a dashed rule between two half circles cut into the card's
 * edges, each painted the page colour with the card's border round it.
 */
export function TearLine() {
  const { colors } = useTheme();
  return (
    <View style={{ height: 1, justifyContent: "center", marginVertical: spacing.xs }}>
      <View style={{ flexDirection: "row", gap: 5, marginHorizontal: spacing.lg, overflow: "hidden" }}>
        {Array.from({ length: 48 }).map((_, index) => (
          <View key={index} style={{ backgroundColor: colors.borderStrong, borderRadius: 1, height: 1.5, width: 6 }} />
        ))}
      </View>
      <TicketNotch side="left" />
      <TicketNotch side="right" />
    </View>
  );
}

/** The notch's radius. */
const NOTCH = 10;

/**
 * Half a circle cut into the card's edge (user, 2026-11-27): a whole ringed
 * disc in the page colour, centred on the card's outer edge, inside a box that
 * shows only its inner half. Not a half disc with one border side at zero:
 * Android still drew that flat side's border.
 */
function TicketNotch({ side }: { side: "left" | "right" }) {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        height: NOTCH * 2,
        overflow: "hidden",
        position: "absolute",
        // Over the card's 2px side edge, so the disc's page colour covers it.
        [side]: -CARD_EDGE_WIDTH,
        top: -NOTCH,
        width: NOTCH,
      }}
    >
      <View
        style={{
          backgroundColor: colors.background,
          // The arc continues the card's side edge: its colour and its width.
          borderColor: cardEdgeColor(colors.shadow),
          borderRadius: NOTCH,
          borderWidth: CARD_EDGE_WIDTH,
          height: NOTCH * 2,
          position: "absolute",
          [side]: -NOTCH,
          top: 0,
          width: NOTCH * 2,
        }}
      />
    </View>
  );
}

function TenantBillAction({
  disabled = false,
  icon: Icon,
  label,
  onPress,
  variant = "primary",
}: {
  disabled?: boolean;
  icon?: ComponentType<LucideProps>;
  label: string;
  onPress: () => void;
  variant?: "paid" | "primary" | "secondary";
}) {
  const { colors, fonts } = useTheme();
  const primary = variant === "primary";
  const paid = variant === "paid";
  // White buttons wear the blue border and label (rule, 2026-10-17); paid is a quiet green.
  const backgroundColor = paid ? colors.successSoft : primary ? colors.primary : colors.surface;
  const contentColor = paid ? colors.successText : primary ? colors.onPrimary : colors.primary;
  const borderColor = paid ? colors.successSoft : colors.primary;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor,
        borderColor,
        borderCurve: "continuous",
        borderRadius: 999,
        borderWidth: 1.5,
        flex: 1,
        flexDirection: "row",
        gap: spacing.xs,
        justifyContent: "center",
        minHeight: 46,
        opacity: disabled && !paid ? 0.45 : 1,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.sm,
      }}
    >
      {Icon ? (
        <Icon color={contentColor} size={16} strokeWidth={2.2} />
      ) : null}
      <FitText
        numberOfLines={1}
        style={{
          color: contentColor,
          fontFamily: fonts.sansBold,
          fontSize: 13,
        }}
      >
        {label}
      </FitText>
    </AnimatedPressable>
  );
}

/**
 * A bill's status at the right end of a ticket's links row (user, 2026-11-27):
 * a filled icon and bold words in the status colour, no chip behind them, the
 * same as the Verified mark in account settings. Paid wears its badge tick.
 */
export function BillStatusMark({
  label,
  tone,
  upcoming,
}: {
  label: string;
  tone: "danger" | "muted" | "primary" | "success" | "warning";
  upcoming: boolean;
}) {
  const { colors, fonts } = useTheme();
  const display =
    tone === "success"
      ? { color: colors.jade, icon: BadgeCheck }
      : tone === "warning"
        ? { color: colors.warningText, icon: Clock3 }
        : tone === "danger"
          ? { color: colors.danger, icon: AlertTriangle }
          : tone === "muted"
            ? { color: colors.muted, icon: XCircle }
            : { color: colors.primary, icon: upcoming ? Clock3 : UnpaidBillGlyph };
  const Icon = display.icon;
  // The unpaid glyph is the app's one unpaid icon and is drawn, not filled: it takes the colour itself.
  const filled = Icon !== UnpaidBillGlyph;

  return (
    <View style={{ alignItems: "center", flexDirection: "row", flexShrink: 1, gap: 2, marginLeft: "auto", minWidth: 0 }}>
      {filled ? (
        <Icon color={colors.surface} fill={display.color} size={17} strokeWidth={2.2} />
      ) : (
        <Icon color={display.color} size={17} strokeWidth={2.2} />
      )}
      <FitText numberOfLines={1} style={{ color: display.color, fontFamily: fonts.sansBold, fontSize: cardText(13.5) }}>
        {label}
      </FitText>
    </View>
  );
}

function TenantBillStatusMark({ cycle }: { cycle: BillingCycle }) {
  const status = tenantStatusDisplay(cycle);
  return <BillStatusMark label={status.label} tone={status.tone} upcoming={cycle.status === "UPCOMING"} />;
}

/**
 * The ticket's art by the bill's state (user, 2026-11-27, 2026-11-28): a green
 * tick once paid (a yellow ring round it when paid late), a yellow clock while
 * unpaid, the yellow clock in a red ring when overdue, an all-blue clock while
 * upcoming, and the cross only for a cancelled bill.
 */
export function BillStatusArt({ cycle, size = 44 }: { cycle: BillingCycle; size?: number }) {
  const paidLate = cycle.status === "PAID" && Boolean(cycle.paidAt) && cycle.paidAt!.slice(0, 10) > cycle.rentDueDate.slice(0, 10);
  const Art = paidLate
    ? LatePaidBillArt
    : cycle.status === "PAID"
      ? PaidBillArt
      : cycle.status === "OVERDUE"
        ? OverdueBillTicketArt
        : cycle.status === "UPCOMING"
          ? UpcomingBillArt
          : cycle.status === "CANCELLED"
            ? UnpaidBillArt
            : UnpaidBillTicketArt;
  return <Art size={size} />;
}

/** A ticket's quiet blue link: an icon and bold words, for the row under the tear. */
export function TicketLink({
  accessibilityLabel,
  children,
  label,
  onPress,
}: {
  accessibilityLabel: string;
  children: ReactNode;
  label: string;
  onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={{ alignItems: "center", flexDirection: "row", gap: 4 }}
      tapLockMs={0}
    >
      {children}
      <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: cardText(12.5) }}>{label}</Text>
    </AnimatedPressable>
  );
}

function tenantStatusDisplay(cycle: BillingCycle): {
  label: string;
  tone: "danger" | "muted" | "primary" | "success" | "warning";
} {
  if (
    cycle.status === "PAID" &&
    cycle.paidAt &&
    cycle.paidAt.slice(0, 10) > cycle.rentDueDate.slice(0, 10)
  ) {
    return { label: "Late Pay", tone: "warning" };
  }
  if (cycle.status === "PAID") {
    return { label: "Paid", tone: "success" };
  }
  if (cycle.status === "OVERDUE") {
    return { label: "Overdue", tone: "danger" };
  }
  if (cycle.status === "CANCELLED") {
    return { label: "Cancelled", tone: "muted" };
  }
  if (cycle.status === "CONFIRMATION_PENDING") {
    return { label: "Confirming", tone: "warning" };
  }
  if (cycle.status === "UPCOMING") {
    return { label: "Upcoming", tone: "primary" };
  }
  return { label: "Unpaid", tone: "primary" };
}

function tenantDiscountBreakdown(cycle: BillingCycle) {
  if (!cycle.discountAmountPaise || cycle.discountAmountPaise <= 0) {
    return null;
  }
  // The token is added back too: the struck price is the bill before anything came off it.
  const grossPaise = cycle.totalAmountPaise + cycle.discountAmountPaise + bookingTokenPaise(cycle);
  if (grossPaise <= 0) {
    return null;
  }
  return {
    grossPaise,
    percent: Math.max(1, Math.round((cycle.discountAmountPaise / grossPaise) * 100)),
  };
}

function formatTenantMoney(valuePaise: number) {
  return new Intl.NumberFormat("en-IN", {
    currency: "INR",
    maximumFractionDigits: 0,
    style: "currency",
  }).format(valuePaise / 100);
}

function formatTenantDate(value: string) {
  const [, monthToken, dayToken] = value.slice(0, 10).split("-");
  const month = Number(monthToken);
  const day = Number(dayToken);
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];

  if (!month || !day || !monthNames[month - 1]) {
    return value;
  }
  return `${day} ${monthNames[month - 1]}`;
}

function payButtonLabel(cycle: BillingCycle, openAttempt: PaymentIntent | null) {
  if (cycle.status === "PAID") {
    return "Paid";
  }
  if (cycle.status === "CONFIRMATION_PENDING" || openAttempt?.status === "TENANT_CONFIRMED") {
    return "Confirming";
  }
  if (openAttempt?.status === "CREATED") {
    return "Finish payment";
  }
  return "Pay now";
}
import { CircleHelp } from "lucide-react-native";
import { FitText } from "@/components/fit-text";
