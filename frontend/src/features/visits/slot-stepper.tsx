import { Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { ChevronLeft, ChevronRight, UsersRound } from "lucide-react-native";

import { RoundIconButton } from "@/components/month-selector";
import { formatSlotRange } from "@/features/enquiry/visit-time";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

/**
 * Today's slots one at a time, stepped with the arrows (user, 2026-10-19). Redesigned
 * 2026-11-22: one compact card row, a clock drawing, the slot's times with whether it is on
 * now or still to come and how many are coming, and both arrows together at the right.
 */
export function SlotStepper({
  index,
  onChange,
  ongoing,
  slots,
  visitors,
}: {
  index: number;
  onChange: (index: number) => void;
  /** The shown slot has started. */
  ongoing: boolean;
  slots: { slotEnd: string; slotStart: string }[];
  /** Coming in the shown slot. */
  visitors: number;
}) {
  const { colors, fonts } = useTheme();
  const slot = slots[index];
  if (!slot) return null;
  // "9:00 am - 11:00 am" (user, 2026-10-19).
  const range = formatSlotRange(slot.slotStart, slot.slotEnd).replace(" to ", " - ");
  const visitorLine = visitors === 0 ? "No visitors" : visitors === 1 ? "1 visitor" : `${visitors} visitors`;
  // Compact (user, 2026-11-22): one row. The drawing, the times with the status chip and the
  // visitor count under them, and both arrows together at the right.
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: spacing.sm,
        ...cardShadow(colors.shadow),
      }}
    >
      <SlotClockArt ongoing={ongoing} size={32} />
      <View accessibilityLabel={`${range}, slot ${index + 1} of ${slots.length}, ${ongoing ? "ongoing" : "upcoming"}, ${visitorLine}`} accessible style={{ flex: 1, gap: 3, minWidth: 0 }}>
        {/* The times alone, no clock icon beside the words (user, 2026-10-19). */}
        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15.5 }}>{range}</FitText>
        <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
          {/* Tint and words only, no dot (pill rule). */}
          <View style={{ backgroundColor: ongoing ? colors.successSoft : colors.warningSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
            <Text style={{ color: ongoing ? colors.successText : colors.warningText, fontFamily: fonts.sansBold, fontSize: 11 }}>{ongoing ? "Ongoing" : "Upcoming"}</Text>
          </View>
          <UsersRound color={colors.muted} size={12} strokeWidth={2.4} />
          <Text numberOfLines={1} style={{ color: colors.muted, flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 12 }}>{visitorLine}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        <RoundIconButton disabled={index <= 0} icon={ChevronLeft} label="Previous slot" onPress={() => onChange(index - 1)} />
        <RoundIconButton disabled={index >= slots.length - 1} icon={ChevronRight} label="Next slot" onPress={() => onChange(index + 1)} />
      </View>
    </View>
  );
}

/** A clock face on a calendar page, its badge green while the slot is on and amber before. */
function SlotClockArt({ ongoing, size }: { ongoing: boolean; size: number }) {
  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      <Rect fill="#E8F0FE" height={34} rx={6} stroke="#9DB6E3" strokeWidth={1.4} width={34} x={4} y={6} />
      <Path d="M4 12a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v4H4Z" fill="#2F6CD9" />
      <Rect fill="#1E4FA8" height={7} rx={1.5} width={3} x={11} y={3} />
      <Rect fill="#1E4FA8" height={7} rx={1.5} width={3} x={28} y={3} />
      <Rect fill="#9DB6E3" height={3} rx={1.5} width={8} x={9} y={22} />
      <Rect fill="#9DB6E3" height={3} rx={1.5} width={8} x={9} y={29} />
      <Circle cx={34} cy={33} fill={ongoing ? "#1F9D63" : "#F5A524"} r={11} stroke="#FFFFFF" strokeWidth={2} />
      <Circle cx={34} cy={33} fill="#FFFFFF" r={7} />
      <Path d="M34 28.6v4.6l3 1.9" fill="none" stroke={ongoing ? "#1F9D63" : "#9A5B07"} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
    </Svg>
  );
}
