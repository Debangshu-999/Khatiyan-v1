import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LucideProps } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** The floating tab bar's height, as the Chats tab clears it. */
const TAB_BAR_HEIGHT_PX = 60;

/**
 * The floating actions, stacked at the bottom right.
 *
 * <p>
 * One container anchored to the bottom rather than a bottom offset per button:
 * the stack grows upward from a single point, so the last child always sits in
 * the same place and adding one can never leave two buttons overlapping.
 *
 * <p>
 * `box-none` so the space between and around the pills stays scrollable. An
 * absolute layer over the list would otherwise swallow every touch in the
 * bottom corner of the screen.
 */
export function FloatingActions({ aboveTabBar = true, children }: {
  /** Off on a screen pushed over the tabs (Nudges, user 2026-11-21): no tab bar to clear. */
  aboveTabBar?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={{
        alignItems: "flex-end",
        // Clear of the tab bar by more than a hair, so the two do not read
        // as one stacked control.
        bottom: (aboveTabBar ? TAB_BAR_HEIGHT_PX : 0) + insets.bottom + spacing.lg,
        gap: spacing.sm,
        position: "absolute",
        right: spacing.md,
      }}
    >
      {children}
    </View>
  );
}

/**
 * One floating pill.
 *
 * <p>Labelled rather than a bare icon: this screen has three sections and two
 * actions, and a naked glyph in the corner would be asking the reader to guess
 * which one it is.
 */
export function FloatingAction({
  accessibilityLabel,
  icon: Icon,
  label,
  onPress,
}: {
  accessibilityLabel: string;
  icon: (props: LucideProps) => ReactNode;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <AnimatedPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.ink,
        borderRadius: 999,
        elevation: 4,
        flexDirection: "row",
        gap: 6,
        paddingHorizontal: spacing.md,
        paddingVertical: 11,
        shadowColor: "#000",
        shadowOffset: { height: 2, width: 0 },
        shadowOpacity: 0.16,
        shadowRadius: 8,
      }}
    >
      <Icon color={colors.surface} size={18} strokeWidth={2.3} />
      <Text style={{ color: colors.surface, fontSize: 13, fontWeight: "700" }}>{label}</Text>
    </AnimatedPressable>
  );
}
