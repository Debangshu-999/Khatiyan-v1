import { useRef, useState, type ReactNode } from "react";
import { Modal, Pressable, Text, useWindowDimensions, View } from "react-native";
import { ChevronDown, Info } from "lucide-react-native";
import Svg, { Rect } from "react-native-svg";

import { LoadFailedCard } from "@/components/load-failed";
import { useModalOrigin } from "@/components/anchored-dropdown";
import { AnimatedPressable } from "@/components/animated-pressable";
import { InfoModal } from "@/components/info-modal";
import { GhostText, useIsSkeleton } from "@/components/skeleton-boundary";
import { Skeleton } from "@/components/skeletons/primitives";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

type MetricStatus = "OK" | "TOO_FEW" | "NO_DATA" | "UNAVAILABLE";

/** A division inside a formula, drawn as a fraction: top over bottom with a rule between. */
export type FormulaFraction = { over: [string, string] };

/**
 * One formula in a card's ⓘ modal, read left to right, e.g.
 * {@code ["Profit margin", "=", { over: ["Profit", "Income"] }, "× 100"]}, with
 * an optional plain-words note beneath it.
 */
export type InfoFormula = { formula: (string | FormulaFraction)[]; note?: string };

/** A line of a card's ⓘ modal: plain text ("Term: meaning" or a lead sentence), or a formula. */
export type InfoPoint = string | InfoFormula;

/**
 * The shell every analytics card shares: title, the ⓘ points, one optional
 * control, and the four states a metric can be in. Inside a SkeletonBoundary
 * the body becomes one block, so no sample figure can leak into a loading screen.
 */
export function ChartCard({
  children,
  emptyText = "No data for this period",
  footnote,
  info,
  onRetry,
  sampleSize,
  status,
  title,
  tooFewText,
  trailing,
}: {
  children: ReactNode;
  emptyText?: string;
  footnote?: string | null;
  info?: InfoPoint[];
  onRetry?: () => void;
  sampleSize: number;
  status: MetricStatus;
  title: string;
  tooFewText?: string;
  trailing?: ReactNode;
}) {
  const { colors, fonts, type } = useTheme();
  const skeleton = useIsSkeleton();
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    // The app's card depth (user, 2026-11-22): shadow, a hairline, room inside.
    <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, gap: 10, padding: spacing.md, ...cardShadow(colors.shadow) }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs, minHeight: 24 }}>
        <GhostText ghostWidth="45%" style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>
          {title}
        </GhostText>
        {info && !skeleton ? (
          <AnimatedPressable accessibilityLabel={`About ${title}`} accessibilityRole="button" hitSlop={10} onPress={() => setInfoOpen(true)}>
        <CircleHelp color={colors.muted} size={15} strokeWidth={2} />
          </AnimatedPressable>
        ) : null}
        {trailing && !skeleton && status === "OK" ? <View style={{ marginLeft: "auto" }}>{trailing}</View> : null}
      </View>

      {skeleton ? (
        <Skeleton height={96} radius={radii.sm} />
      ) : status === "OK" ? (
        children
      ) : status === "TOO_FEW" ? (
        <Text style={[type.description, { color: colors.muted }]}>{tooFewText ?? `${sampleSize} so far, too few to compare`}</Text>
      ) : status === "NO_DATA" ? (
        <CardEmptyState text={emptyText} />
      ) : (
        <LoadFailedCard onReload={() => onRetry?.()} />
      )}

      {footnote && !skeleton && status === "OK" ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 16, color: colors.muted }}>{footnote}</Text>
      ) : null}

      {infoOpen && info ? (
        <InfoModal bottomUp onClose={() => setInfoOpen(false)} title={title}>
          <InfoPoints points={info} />
        </InfoModal>
      ) : null}
    </View>
  );
}

/**
 * An empty card (user, 2026-11-22): a small empty state inside the card, not a
 * bare line. A soft box with a pale chart drawing and the card's empty words.
 */
export function CardEmptyState({ text }: { text: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderCurve: "continuous",
        borderRadius: 12,
        gap: 6,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
      }}
    >
      <EmptyChartArt size={44} />
      <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

/** Three pale bars on a baseline, and a soft dash where the figures would be. */
function EmptyChartArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      <Rect fill="#DCE6F5" height={14} rx={3} width={8} x={8} y={24} />
      <Rect fill="#C9D8F2" height={22} rx={3} width={8} x={20} y={16} />
      <Rect fill="#9DB6E3" height={30} rx={3} width={8} x={32} y={8} />
      <Rect fill="#9AA6B8" height={2.6} rx={1.3} width={40} x={4} y={39} />
    </Svg>
  );
}

/**
 * A card's ⓘ explanation, without bullets. A point written "Term: meaning" gets
 * the term as its own bold sub-title with the meaning beneath it; a point with
 * no term is a plain lead sentence. Formulas sit in grey boxes under one "How it
 * is calculated" sub-title, placed where the first formula is.
 *
 * <p>Three steps of ink so the modal reads top-down: the modal's title in full
 * ink, sub-titles and formulas a shade softer, the explanations softer again.
 */
/**
 * The analytics info style: "Term: meaning" as a bold sub-heading over its text,
 * formulas under "How it is calculated". Shared with other explainers since
 * P3.12.b (2026-11-27): manager permissions, upcoming notices, upload rules.
 */
export function InfoPoints({ points }: { points: InfoPoint[] }) {
  const { colors, fonts } = useTheme();
  const firstFormula = points.findIndex((point) => typeof point !== "string");
  const subtitle = { color: colors.neutralText, fontFamily: fonts.displaySoft, fontSize: 15 };
  const body = { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 21 };
  return (
    <View style={{ gap: spacing.md }}>
      {points.map((point, index) => {
        if (typeof point !== "string") {
          return (
            <View key={index} style={{ gap: spacing.xs }}>
              {index === firstFormula ? <Text style={subtitle}>How it is calculated</Text> : null}
              <Formula parts={point.formula} />
              {point.note ? <Text style={body}>{point.note}</Text> : null}
            </View>
          );
        }
        const match = /^([^:]{1,40}): (.+)$/.exec(point);
        if (!match) {
          return (
            <Text key={index} style={body}>
              {point}
            </Text>
          );
        }
        const [, term, meaning] = match;
        return (
          <View key={index} style={{ gap: 2 }}>
            <Text style={subtitle}>{term}</Text>
            <Text style={body}>{meaning.charAt(0).toUpperCase() + meaning.slice(1)}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** A formula on one line where it fits, wrapping between its parts; a fraction stacks top over bottom. */
function Formula({ parts }: { parts: (string | FormulaFraction)[] }) {
  const { colors, fonts } = useTheme();
  const text = { color: colors.neutralText, fontFamily: fonts.sansSemiBold, fontSize: 13, lineHeight: 18 };
  return (
    <View
      accessibilityLabel={parts.map((part) => (typeof part === "string" ? part : `${part.over[0]} divided by ${part.over[1]}`)).join(" ")}
      accessible
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderRadius: radii.sm,
        columnGap: spacing.xs,
        flexDirection: "row",
        flexWrap: "wrap",
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.sm,
        rowGap: spacing.xxs,
      }}
    >
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <Text key={index} style={[text, { flexShrink: 1 }]}>
            {part}
          </Text>
        ) : (
          <View key={index} style={{ alignItems: "center", flexShrink: 1 }}>
            <Text style={[text, { textAlign: "center" }]}>{part.over[0]}</Text>
            <View style={{ alignSelf: "stretch", backgroundColor: colors.neutralText, height: 1, marginVertical: 3 }} />
            <Text style={[text, { textAlign: "center" }]}>{part.over[1]}</Text>
          </View>
        ),
      )}
    </View>
  );
}

/**
 * A compact dropdown for a card: the current choice and a chevron, opening a
 * small menu just under it. For picking which series one chart shows. The
 * chosen row is grey-filled with no tick, like the period picker. Tapping
 * anywhere outside the menu closes it.
 *
 * <p>The menu opens toward the room it has: from the trigger's left edge when
 * the trigger sits in the left half of the screen, from its right edge
 * otherwise. Always right-aligning pushed a left-hand trigger's menu off the
 * screen.
 */
export function ChartDropdown<T extends string>({
  accessibilityLabel,
  onChange,
  options,
  value,
}: {
  accessibilityLabel: string;
  onChange: (value: T) => void;
  options: { key: T; label: string }[];
  value: T;
}) {
  const { colors, fonts } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const trigger = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ left?: number; right?: number; top: number } | null>(null);
  const chosen = options.find((option) => option.key === value) ?? options[0];
  const modalOrigin = useModalOrigin();
  const close = () => setAnchor(null);
  const open = () =>
    trigger.current?.measureInWindow((x, y, width, height) => {
      const top = y + height + spacing.xxs;
      setAnchor(x + width / 2 < windowWidth / 2 ? { left: Math.max(spacing.md, x), top } : { right: Math.max(spacing.md, windowWidth - x - width), top });
    });

  return (
    <>
      {/* collapsable={false} so Android keeps a real view here to measure. */}
      <View collapsable={false} ref={trigger}>
        <AnimatedPressable
          accessibilityLabel={`${accessibilityLabel}: ${chosen.label}`}
          accessibilityRole="button"
          hitSlop={8}
          onPress={open}
          style={{ alignItems: "center", borderColor: colors.borderStrong, borderRadius: radii.sm, borderWidth: 1, flexDirection: "row", gap: spacing.xxs, paddingLeft: spacing.sm, paddingRight: spacing.xs, paddingVertical: 4 }}
        >
          <Text style={{ color: colors.ink, fontFamily: fonts.sansSemiBold, fontSize: 12 }}>{chosen.label}</Text>
          <ChevronDown color={colors.muted} size={14} strokeWidth={2.2} />
        </AnimatedPressable>
      </View>
      {anchor ? (
        <Modal animationType="fade" navigationBarTranslucent onRequestClose={close} statusBarTranslucent transparent visible>
          {/* Measured from this window's own start, which Android may place differently (2026-11-07). */}
          <View {...modalOrigin.rootProps}>
          {/* A sibling behind the menu, never its parent: see InfoModal. */}
          <Pressable onPress={close} style={{ bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              borderWidth: 1,
              elevation: 6,
              left: anchor.left,
              maxWidth: windowWidth - spacing.md * 2,
              minWidth: 180,
              padding: spacing.xxs,
              position: "absolute",
              right: anchor.right,
              shadowColor: "#000000",
              shadowOffset: { height: 6, width: 0 },
              shadowOpacity: 0.14,
              shadowRadius: 14,
              opacity: modalOrigin.ready ? 1 : 0,
                top: anchor.top - modalOrigin.originY,
            }}
          >
            {options.map((option) => {
              const selected = option.key === value;
              return (
                <AnimatedPressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  key={option.key}
                  onPress={() => {
                    onChange(option.key);
                    close();
                  }}
                  style={{ backgroundColor: selected ? colors.surfaceSunken : "transparent", borderRadius: radii.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm }}
                >
                  <Text style={{ color: colors.ink, fontFamily: selected ? fonts.sansSemiBold : fonts.sans, fontSize: 13 }}>{option.label}</Text>
                </AnimatedPressable>
              );
            })}
          </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

/** A small two-or-three-way switch for a card. Selected is an ink border and bold text, never a fill. */
export function ChartToggle<T extends string>({
  onChange,
  options,
  value,
}: {
  onChange: (value: T) => void;
  options: { key: T; label: string }[];
  value: T;
}) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.xxs }}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={option.key}
            onPress={() => onChange(option.key)}
            style={{ borderColor: selected ? colors.ink : colors.borderStrong, borderRadius: radii.sm, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: 3 }}
          >
            <Text style={{ color: selected ? colors.ink : colors.muted, fontFamily: selected ? fonts.sansSemiBold : fonts.sans, fontSize: 12 }}>{option.label}</Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}
import { CircleHelp } from "lucide-react-native";
