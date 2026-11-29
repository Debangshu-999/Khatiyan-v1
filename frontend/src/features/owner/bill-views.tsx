import { Text, View } from "react-native";
import type { ComponentType } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ReceiptText,
  RefreshCw,
  XCircle,
  type LucideProps,
} from "lucide-react-native";

import { billTitle, bookingTokenPaise, type BillingCycle } from "@/store/services/billing-api";
import { BookingTokenNote } from "@/features/billing/booking-token-note";
import { CardNameRow, CardStatus, NAME_UNDER_STATUS, cardText, smallerCardText } from "@/components/card-name-row";
import { GhostText } from "@/components/skeleton-boundary";
import { radii, spacing } from "@/theme/spacing";
import { UnpaidBillGlyph } from "@/components/billing-vector-icons";
import { cardShadow, softShadow } from "@/theme/shadows";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

// Shared, read-only bill views + pure bill helpers, reused by the owner
// payment-history and tenant-bills screens. The main billing screen keeps its
// own action-rich variants.

export type PaymentHistoryStatus = "ON_TIME" | "OVERDUE" | "UNPAID";

// ---------------------------------------------------------------- helpers

export function formatMoney(value: number) {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: 0, style: "currency" }).format(value / 100);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(value));
}

export function formatFullDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", hour: "numeric", minute: "2-digit", month: "short" }).format(new Date(value));
}

export function monthLabel(value: string) {
  const [year, month] = value.split("-").map((part) => Number(part));
  if (!year || !month) {
    return value;
  }
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

export function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}

function humanizeToken(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function dateOnlyKey(value: string) {
  return value.slice(0, 10);
}

export function paymentHistoryStatus(cycle: BillingCycle): PaymentHistoryStatus {
  if (cycle.status === "UNPAID") {
    return "UNPAID";
  }
  if (cycle.status === "OVERDUE") {
    return "OVERDUE";
  }
  if (cycle.paidAt && dateOnlyKey(cycle.paidAt) > dateOnlyKey(cycle.rentDueDate)) {
    return "OVERDUE";
  }
  return "ON_TIME";
}

export function billingCycleStatusDisplay(cycle: BillingCycle): {
  label: string;
  tone: "danger" | "muted" | "primary" | "success" | "warning";
} {
  if (cycle.status === "PAID" && paymentHistoryStatus(cycle) === "OVERDUE") {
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
  // Its own label rather than a humanized enum name. "Confirmation Pending"
  // reads as a system state; the owner needs to know a person is waiting on
  // them, and the tenant needs to know the bill is not theirs to act on.
  if (cycle.status === "CONFIRMATION_PENDING") {
    return { label: "Awaiting", tone: "warning" };
  }
  return { label: humanizeToken(cycle.status), tone: "primary" };
}

export function comparePaymentHistoryCycles(left: BillingCycle, right: BillingCycle) {
  const leftDate = left.paidAt ?? left.rentDueDate;
  const rightDate = right.paidAt ?? right.rentDueDate;
  const dateDifference = new Date(rightDate).getTime() - new Date(leftDate).getTime();
  if (dateDifference !== 0) {
    return dateDifference;
  }
  return (right.cycleNumber ?? 0) - (left.cycleNumber ?? 0);
}

// Newest first — used by the tenant-bills list (across months).
export function compareByPeriodDesc(left: BillingCycle, right: BillingCycle) {
  const diff = new Date(right.periodStartDate).getTime() - new Date(left.periodStartDate).getTime();
  if (diff !== 0) {
    return diff;
  }
  return (right.cycleNumber ?? 0) - (left.cycleNumber ?? 0);
}

// ---------------------------------------------------------------- components

/**
 * What the bill cost before discounts, and what the discounts came to overall.
 *
 * <p>{@code totalAmountPaise} is already net of discount, so the pre-discount
 * figure is the total plus it back. Stacked discounts need no special handling:
 * {@code discountAmountPaise} is the sum of every discount line, so one
 * percentage against the gross is the effective rate however many were applied —
 * which is the number a reader actually wants, rather than "10% then 5%".
 *
 * <p>Null when nothing was discounted, so callers render the plain total.
 */
export function discountBreakdown(cycle: BillingCycle): { grossPaise: number; percent: number } | null {
  if (!cycle.discountAmountPaise || cycle.discountAmountPaise <= 0) {
    return null;
  }
  // The token is added back too: the struck price is the bill before anything came off it.
  const grossPaise = cycle.totalAmountPaise + cycle.discountAmountPaise + bookingTokenPaise(cycle);
  if (grossPaise <= 0) {
    return null;
  }
  return { grossPaise, percent: Math.round((cycle.discountAmountPaise / grossPaise) * 100) };
}

/**
 * The payable figure, with the pre-discount price struck through beside it when
 * something was taken off — the shape every shopping app uses, because it says
 * "this is cheaper than it was" without the reader doing arithmetic.
 */
export function BillTotal({ cycle, size = 24 }: { cycle: BillingCycle; size?: number }) {
  const { colors, fonts, type } = useTheme();
  const discount = discountBreakdown(cycle);
  const token = bookingTokenPaise(cycle);

  return (
    <View style={{ gap: 2 }}>
      <GhostText ghostWidth={72} style={[type.eyebrow, { color: colors.kicker }]}>
        Total payable
      </GhostText>
      <View style={{ alignItems: "flex-end", flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        <GhostText
          ghostWidth={108}
          numberOfLines={1}
          style={{ color: colors.ink, fontFamily: fonts.display, fontSize: size, letterSpacing: -0.3 }}
        >
          {formatMoney(cycle.totalAmountPaise)}
        </GhostText>
        {discount ? (
          <>
            <FitText
              style={[type.caption, { color: colors.muted, textDecorationLine: "line-through" }]}
              numberOfLines={1}
            >
              {formatMoney(discount.grossPaise)}
            </FitText>
            <View style={{ backgroundColor: colors.jadeSoft, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
              <Text style={{ color: colors.jade, fontFamily: fonts.sansBold, fontSize: 11 }}>
                {discount.percent}% off
              </Text>
            </View>
          </>
        ) : null}
      </View>
      {/* The booking token already received, taken off the first bill (2026-10-28). */}
      {token > 0 ? <BookingTokenNote paise={token} /> : null}
    </View>
  );
}

/**
 * The status chip both bill lists use.
 *
 * <p>One component on purpose. The billing cards drew the plain caps-on-tint
 * pill while the payment history drew a tinted chip with a leading icon, so the
 * same cycle in the same state looked like two different kinds of thing
 * depending on which screen you reached it from.
 *
 * <p>The icon is not decoration: these chips sit in a list you scan, and the
 * glyph is what separates "Paid" from "Late Pay" before the colour registers.
 */
/**
 * Exported for the payment-claims screen, which shows the same kind of thing —
 * a settled/waiting/refused state on a row of money — and had drifted onto the
 * app's caps-on-tint {@code StatusPill} instead. Two chip shapes for one idea
 * made a claim and the bill it pays look like different species.
 */
export function BillingStatusBadge({
  background,
  color,
  icon: Icon,
  label,
}: {
  background: string;
  color: string;
  icon: ComponentType<LucideProps>;
  label: string;
}) {
  const { fonts } = useTheme();

  return (
    // Sizes to its label and nothing more. A MarqueeText here expanded to fill
    // the row it sits in — it wants a width to scroll within — which stretched
    // the chip across the whole billing card and squeezed the reference code
    // beside it out of sight. A plain Text is what the payment history always
    // used, and why that list rendered correctly.
    <View
      style={{
        alignItems: "center",
        alignSelf: "flex-start",
        backgroundColor: background,
        borderRadius: 999,
        flexDirection: "row",
        flexShrink: 0,
        gap: 4,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
      }}
    >
      <Icon color={color} size={13} strokeWidth={2.3} />
      <FitText numberOfLines={1} style={{ color, fontFamily: fonts.sansBold, fontSize: cardText(11) }}>
        {label}
      </FitText>
    </View>
  );
}

export function BillStatusPill({ cycle }: { cycle: BillingCycle }) {
  const { colors } = useTheme();
  const statusDisplay = billingCycleStatusDisplay(cycle);

  // Keeps the billing statuses — "Late Pay", "Not generated", anything
  // humanized off the enum — and only borrows the payment history's SHAPE. The
  // two lists answer different questions and their labels should not be forced
  // to match, just their treatment.
  const display =
    statusDisplay.tone === "success"
      ? { background: colors.successSoft, color: colors.successText, icon: CheckCircle2 }
      : statusDisplay.tone === "warning"
        ? { background: colors.warningSoft, color: colors.warningText, icon: Clock3 }
        : statusDisplay.tone === "danger"
          ? { background: colors.dangerSoft, color: colors.danger, icon: AlertTriangle }
          : statusDisplay.tone === "muted"
            ? { background: colors.surfaceSunken, color: colors.muted, icon: XCircle }
            // Everything still owing shares the blue, so the ICON is what tells
            // them apart — a clock for a bill whose date has not arrived, a
            // bill with a cross for one that is waiting to be paid.
            : {
                background: colors.primarySoft,
                color: colors.primaryDeep,
                icon: cycle.status === "UPCOMING" ? Clock3 : UnpaidBillGlyph,
              };

  return (
    <BillingStatusBadge
      background={display.background}
      color={display.color}
      icon={display.icon}
      label={statusDisplay.label}
    />
  );
}

type PaymentHistoryVisualState = "CANCELLED" | "LATE" | "OVERDUE" | "PAID" | "UNPAID" | "UPCOMING";

function dayNumber(value: string) {
  const [year, month, day] = dateOnlyKey(value).split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function istTodayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function daysBetween(from: string, to: string) {
  return dayNumber(to) - dayNumber(from);
}

export function paymentLateDays(cycle: BillingCycle) {
  if (!cycle.paidAt) {
    return 0;
  }
  return Math.max(0, daysBetween(cycle.rentDueDate, cycle.paidAt));
}

function paymentHistoryVisualState(cycle: BillingCycle): PaymentHistoryVisualState {
  if (cycle.status === "PAID") {
    return paymentLateDays(cycle) > 0 ? "LATE" : "PAID";
  }
  if (cycle.status === "CANCELLED") {
    return "CANCELLED";
  }

  // Upcoming is the bill's own state (not live yet), never a due date still
  // ahead: a live bill due in 5 days is Unpaid (user, 2026-11-24).
  if (cycle.status === "UPCOMING") {
    return "UPCOMING";
  }
  const dueInDays = daysBetween(istTodayKey(), cycle.rentDueDate);
  if (cycle.status === "OVERDUE" || dueInDays < 0) {
    return "OVERDUE";
  }
  return "UNPAID";
}

export function PaymentStatusBadge({ cycle }: { cycle: BillingCycle }) {
  const { colors, fonts } = useTheme();
  const state = paymentHistoryVisualState(cycle);
  const display =
    state === "PAID"
      ? { background: colors.successSoft, color: colors.successText, icon: CheckCircle2, label: "Paid" }
      : state === "LATE"
        ? { background: colors.warningSoft, color: colors.warningText, icon: Clock3, label: "Late" }
        : state === "UPCOMING"
          ? { background: colors.primarySoft, color: colors.primaryDeep, icon: Clock3, label: "Upcoming" }
          : state === "OVERDUE"
            ? { background: colors.dangerSoft, color: colors.danger, icon: AlertTriangle, label: "Overdue" }
            : state === "CANCELLED"
              ? { background: colors.surfaceSunken, color: colors.muted, icon: XCircle, label: "Cancelled" }
              : { background: colors.primarySoft, color: colors.primaryDeep, icon: UnpaidBillGlyph, label: "Unpaid" };
  return (
    <BillingStatusBadge
      background={display.background}
      color={display.color}
      icon={display.icon}
      label={display.label}
    />
  );
}

export function InfoBlock({ label, strong = false, value }: { label: string; strong?: boolean; value: string }) {
  const { colors, fonts, type } = useTheme();

  return (
    <View
      style={{
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: 12,
        borderWidth: 1,
        flex: 1,
        gap: 2,
        minWidth: 0,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <Text style={[type.caption, { color: colors.muted }]}>
        {label}
      </Text>
      <FitText
        numberOfLines={1}
        style={{
          color: colors.ink,
          fontFamily: strong ? fonts.display : fonts.sansBold,
          fontSize: strong ? 19 : 13,
          fontVariant: ["tabular-nums"],
          lineHeight: strong ? 23 : 18,
        }}
      >
        {value}
      </FitText>
    </View>
  );
}

function PaymentTimingFooter({ cycle }: { cycle: BillingCycle }) {
  const { colors, fonts } = useTheme();
  const state = paymentHistoryVisualState(cycle);
  const dueDelta = daysBetween(istTodayKey(), cycle.rentDueDate);
  const lateDays = paymentLateDays(cycle);

  const display =
    state === "LATE"
      ? {
          color: colors.warningText,
          icon: Clock3,
          label: `Paid ${lateDays} day${lateDays === 1 ? "" : "s"} late`,
        }
      : state === "PAID"
        ? { color: colors.successText, icon: CheckCircle2, label: "Paid on time" }
        : state === "UPCOMING"
          ? {
              color: colors.primaryDeep,
              icon: Clock3,
              label: dueDelta <= 0 ? "Due today" : `In ${dueDelta} day${dueDelta === 1 ? "" : "s"}`,
            }
          : state === "OVERDUE"
            ? {
                color: colors.danger,
                icon: AlertTriangle,
                label: `${Math.abs(dueDelta)} day${Math.abs(dueDelta) === 1 ? "" : "s"} overdue`,
              }
            : state === "CANCELLED"
              ? { color: colors.muted, icon: XCircle, label: "Bill cancelled" }
              : { color: colors.primaryDeep, icon: UnpaidBillGlyph, label: "Payment due today" };
  const Icon = display.icon;

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 5, justifyContent: "center" }}>
      <Icon color={display.color} size={13} strokeWidth={2.2} />
      <Text
        style={{
          color: display.color,
          fontFamily: fonts.sansBold,
          fontSize: 11,
          fontVariant: ["tabular-nums"],
        }}
      >
        {display.label}
      </Text>
    </View>
  );
}

// Payment-history row: tenant, reference, amount, due + payment dates.
export function PaymentHistoryRow({ cycle }: { cycle: BillingCycle }) {
  const { colors, fonts, type } = useTheme();
  const tenantName = cycle.tenantNameSnapshot || `Tenant ${shortId(cycle.tenantUserId)}`;

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.md }}>
        <View style={{ alignItems: "center", height: 44, justifyContent: "center", width: 40 }}>
          <ReceiptText color={colors.ink} size={28} strokeWidth={2} />
        </View>

        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <CardNameRow rowStyle={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" }}>
            <FitText numberOfLines={1} style={[smallerCardText(type.eyebrow), { color: colors.kicker, flex: 1 }]}>
              {cycle.referenceCode}
            </FitText>
            <CardStatus><PaymentStatusBadge cycle={cycle} /></CardStatus>
          </CardNameRow>
          <FitText
            numberOfLines={1}
            style={{ color: colors.ink, fontFamily: fonts.display, fontSize: cardText(22), lineHeight: 27 }}
          >
            {cardName(tenantName)}
          </FitText>
          <FitText numberOfLines={1} style={[smallerCardText(type.caption), { color: colors.muted }]}>
            {billTitle(cycle)} · {cycle.tenancyReferenceCode ?? shortId(cycle.tenancyId)}
          </FitText>
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <InfoBlock label="Amount" strong value={formatMoney(cycle.totalAmountPaise)} />
        <InfoBlock label="Due date" value={formatFullDate(cycle.rentDueDate)} />
      </View>
      <InfoBlock label="Payment date" value={cycle.paidAt ? formatFullDate(cycle.paidAt) : "Not paid yet"} />

      <PaymentTimingFooter cycle={cycle} />
    </View>
  );
}

/** Read-only cancellation note, matching the boundary-labelled damage note. */
export function BillCancellationReason({ reason }: { reason: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surfaceSunken, borderColor: colors.border, borderRadius: 8, borderWidth: 1.5, marginTop: spacing.xs, padding: spacing.md }}>
      <View pointerEvents="none" style={{ left: 10, position: "absolute", top: -9 }}>
        <View style={{ backgroundColor: colors.surface, height: 8.25, left: 0, position: "absolute", right: 0, top: 0 }} />
        <View style={{ backgroundColor: colors.surfaceSunken, bottom: 0, left: 0, position: "absolute", right: 0, top: 8.25 }} />
        <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.3, lineHeight: 16, paddingHorizontal: 5 }}>Reason</Text>
      </View>
      <Text selectable style={[type.description, { color: colors.muted }]}>{reason}</Text>
    </View>
  );
}

// Read-only bill card: reference, status, tenant, amount, due date, period.
export function BillCard({ cycle }: { cycle: BillingCycle }) {
  const { colors, fonts, type } = useTheme();
  const tenantName = cycle.tenantNameSnapshot || `Tenant ${shortId(cycle.tenantUserId)}`;
  const overdue = cycle.status === "OVERDUE";

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.md }}>
        <View style={{ alignItems: "center", height: 44, justifyContent: "center", width: 40 }}>
          <ReceiptText color={colors.ink} size={29} strokeWidth={2} />
        </View>

        <View style={{ flex: 1, gap: spacing.sm, minWidth: 0 }}>
          <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" }}>
            <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
              <FitText numberOfLines={1} style={[smallerCardText(type.eyebrow), { color: colors.kicker }]}>
                {cycle.referenceCode}
              </FitText>
              <FitText
                numberOfLines={2}
                style={{ color: colors.ink, fontFamily: fonts.display, fontSize: cardText(21), lineHeight: 25 }}
              >
                {cardName(tenantName)}
              </FitText>
              <View style={{ marginTop: spacing.xs }}>
                <BillTotal cycle={cycle} size={30} />
              </View>
            </View>

            <View style={{ alignItems: "flex-end", gap: spacing.sm, marginRight: -spacing.xs }}>
              {NAME_UNDER_STATUS ? null : <PaymentStatusBadge cycle={cycle} />}
              {/* The calendar sits small beside "Due date" (sentence case), and the date centres
              under the words alone: its paddingLeft 15 is the icon (11) plus the gap (4)
              (user, 2026-11-24). */}
              <View style={{ alignItems: "center", gap: 3 }}>
                <View style={{ alignItems: "center", flexDirection: "row", gap: 4 }}>
                  <CalendarDays color={overdue ? colors.danger : colors.kicker} size={11} strokeWidth={2.4} />
                  <Text style={[smallerCardText(type.eyebrow), { color: colors.kicker, letterSpacing: 0, textTransform: "none" }]}>Due date</Text>
                </View>
                <Text
                  style={{
                    color: overdue ? colors.danger : colors.ink,
                    fontFamily: fonts.sansBold,
                    fontSize: cardText(14),
                    paddingLeft: 15,
                  }}
                >
                  {formatDate(cycle.rentDueDate)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* Full-width rule and period: both belong to the whole bill, not only
          to the text column beside the receipt icon. */}
      <View style={{ backgroundColor: colors.border, height: 1 }} />

      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        {cycle.category === "RENT_CYCLE" ? (
          <RefreshCw color={colors.primary} size={17} strokeWidth={2.1} />
        ) : (
          <ReceiptText color={colors.primary} size={17} strokeWidth={2.1} />
        )}
        <FitText numberOfLines={2} style={[smallerCardText(type.body), { color: colors.muted, flex: 1, fontSize: cardText(13), lineHeight: 18 }]}>
          {billTitle(cycle)}
        </FitText>
        {/* The status ends the period's row, so the card's contents start level with the icon (user, 2026-11-01). */}
        {NAME_UNDER_STATUS ? <PaymentStatusBadge cycle={cycle} /> : null}
      </View>

      {/* Why it was cancelled, kept on the bill so it does not just turn grey. */}
      {cycle.status === "CANCELLED" && cycle.cancellationReason ? (
        <BillCancellationReason reason={cycle.cancellationReason} />
      ) : null}

    </View>
  );
}
