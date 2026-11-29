import { ModalTitle } from "@/components/modal-title";
import { FILTER_CHIP_RADIUS } from "@/components/filter-bubbles";
import { SheetCloseButton } from "@/components/help-modal-header";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { BottomSheetModal } from "@/components/bottom-sheet-modal";
import type { ListingSort } from "@/store/services/discovery-api";
import { cardShadow, softShadow } from "@/theme/shadows";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

import { DiscoveryButton } from "./discovery-button";
import { FitText } from "@/components/fit-text";

/**
 * Which orders a list offers.
 *
 * <p>Normal search can be put nearest first. AI search cannot, and does not
 * need to: when a sentence names a landmark its results are already ordered by
 * distance from THAT, and offering "nearest" would quietly mean something else
 * — nearest to the device — on the same screen.
 */
export type ListingSortContext = "search" | "ai";

const LABELS: Record<ListingSort, string> = {
  DEPOSIT_HIGH: "Deposit high to low",
  DEPOSIT_LOW: "Deposit low to high",
  DISTANCE: "Nearest first",
  RELEVANCE: "Best match",
  RENT_HIGH: "Rent high to low",
  RENT_LOW: "Rent low to high",
};

/** On a button under its group's heading, which already says rent or deposit (user, 2026-11-02). */
const BUTTON_LABELS: Record<ListingSort, string> = {
  ...LABELS,
  DEPOSIT_HIGH: "High to low",
  DEPOSIT_LOW: "Low to high",
  RENT_HIGH: "High to low",
  RENT_LOW: "Low to high",
};

/** What the pill beside a results header says once an order is chosen. */
const SHORT_LABELS: Record<ListingSort, string> = {
  DEPOSIT_HIGH: "Deposit",
  DEPOSIT_LOW: "Deposit",
  DISTANCE: "Distance",
  RELEVANCE: "Sort",
  RENT_HIGH: "Rent",
  RENT_LOW: "Rent",
};

/** Orders that run low to high. Nearest first is shortest distance first. */
const ASCENDING = new Set<ListingSort>(["DEPOSIT_LOW", "DISTANCE", "RENT_LOW"]);

/**
 * The button beside a results header.
 *
 * <p>Small, white with a blue edge and a soft shadow while the order is the
 * default, filled once it is not, and it names the order in force, so a
 * re-ordered list never looks like the natural one. Blue in AI results too, as
 * it is not an AI control (user, 2026-11-02).
 */
export function ListingSortButton({ onPress, sort }: { onPress: () => void; sort: ListingSort }) {
  const { colors, fonts } = useTheme();
  const active = sort !== "RELEVANCE";
  const ink = active ? "#FFFFFF" : colors.primary;

  return (
    <AnimatedPressable
      accessibilityLabel={active ? `Sorted by ${LABELS[sort]}. Change sort` : "Sort listings"}
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: active ? colors.primary : colors.surface,
        // Grey all round, as cards are: the shadow draws the other three edges, and a blue
        // border was left showing along the top alone (user, 2026-11-21).
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: FILTER_CHIP_RADIUS,
        borderWidth: 1,
        flexDirection: "row",
        flexShrink: 0,
        gap: 4,
        paddingHorizontal: spacing.xs + 2,
        paddingVertical: 3,
        ...cardShadow(colors.shadow),
      }}
    >
      {active ? (
        <>
          <Text style={{ color: ink, fontFamily: fonts.sansBold, fontSize: 11 }}>{SHORT_LABELS[sort]}</Text>
          {/* Down is low to high, up is high to low. The arrow says the
              direction so the pill can stay one word. */}
          {ASCENDING.has(sort) ? (
            <ArrowDown color={ink} size={12} strokeWidth={2.6} />
          ) : (
            <ArrowUp color={ink} size={12} strokeWidth={2.6} />
          )}
        </>
      ) : (
        <>
          <ArrowUpDown color={ink} size={12} strokeWidth={2.4} />
          <Text style={{ color: ink, fontFamily: fonts.sansBold, fontSize: 11 }}>Sort</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

/**
 * Choosing an order.
 *
 * <p>One tap applies and closes. Unlike filters there is nothing to combine, so
 * an Apply button would only be a second tap for the same decision.
 */
export function ListingSortModal({
  context,
  onChange,
  onClose,
  sort,
  visible,
}: {
  context: ListingSortContext;
  onChange: (sort: ListingSort) => void;
  onClose: () => void;
  sort: ListingSort;
  visible: boolean;
}) {
  const { colors, fonts } = useTheme();
  const insets = useSafeAreaInsets();

  // Tapping the order already in force undoes it. The AI sheet has no "Best
  // match" option to go back to — its default order is fixed and not offered —
  // so this is the way back there, and it works the same in both sheets.
  function choose(next: ListingSort) {
    onChange(next === sort ? "RELEVANCE" : next);
    onClose();
  }

  return (
    <BottomSheetModal
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      visible={visible}
    >
      {(dismiss) => <View style={{ flex: 1, justifyContent: "flex-end" }}>
        {/* Tapping the dim closes it, as every sheet here does. */}
        <AnimatedPressable accessibilityLabel="Close sort" onPress={() => dismiss()} style={{ flex: 1 }} />
        <SheetCloseButton onClose={() => dismiss()} />
        <View
          style={{
            backgroundColor: colors.surfaceRaised,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            overflow: "hidden",
            paddingBottom: spacing.lg + insets.bottom,
          }}
        >
          {/* No top padding of its own: the sheet already clears its grabber. Closes
              by the dim, a drag or the back button (user, 2026-11-01). */}
          <View style={{ gap: 2, paddingBottom: spacing.md, paddingHorizontal: spacing.lg }}>
            <ModalTitle style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.45 }}>
              Sort listings
            </ModalTitle>
          </View>

          <View style={{ gap: spacing.md, paddingHorizontal: spacing.md }}>
            {context === "search" ? (
              <SortGroup options={["RELEVANCE", "DISTANCE"]} onChoose={(next) => dismiss(() => choose(next))} sort={sort} title="Order" />
            ) : null}
            <SortGroup options={["RENT_LOW", "RENT_HIGH"]} onChoose={(next) => dismiss(() => choose(next))} sort={sort} title="Rent" />
            <SortGroup options={["DEPOSIT_LOW", "DEPOSIT_HIGH"]} onChoose={(next) => dismiss(() => choose(next))} sort={sort} title="Deposit" />

            {/* Last, full width. Grey while the default order is chosen and
                there is nothing to clear, blue once there is (user,
                2026-10-02); a faded blue read as active. */}
            <DiscoveryButton
              disabled={sort === "RELEVANCE"}
              label="Clear filters"
              onPress={() => dismiss(() => {
                onChange("RELEVANCE");
                onClose();
              })}
              style={
                sort === "RELEVANCE"
                  ? { backgroundColor: colors.border, marginTop: spacing.xs, opacity: 1 }
                  : { marginTop: spacing.xs }
              }
              textStyle={sort === "RELEVANCE" ? { color: colors.muted } : undefined}
            />
          </View>
        </View>
      </View>}
    </BottomSheetModal>
  );
}

function SortGroup({
  onChoose,
  options,
  sort,
  title,
}: {
  onChoose: (sort: ListingSort) => void;
  options: ListingSort[];
  sort: ListingSort;
  title: string;
}) {
  const { colors, fonts } = useTheme();

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 13, paddingHorizontal: spacing.xs }}>{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((option) => {
          const selected = option === sort;
          return (
            <AnimatedPressable
              accessibilityLabel={LABELS[option]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={option}
              onPress={() => onChoose(option)}
              style={{
                alignItems: "center",
                backgroundColor: selected ? colors.inkSoft : colors.surface,
                borderColor: selected ? colors.inkSoft : colors.border,
                borderRadius: 12,
                borderWidth: 1,
                flexBasis: "46%",
                flexDirection: "row",
                flexGrow: 1,
                gap: 6,
                justifyContent: "center",
                minHeight: 48,
                paddingHorizontal: spacing.sm,
              }}
            >
              <FitText
                numberOfLines={1}
                style={{
                  color: selected ? colors.surface : colors.ink,
                  flexShrink: 1,
                  fontFamily: fonts.sansBold,
                  fontSize: 12.5,
                }}
              >
                {BUTTON_LABELS[option]}
              </FitText>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * AI results, re-ordered on the device.
 *
 * <p>Safe here because an AI search arrives whole — every ranked listing is
 * already in hand. A missing rent always goes last, whichever way rent runs,
 * because "on request" is neither the cheapest nor the dearest.
 */
export function sortListings<T extends { property: { startingRoomRentPaise: number | null; standardDepositPaise: number } }>(
  items: T[],
  sort: ListingSort,
): T[] {
  if (sort === "RELEVANCE" || sort === "DISTANCE") {
    return items;
  }
  const byRent = (direction: 1 | -1) => (a: T, b: T) => {
    const left = a.property.startingRoomRentPaise;
    const right = b.property.startingRoomRentPaise;
    if (left == null && right == null) return 0;
    if (left == null) return 1;
    if (right == null) return -1;
    return (left - right) * direction;
  };
  const byDeposit = (direction: 1 | -1) => (a: T, b: T) =>
    (a.property.standardDepositPaise - b.property.standardDepositPaise) * direction;

  const order =
    sort === "RENT_LOW" ? byRent(1)
      : sort === "RENT_HIGH" ? byRent(-1)
        : sort === "DEPOSIT_LOW" ? byDeposit(1)
          : byDeposit(-1);
  // A copy, and a stable sort: equal listings keep the order they were ranked in.
  return [...items].sort(order);
}
