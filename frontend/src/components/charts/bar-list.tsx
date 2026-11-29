import { Text, View } from "react-native";

import { MarqueeText } from "@/components/marquee-text";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

export type BarRow = { key: string; label: string; value: number; valueText: string; color: string };

/**
 * Ranked items with names too long for a legend. Each name has the card's full
 * width on its own line, the amount and its share at its right, and the bar
 * beneath on a grey track.
 *
 * <p>Each bar is its share of the whole (user, 2026-11-22): ₹6,000 of ₹15,122
 * fills about 40% of the track, never the full width because it is the largest.
 * The whole is `total` when the card knows it (rows may be the top few only),
 * otherwise the rows' sum. A name wider than the card scrolls.
 */
export function BarList({ rows, showShare = true, total }: { rows: BarRow[]; showShare?: boolean; total?: number }) {
  const { colors, fonts } = useTheme();
  const whole = total != null && total > 0 ? total : rows.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  return (
    <View style={{ gap: spacing.md }}>
      {rows.map((row) => {
        const share = whole > 0 ? Math.max(0, Math.min(1, row.value / whole)) : 0;
        const percent = Math.round(share * 100);
        return (
          <View accessibilityLabel={`${row.label} ${row.valueText}${showShare ? `, ${percent} percent` : ""}`} accessible key={row.key} style={{ gap: 6 }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MarqueeText style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{row.label}</MarqueeText>
              </View>
              {/* The share in brackets right after the amount, "4 (22%)" (user, 2026-11-22). */}
              <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12.5, fontVariant: ["tabular-nums"] }}>
                {row.valueText}
                {showShare ? <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium }}>{` (${percent}%)`}</Text> : null}
              </Text>
            </View>
            <View style={{ backgroundColor: colors.neutralSoft, borderRadius: 999, height: 8, overflow: "hidden" }}>
              <View
                style={{
                  backgroundColor: row.color,
                  borderRadius: 999,
                  height: 8,
                  // A sliver for any amount above nothing, so a small share still shows.
                  width: `${share > 0 ? Math.max(share * 100, 1.5) : 0}%`,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}
