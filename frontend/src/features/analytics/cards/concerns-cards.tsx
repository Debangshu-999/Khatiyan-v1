import { View } from "react-native";

import { BarList } from "@/components/charts/bar-list";
import { ChartCard } from "@/components/charts/chart-card";
import { LineChart } from "@/components/charts/line-chart";
import { OrderedColumns } from "@/components/charts/ordered-columns";
import { HeroFigure, StatTile } from "@/components/charts/stat-tile";
import { moneyDelta, partValue } from "@/features/analytics/cards/card-helpers";
import { TwoCountsCard } from "@/features/analytics/cards/tenants-cards";
import { formatDuration, percentOf } from "@/features/analytics/format";
import { bucketLabel } from "@/features/analytics/period";
import type { CardProps } from "@/features/analytics/registry";
import { figureOf, type MetricResult } from "@/features/analytics/types";
import { useChartPalette } from "@/theme/chart-colors";
import { spacing } from "@/theme/spacing";

/**
 * The Concerns division (P1.2, spec §5.5, 2026-11-25), built from the same chart
 * pieces as Billing, Finance and Tenancy. Times arrive as whole minutes.
 */

const figure = (metric: MetricResult, key: string) => figureOf(metric, key)?.value ?? 0;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const concerns = (n: number) => plural(n, "concern", "concerns");

const AGES = [
  { key: "UNDER_1_DAY", label: "<1 day" },
  { key: "D1_3", label: "1–3 days" },
  { key: "D4_7", label: "4–7 days" },
  { key: "D8_PLUS", label: "8+ days" },
];

/** The ConcernCategory codes in plain words. */
const CATEGORY_LABELS: Record<string, string> = {
  CLEANING: "Cleaning",
  ELECTRICITY: "Electricity",
  LIFT: "Lift",
  MAINTENANCE: "Maintenance",
  MESS: "Mess and food",
  NOISE: "Noise",
  OTHER: "Other",
  PAYMENT: "Payment",
  SECURITY: "Security",
  WATER: "Water",
  WIFI: "Wi-Fi",
};

/** Open concerns by how long they have waited, right now. */
export function OpenAgeingCard({ metric, onRetry }: CardProps) {
  const buckets = AGES.map((age) => ({ ...age, value: partValue(metric, age.key) }));
  return (
    <ChartCard
      emptyText="No open concerns right now"
      info={[
        "Concerns not sorted out yet, grouped by how long ago they were raised.",
        "Open, under review and in progress all count. Resolved and closed ones do not.",
        "Tap a column to see its number.",
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Open concerns by age"
    >
      <HeroFigure suffix="open" value={String(figure(metric, "open"))} />
      <OrderedColumns
        accessibilityLabel={buckets.map((bucket) => `${bucket.label} ${concerns(bucket.value)}`).join(", ")}
        buckets={buckets}
        formatTick={(tick) => String(tick)}
        formatValue={concerns}
        integer
      />
    </ChartCard>
  );
}

/** Raised against resolved, by month or as two tiles for a single month. */
export function RaisedVsResolvedCard(props: CardProps) {
  return (
    <TwoCountsCard
      {...props}
      aGood={false}
      aKey="raised"
      aLabel="Raised"
      bKey="resolved"
      bLabel="Resolved"
      emptyText="No concerns raised or resolved in this period"
      info={[
        "Raised: concerns tenants raised.",
        "Resolved: concerns sorted out, whenever they were raised.",
        "The number under each month is raised minus resolved. Above zero means the list grew.",
      ]}
      title="Raised and resolved"
    />
  );
}

/** A y-axis label: minutes under an hour, hours under a day, days past 24 h (user, 2026-11-25). */
export function durationTick(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h`;
  return `${Math.round((minutes / (24 * 60)) * 10) / 10}d`;
}

/** Each bucket's median minutes as a line; a bucket with none breaks it. */
function MedianLine({ metric, none, period }: { metric: MetricResult; none: string; period: CardProps["period"] }) {
  const buckets = metric.series.map((point) => ({
    key: point.from,
    label: bucketLabel(point.from, point.to, period.bucket),
    value: point.values.median ?? null,
  }));
  return (
    <LineChart
      accessibilityLabel={buckets.map((bucket) => `${bucket.label} ${bucket.value === null ? none : formatDuration(bucket.value)}`).join(", ")}
      buckets={buckets}
      formatTick={durationTick}
      formatValue={formatDuration}
    />
  );
}

/** How long tenants wait before someone acts on a concern. */
export function ResponseTimeCard({ compareLabel, metric, onRetry, period }: CardProps) {
  const median = figureOf(metric, "median");
  const average = figureOf(metric, "average_median");
  const answered = figure(metric, "answered");
  const waiting = figure(metric, "waiting");
  // Each month's median as a line, the average of those medians under it (user,
  // 2026-11-25). A single month keeps its one median.
  const trend = metric.series.length > 1;
  return (
    <ChartCard
      emptyText="No concerns raised in this period"
      footnote={`${plural(answered, "concern", "concerns")} picked up${waiting > 0 ? ` · ${waiting} still waiting` : ""}`}
      info={[
        { formula: ["Response time", "=", "First action − Raised at"], note: "The first action is when someone was assigned, started work or resolved it, whichever came first." },
        "Concerns raised in this period. One nobody has acted on yet counts as still waiting.",
        "Median: the middle value. Half were picked up quicker, half slower. It shows past 5 concerns.",
        ...(trend
          ? [
              "The line shows each month's median. A month where nothing was picked up has no point.",
              "Average median: the monthly medians added up and divided by the number of months. A quiet month counts as much as a busy one.",
            ]
          : []),
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Response time"
      tooFewText={`${plural(answered, "concern", "concerns")} picked up. The median shows past 5 concerns`}
    >
      {trend ? (
        <View style={{ gap: spacing.sm }}>
          <MedianLine metric={metric} none="none picked up" period={period} />
          {average ? <HeroFigure suffix="average median" value={formatDuration(average.value)} /> : null}
        </View>
      ) : median ? (
        <HeroFigure delta={moneyDelta(median.value, median.previous, compareLabel, false)} suffix="median" value={formatDuration(median.value)} />
      ) : null}
    </ChartCard>
  );
}

/**
 * How long concerns take to resolve. Over more than a month: each month's median
 * as a line, with the average of those medians and the slowest 10% under it
 * (user, 2026-11-25). A single month: the median and the slowest 10%.
 */
export function ResolutionTimeCard({ compareLabel, metric, onRetry, period }: CardProps) {
  const median = figureOf(metric, "median");
  const average = figureOf(metric, "average_median");
  const p90 = figureOf(metric, "p90");
  const resolved = figure(metric, "resolved");
  const trend = metric.series.length > 1;
  const slowest = p90 ? (
    <StatTile delta={moneyDelta(p90.value, p90.previous, compareLabel, false)} label="Slowest 10%" value={formatDuration(p90.value)} />
  ) : (
    <StatTile caption="Shows past 10 concerns" label="Slowest 10%" muted value="–" />
  );
  return (
    <ChartCard
      emptyText="No concerns resolved in this period"
      footnote={`${plural(resolved, "concern", "concerns")} resolved`}
      info={[
        { formula: ["Resolution time", "=", "Resolved at − Raised at"], note: "Concerns resolved for the first time in this period. Reopening one does not change it." },
        "Median: the middle value. Half were resolved quicker, half slower. It shows past 5 concerns.",
        "Slowest 10%: 1 in 10 took at least this long. It shows past 10 concerns.",
        ...(trend
          ? [
              "The line shows each month's median. A month where nothing was resolved has no point.",
              "Average median: the monthly medians added up and divided by the number of months. A quiet month counts as much as a busy one.",
            ]
          : []),
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Resolution time"
      tooFewText={`${plural(resolved, "concern", "concerns")} resolved. The median shows past 5 concerns`}
    >
      {trend ? (
        <View style={{ gap: spacing.sm }}>
          <MedianLine metric={metric} none="nothing resolved" period={period} />
          {average ? <StatTile label="Average median" value={formatDuration(average.value)} /> : null}
          {slowest}
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {median ? (
            <StatTile delta={moneyDelta(median.value, median.previous, compareLabel, false)} label="Median" value={formatDuration(median.value)} />
          ) : null}
          {slowest}
        </View>
      )}
    </ChartCard>
  );
}

/** What tenants raise concerns about, largest first. */
export function CategoriesCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  return (
    <ChartCard
      emptyText="No concerns raised in this period"
      info={["Concerns raised in this period, by the type the tenant picked.", "Each bar is its share of all concerns raised."]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="What concerns are about"
    >
      <BarList
        rows={metric.parts.map((part) => ({
          color: part.key === "OTHER" ? palette.other : palette.series[0],
          key: part.key,
          label: CATEGORY_LABELS[part.key] ?? "Other",
          value: part.value,
          valueText: String(part.value),
        }))}
      />
    </ChartCard>
  );
}

/** "25%" past 5 concerns, else "2 of 3": a rate means little on a handful. */
function rateText(part: number, whole: number) {
  const percent = percentOf(part, whole);
  return whole >= 5 && percent !== null ? `${percent}%` : `${part} of ${whole}`;
}

/** Escalated of raised, and reopened of resolved. */
export function EscalationsReopensCard({ metric, onRetry }: CardProps) {
  const escalated = figure(metric, "escalated");
  const raised = figure(metric, "raised");
  const reopened = figure(metric, "reopened");
  const resolved = figure(metric, "resolved");
  return (
    <ChartCard
      emptyText="No concerns raised or resolved in this period"
      info={[
        { formula: ["Escalated", "=", "Raised that ever escalated ÷ Raised"], note: "A concern escalates when nobody picks it up for a day, or when a taken one is still in progress after 5 days." },
        { formula: ["Reopened", "=", "Resolved that were reopened ÷ Resolved"], note: "A tenant can reopen a concern within a few days of it being resolved." },
        "Each shows as a percentage past 5 concerns, and as a count before that.",
      ]}
      onRetry={onRetry}
      sampleSize={raised + resolved}
      status={raised + resolved === 0 ? "NO_DATA" : "OK"}
      title="Escalations and reopens"
    >
      <View style={{ gap: spacing.sm }}>
        <StatTile caption={`${escalated} of ${concerns(raised)} raised`} label="Escalated" muted={raised === 0} value={raised === 0 ? "–" : rateText(escalated, raised)} />
        <StatTile caption={`${reopened} of ${concerns(resolved)} resolved`} label="Reopened" muted={resolved === 0} value={resolved === 0 ? "–" : rateText(reopened, resolved)} />
      </View>
    </ChartCard>
  );
}

/** Who resolved concerns, most first, with their median time. Owner only. */
export function StaffPerformanceCard({ metric, onRetry }: CardProps) {
  const palette = useChartPalette();
  return (
    <ChartCard
      emptyText="No concerns resolved in this period"
      info={[
        "Who resolved concerns in this period.",
        "The number is how many each person resolved. The time in brackets is their middle time: half of their concerns took less, half took more.",
        "Only you can see this card.",
      ]}
      onRetry={onRetry}
      sampleSize={metric.sampleSize}
      status={metric.status}
      title="Who resolved concerns"
    >
      <BarList
        rows={metric.parts.map((part, index) => ({
          color: palette.series[index === 0 ? 0 : 1],
          key: part.key,
          label: part.key === "OWNER" ? "You" : part.label ?? "Former staff",
          value: part.count ?? 0,
          // "3 resolved (1.6 days)": the median time in brackets (user, 2026-11-25).
          valueText: `${part.count ?? 0} resolved (${formatDuration(part.value)})`,
        }))}
        showShare={false}
      />
    </ChartCard>
  );
}
