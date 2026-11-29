import { Text, View } from "react-native";
import { Languages } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import type { Translation } from "@/features/translation/use-translation";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Translate controls (user, 2026-11-25). The view holds `useTranslation` and shows
 * `shown(text)`; these only render the switch. Nothing renders where there is no
 * Indian-script text or no translator (Expo Go, web).
 */

/**
 * Under a chat message's bubble: "Translate", then "Show original". While it
 * works, the one-time language download included, just "Translating…". Small and
 * blue (user, 2026-11-28).
 */
export function TranslateLink({ translation }: { translation: Translation }) {
  const { colors, fonts } = useTheme();
  if (!translation.canTranslate) return null;
  const label = translation.busyLabel ? "Translating…" : translation.translated ? "Show original" : "Translate";
  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={Boolean(translation.busyLabel)}
      hitSlop={8}
      onPress={translation.toggle}
      style={{ paddingHorizontal: 4, paddingTop: 3 }}
    >
      <Text style={{ color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>{label}</Text>
    </AnimatedPressable>
  );
}

/**
 * One button for a whole profile or nearby-place view: "Translate to English",
 * then "Show original". `bare` drops the border and fill and is smaller, for the
 * property profile, where it sits under the description (user, 2026-11-28).
 */
export function TranslateButton({ bare = false, translation }: { bare?: boolean; translation: Translation }) {
  const { colors, fonts } = useTheme();
  if (!translation.canTranslate) return null;
  const label = translation.busyLabel ?? (translation.translated ? "Show original" : "Translate to English");
  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={Boolean(translation.busyLabel)}
      onPress={translation.toggle}
      style={{
        alignItems: "center",
        alignSelf: "flex-start",
        backgroundColor: bare ? "transparent" : colors.surface,
        borderColor: colors.primary,
        borderRadius: 999,
        borderWidth: bare ? 0 : 1,
        flexDirection: "row",
        gap: bare ? 4 : spacing.xs,
        paddingHorizontal: bare ? 0 : spacing.sm + 2,
        paddingVertical: bare ? 2 : 6,
      }}
    >
      <View>
        <Languages color={colors.primary} size={bare ? 13 : 15} strokeWidth={2.2} />
      </View>
      <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: bare ? 12 : 13 }}>{label}</Text>
    </AnimatedPressable>
  );
}
