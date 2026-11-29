import { Text, View } from "react-native";

import { EmptyMealArt } from "@/features/owner/home-tool-art";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * A food plan with nothing to show yet (user, 2026-11-22): an empty state card,
 * an empty plate, the words under it. Meal attendance and Meal reviews both use it.
 */
export function MealEmpty({ line, title }: { line: string; title: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: radii.card, gap: 4, paddingHorizontal: spacing.md, paddingVertical: spacing.md }}>
      <EmptyMealArt size={52} />
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14, textAlign: "center" }}>{title}</Text>
      <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, textAlign: "center" }}>{line}</Text>
    </View>
  );
}
