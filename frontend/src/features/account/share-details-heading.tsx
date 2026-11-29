import { Text, View } from "react-native";
import { Share2 } from "lucide-react-native";

import { Divider } from "@/components/divider";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The share-details card's own heading (user, 2026-11-27): the share icon and
 * the title in the ordinary card sub-heading face, with a rule under it that
 * runs the card's full width. The skeleton draws the same one.
 */
export function ShareDetailsHeading() {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <Share2 color={colors.primary} size={18} strokeWidth={2.3} />
        <Text accessibilityRole="header" style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 16 }}>
          Share details
        </Text>
      </View>
      {/* Out past the card's padding (spacing.md) to both edges. */}
      <Divider style={{ marginHorizontal: -spacing.md }} />
    </View>
  );
}
