import { ActivityIndicator, Text, View } from "react-native";
import { ChevronDown } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { BookingHistoryArt } from "@/components/control-art";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The screen's one period control (user, 2026-11-22): a card with a colour
 * calendar, the period in bold, what it is compared with under it, and a round
 * chevron. While a new period loads the chevron becomes a spinner and the old
 * cards stay readable.
 */
export function PeriodPill({ detail, label, onPress, updating }: {
  /** The dates and what they are compared with, e.g. "Sep – Nov 2026 vs Jun – Aug 2026". */
  detail?: string | null;
  label: string;
  onPress: () => void;
  updating: boolean;
}) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityHint="Opens the period picker"
      accessibilityLabel={detail ? `Period, ${label}, ${detail}` : `Period, ${label}`}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        minHeight: 60,
        paddingHorizontal: spacing.md,
        paddingVertical: 10,
        ...cardShadow(colors.shadow),
      }}
    >
      <BookingHistoryArt size={34} />
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>{label}</Text>
        {detail ? <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{detail}</Text> : null}
      </View>
      <View style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, height: 30, justifyContent: "center", width: 30 }}>
        {updating ? <ActivityIndicator color={colors.muted} size="small" /> : <ChevronDown color={colors.ink} size={17} strokeWidth={2.3} />}
      </View>
    </AnimatedPressable>
  );
}
