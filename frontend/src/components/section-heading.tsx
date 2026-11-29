import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useTheme } from "@/theme/use-theme";

/** The thick blue dash every subheading starts with. */
export function SubheadingDash() {
  const { colors } = useTheme();
  return <View style={{ alignSelf: "center", backgroundColor: colors.primary, borderCurve: "continuous", borderRadius: 3, height: 20, width: 5 }} />;
}

/**
 * The app's subheading: the title in Sora SemiBold followed by a fine rule to the
 * right edge (user, 2026-11-28, replacing the thick blue dash of 2026-11-14).
 * `bleed` is kept for callers written for the old full-width band; it no longer
 * does anything.
 */
export function SectionHeading({ dash = true, title, trailing, leading, trailingInline = false }: {
  /** Off for a title that heads a card rather than a section (the board's categories). */
  dash?: boolean;
  title: string;
  trailing?: ReactNode;
  leading?: ReactNode;
  trailingInline?: boolean;
  bleed?: number;
}) {
  const { colors, fonts } = useTheme();
  // Sora SemiBold, smaller and pale, set in a little from the edge, no rule (user,
  // 2026-11-28). Anything trailing sits at the right end.
  const rule = <View style={{ flex: 1 }} />;
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 10 }}>
      {leading}
      <Text accessibilityRole="header" style={{ color: colors.inkSoft, flexShrink: 1, fontFamily: fonts.subheading, fontSize: 14.5, lineHeight: 20, marginLeft: 4 }}>
        {title}
      </Text>
      {trailingInline ? trailing : null}
      {rule}
      {trailingInline ? null : trailing}
    </View>
  );
}
