import { useState } from "react";
import { Text, View } from "react-native";

import { BarList } from "@/components/charts/bar-list";
import { CardEmptyState, ChartCard, ChartToggle } from "@/components/charts/chart-card";
import { Donut } from "@/components/charts/donut";
import { Meter } from "@/components/charts/meter";
import { OrderedColumns } from "@/components/charts/ordered-columns";
import { SegmentedBar } from "@/components/charts/segmented-bar";
import { HeroFigure, StatTile } from "@/components/charts/stat-tile";
import { bills, moneyDelta, partValue } from "@/features/analytics/cards/card-helpers";
import { compactPaise, formatPaise, percentOf } from "@/features/analytics/format";
import type { CardProps } from "@/features/analytics/registry";
import { figureOf, partOf } from "@/features/analytics/types";
import { ActionButton } from "@/features/owner/owner-ui";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useChartPalette } from "@/theme/chart-colors";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const value = partValue;

export function DuesCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  const parts = [
    { color: palette.status.critical, key: "OVERDUE", label: "Overdue" },
    { color: palette.status.serious, key: "DUE_NOW", label: "Due now" },
    { color: palette.status.warning, key: "DUE_THIS_WEEK", label: "This week" },
    { color: palette.status.neutral, key: "LATER", label: "Later" },
  ].map((part) => ({ ...part, value: value(metric, part.key), valueText: formatPaise(value(metric, part.key)) }));
  return (
    <ChartCard
      emptyText="Nothing due right now"
      info={[
        "Money tenants owe you right now.",
        "Overdue: the last day to pay has passed.",
        "Due now: the bill is due and the tenant still has grace days left.",
        "This week: due in the next 7 days.",
        "Later: due after that, including next month's bills already made.",
        // Formulas like Finance's (P3.12.a, 2026-11-27).
        { formula: ["Due", "=", "Overdue + Due now + This week + Later"] },
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Dues"
    >
      <HeroFigure suffix="due" value={formatPaise(figureOf(metric, "total")?.value ?? 0)} />
      <SegmentedBar accessibilityLabel={parts.map((part) => `${part.label} ${part.valueText}`).join(", ")} segments={parts} />
    </ChartCard>
  );
}

const AGEING = [
  { key: "D1_7", label: "1–7d" },
  { key: "D8_15", label: "8–15d" },
  { key: "D16_30", label: "16–30d" },
  { key: "D31_60", label: "31–60d" },
  { key: "D60_PLUS", label: "60+d" },
];

export function OverdueAgeingCard({ metric, onRetry }: CardProps) {
  const [mode, setMode] = useState<"amount" | "count">("amount");
  const buckets = AGEING.map((bucket) => {
    const part = partOf(metric, bucket.key);
    return { key: bucket.key, label: bucket.label, value: mode === "amount" ? part?.value ?? 0 : part?.count ?? 0 };
  });
  return (
    <ChartCard
      emptyText="No overdue bills"
      info={[
        "Overdue bills, grouped by how many days late they are.",
        { formula: ["Days late", "=", "Today − Last day to pay"], note: "Switch between the money owed and the number of bills, and tap a column to see its number." },
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Overdue ageing"
      trailing={<ChartToggle onChange={setMode} options={[{ key: "amount", label: "Amount" }, { key: "count", label: "Count" }]} value={mode} />}
    >
      <OrderedColumns
        accessibilityLabel={buckets.map((bucket) => `${bucket.label} ${mode === "amount" ? formatPaise(bucket.value) : bills(bucket.value)}`).join(", ")}
        buckets={buckets}
        formatTick={mode === "amount" ? (tick) => (tick === 0 ? "₹0" : compactPaise(tick)) : (tick) => String(tick)}
        formatValue={mode === "amount" ? formatPaise : bills}
        integer={mode === "count"}
      />
    </ChartCard>
  );
}

export function UpiClaimsCard({ metric, onRetry }: CardProps) {
  const { colors, fonts } = useTheme();
  const router = useGuardedRouter();
  const claims = figureOf(metric, "claims")?.value ?? 0;
  return (
    <ChartCard onRetry={onRetry} sampleSize={metric.sampleSize} status={metric.status} title="UPI claims to check">
      {claims === 0 ? (
        // An empty state inside the card, not a bare line (user, 2026-11-22).
        <CardEmptyState text="Nothing waiting for your check" />
      ) : (
        // The amount leads, the count under it, and a Review button sized to its
        // word rather than half the card (user, 2026-11-23).
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <HeroFigure value={formatPaise(figureOf(metric, "amount")?.value ?? 0)} />
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>
              {`${claims} ${claims === 1 ? "claim" : "claims"} waiting on you`}
            </Text>
          </View>
          <View style={{ flexDirection: "row", width: 116 }}>
            <ActionButton compact label="Review" onPress={() => router.push("/owner-payment-claims")} variant="outline" />
          </View>
        </View>
      )}
    </ChartCard>
  );
}

export function CollectionRateCard({ compareLabel, metric, onRetry }: CardProps) {
  const collected = figureOf(metric, "collected");
  const billed = figureOf(metric, "billed");
  const rate = percentOf(collected?.value ?? 0, billed?.value ?? 0);
  const previousRate = collected?.previous != null && billed?.previous ? percentOf(collected.previous, billed.previous) : null;
  const points = rate !== null && previousRate !== null ? rate - previousRate : null;
  return (
    <ChartCard
      info={[
        "Bills in this period that are already due.",
        "Collected: how much tenants have paid on those bills.",
        { formula: ["Collection rate", "=", { over: ["Collected", "Billed"] }, "× 100"] },
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Collections"
      tooFewText={`${bills(metric.sampleSize)} so far, too few to compare`}
    >
      <HeroFigure delta={moneyDelta(collected?.value ?? 0, collected?.previous, compareLabel, true)} value={formatPaise(collected?.value ?? 0)} />
      <Meter
        caption={`of ${formatPaise(billed?.value ?? 0)} billed`}
        fraction={rate === null ? 0 : rate / 100}
        label="Collection rate"
        trailingCaption={points ? `${points > 0 ? "▲" : "▼"} ${Math.abs(points)} pts` : null}
        trailingTone={points ? (points > 0 ? "good" : "bad") : "neutral"}
        valueText={rate === null ? "—" : `${rate}%`}
      />
    </ChartCard>
  );
}

export function StatusMixCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  const cancelled = figureOf(metric, "cancelled")?.value ?? 0;
  const slices = [
    { color: palette.status.good, key: "PAID", label: "Paid" },
    { color: palette.status.warning, key: "UNPAID", label: "Unpaid" },
    { color: palette.status.critical, key: "OVERDUE", label: "Overdue" },
    { color: palette.status.info, key: "CONFIRMATION_PENDING", label: "Awaiting check" },
    { color: palette.status.neutral, key: "UPCOMING", label: "Upcoming" },
  ].map((slice) => ({ ...slice, value: value(metric, slice.key), valueText: String(value(metric, slice.key)) }));
  return (
    <ChartCard
      footnote={cancelled > 0 ? `${cancelled} cancelled ${cancelled === 1 ? "bill" : "bills"} not counted` : null}
      info={["Every bill in this period, by its status today.", "Awaiting check: the tenant says they paid, and you need to confirm it.", "Cancelled bills are not counted."]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Bill status"
    >
      <Donut accessibilityLabel={slices.map((slice) => `${slice.label} ${slice.value}`).join(", ")} centerLabel={metric.sampleSize === 1 ? "bill" : "bills"} centerValue={String(metric.sampleSize)} slices={slices} />
    </ChartCard>
  );
}

export function CollectionsByModeCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  const received = figureOf(metric, "received")?.value ?? 0;
  const payments = figureOf(metric, "payments")?.value ?? 0;
  const unrecorded = figureOf(metric, "unrecorded")?.value ?? 0;
  const slices = [
    { color: palette.series[0], key: "UPI", label: "UPI" },
    { color: palette.series[1], key: "CASH", label: "Cash" },
    { color: palette.series[2], key: "CARD", label: "Card" },
    { color: palette.series[3], key: "CHEQUE", label: "Cheque" },
    { color: palette.other, key: "OTHER", label: "Other" },
  ].map((slice) => ({ ...slice, value: value(metric, slice.key), valueText: `${percentOf(value(metric, slice.key), received) ?? 0}%` }));
  return (
    <ChartCard
      footnote={unrecorded > 0 ? `${formatPaise(unrecorded)} paid with no recorded mode is not shown` : null}
      info={[
        "Money you received in this period, by how it was paid.",
        { formula: ["A mode's share", "=", { over: ["Received that way", "All money received"] }, "× 100"] },
        "It counts by the day the money came in, so it can differ from the Collections card.",
        "Cash is always confirmed with a code from the tenant.",
        "Bills marked paid without a payment record have no payment mode, so they are left out.",
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Collections by mode"
    >
      <Donut accessibilityLabel={slices.map((slice) => `${slice.label} ${slice.valueText}`).join(", ")} centerLabel={payments === 1 ? "payment" : "payments"} centerValue={String(payments)} slices={slices} />
    </ChartCard>
  );
}

export function BillTypesCard({ metric, metrics, onRetry }: CardProps) {
  const { colors, fonts } = useTheme();
  const palette = useChartPalette();
  const reasons = metrics.get("billing.one_off_reasons");
  const segments = [
    { color: palette.series[0], key: "RENT_CYCLE", label: "Rent" },
    { color: palette.series[1], key: "ONE_OFF", label: "One-off" },
  ].map((segment) => ({ ...segment, value: value(metric, segment.key), valueText: formatPaise(value(metric, segment.key)) }));
  return (
    <ChartCard
      info={["Rent bills and one-off bills made in this period.", "Top one-off reasons: the most common one-off charges, grouped by name."]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Rent vs one-off bills"
    >
      <SegmentedBar accessibilityLabel={segments.map((segment) => `${segment.label} ${segment.valueText}`).join(", ")} segments={segments} />
      {reasons && reasons.status === "OK" && reasons.parts.length > 0 ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansSemiBold, fontSize: 12 }}>Top one-off reasons</Text>
          <BarList
            rows={reasons.parts.map((part) => ({
              // Other is a lighter tint of the same orange: it is part of the One-off share above (user, 2026-11-22).
              color: part.key === "OTHER" ? `${palette.series[1]}80` : palette.series[1],
              key: part.key,
              // Every one-off charge outside the top reasons, so the rows add up to the One-off total.
              // A damage reason stops at its bill id, the item overflowed (user, 2026-11-22).
              label: part.key === "OTHER" ? "Other one-off bills" : oneOffReasonLabel(part.label ?? part.key),
              value: part.value,
              valueText: formatPaise(part.value),
            }))}
            // Each reason's share of all one-off bills (user, 2026-11-22).
            total={value(metric, "ONE_OFF")}
          />
        </View>
      ) : null}
    </ChartCard>
  );
}

export function TimelinessCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  // Two outcomes only (owner's correction, 2026-09-27): the due date is the last
  // day of the payment window, and a bill cannot be paid before it opens.
  const segments = [
    { color: palette.status.good, key: "ON_TIME", label: "On time" },
    { color: palette.status.critical, key: "LATE", label: "Late" },
  ].map((segment) => ({ ...segment, value: value(metric, segment.key), valueText: String(value(metric, segment.key)) }));
  return (
    <ChartCard
      info={[
        "Rent bills paid in this period. One-off bills are left out because they never go overdue.",
        "On time: paid on or before the last day to pay. Late: paid after it.",
        { formula: ["Last day to pay", "=", "Due date + Grace days"] },
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="When tenants pay"
      tooFewText={`${metric.sampleSize} paid so far, too few to compare`}
    >
      <SegmentedBar accessibilityLabel={segments.map((segment) => `${segment.label} ${segment.valueText}`).join(", ")} legendColumns={1} segments={segments} />
    </ChartCard>
  );
}

export function FeesCard({ compareLabel, metric, onRetry }: CardProps) {
  const lateFees = figureOf(metric, "late_fees");
  const discounts = figureOf(metric, "discounts");
  const lateBills = figureOf(metric, "late_fee_bills")?.value ?? 0;
  const discountBills = figureOf(metric, "discount_bills")?.value ?? 0;
  return (
    <ChartCard
      info={[
        "Late fees and discounts on bills in this period.",
        { formula: ["Late fee", "=", "Days late × Late fee per day"], note: "One-off bills never carry a late fee." },
        { formula: ["Discounts given", "=", "Discounts added − Discounts reverted"] },
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Late fees and discounts"
    >
      <View style={{ gap: spacing.sm }}>
        <StatTile caption={`on ${bills(lateBills)}`} delta={moneyDelta(lateFees?.value ?? 0, lateFees?.previous, compareLabel, false)} label="Late fees charged" value={formatPaise(lateFees?.value ?? 0)} />
        <StatTile caption={`on ${bills(discountBills)}`} delta={moneyDelta(discounts?.value ?? 0, discounts?.previous, compareLabel, false)} label="Discounts given" value={formatPaise(discounts?.value ?? 0)} />
      </View>
    </ChartCard>
  );
}

/** "Damage DMG-2026-000290: AC (D3)" reads as "Damage DMG-2026-000290": the item made the line overflow. */
function oneOffReasonLabel(label: string) {
  return /^Damage DMG-/.test(label) ? label.split(":")[0].trim() : label;
}
