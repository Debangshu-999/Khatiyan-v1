import { Text, View } from "react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { cardShadow } from "@/theme/shadows";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

export type SegmentedOption<T extends string> = { label: string; value: T };

/**
 * A row of equal-width, mutually exclusive options.
 *
 * <p>For a choice between two or three shapes of the same thing — indefinite
 * versus fixed term, exit versus room change — where the options are peers and
 * exactly one is always selected. That is what separates it from
 * {@code ChoiceButton}, which is a content-width pill for optional tags and
 * wraps when there are several.
 *
 * <p>Equal widths matter: unequal segments read as "one of these is the main
 * one", which is exactly wrong when the whole point is that neither is a
 * default the user should drift into.
 *
 * <p>Shared rather than redefined per screen. Three divergent local copies of
 * ActionButton existed in this codebase at once, all subtly different, and every
 * one of them had to be found and fixed by hand.
 */
export function SegmentedChoice<T extends string>({
  disabled,
  onChange,
  options,
  radius = 0,
  value,
  variant = "blocks",
}: {
  /** Greys the whole row and swallows presses — for a choice not yet available. */
  disabled?: boolean;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** Optional softer corners; existing segmented controls keep their square shape. */
  radius?: number;
  /** Null shows no selection, for a choice that must be made deliberately. */
  value: T | null;
  /**
   * "track": a sunken rounded track with the chosen option as a raised white
   * pill, its label in blue (user, 2026-11-29: the agreement duration). "blocks" is the
   * original row of separate boxes.
   */
  variant?: "blocks" | "track";
}) {
  const { colors, fonts, type } = useTheme();

  if (variant === "track") {
    return (
      <View
        style={{
          backgroundColor: colors.surfaceSunken,
          borderColor: colors.border,
          borderCurve: "continuous",
          borderRadius: 14,
          borderWidth: 1,
          flexDirection: "row",
          gap: 4,
          opacity: disabled ? 0.45 : 1,
          padding: 4,
        }}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <AnimatedPressable
              accessibilityRole="button"
              accessibilityState={{ disabled: Boolean(disabled), selected: active }}
              disabled={disabled}
              key={option.value}
              onPress={() => onChange(option.value)}
              style={{
                alignItems: "center",
                backgroundColor: active ? colors.surface : "transparent",
                borderCurve: "continuous",
                borderRadius: 11,
                // No blue edge: the white pill and blue text say it (user, 2026-11-29).
                flex: 1,
                justifyContent: "center",
                minHeight: 42,
                paddingHorizontal: spacing.sm,
                ...(active ? cardShadow(colors.shadow) : null),
              }}
            >
              <Text
                numberOfLines={1}
                style={{ color: active ? colors.primary : colors.muted, fontFamily: active ? fonts.sansBold : fonts.sansMedium, fontSize: 14.5 }}
              >
                {option.label}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {options.map((option) => {
        const active = option.value === value;

        return (
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled), selected: active }}
            disabled={disabled}
            key={option.value}
            onPress={() => onChange(option.value)}
            style={{
              alignItems: "center",
              backgroundColor: active ? colors.primary : colors.surface,
              borderColor: active ? colors.primary : colors.borderStrong,
              opacity: disabled ? 0.45 : 1,
              borderRadius: radius,
              borderWidth: 1,
              flex: 1,
              justifyContent: "center",
              minHeight: 46,
              paddingHorizontal: spacing.sm,
            }}
          >
            <Text
              numberOfLines={1}
              style={[
                type.bodyStrong,
                { color: active ? colors.onPrimary : colors.ink },
              ]}
            >
              {option.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}
