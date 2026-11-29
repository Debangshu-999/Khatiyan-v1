import { Text, View } from "react-native";
import { ChevronRight, CircleAlert, ListTodo, TriangleAlert, type LucideProps } from "lucide-react-native";
import type { ComponentType } from "react";

import { AnimatedPressable } from "@/components/animated-pressable";
import { GhostIcon, GhostPill, GhostText } from "@/components/skeletons/boundary";
import type { ActionItem, ActionTone } from "@/features/owner/action-center";
import type { ThemeColors } from "@/theme/colors";
import { radii, spacing } from "@/theme/spacing";
import { cardShadow } from "@/theme/shadows";
import { useTheme } from "@/theme/use-theme";

/** A card's urgency as its chip: an icon and a word in sentence case (user, 2026-11-22). */
const TONE_CHIP: Record<ActionTone, { icon: ComponentType<LucideProps>; word: string }> = {
  danger: { icon: TriangleAlert, word: "Urgent" },
  primary: { icon: ListTodo, word: "To do" },
  warning: { icon: CircleAlert, word: "Attention" },
};

/**
 * A card's colours by how urgent it is: the rule down its left edge, its chip and
 * its figure. The ordinary ones are grey, never pale blue (pale blue fills are kept
 * off cards app-wide).
 */
function toneColors(colors: ThemeColors, tone: ActionTone) {
  if (tone === "danger") return { chip: colors.dangerSoft, ink: colors.danger, rule: colors.danger };
  if (tone === "warning") return { chip: colors.warningSoft, ink: colors.warningText, rule: colors.warning };
  return { chip: colors.neutralSoft, ink: colors.inkSoft, rule: colors.borderStrong };
}

/** What the figure says: "3 pending" for a count, else the item's own badge (a room, an amount). */
function figure(item: ActionItem) {
  return item.badge === String(item.count) ? `${item.count} pending` : item.badge;
}

/**
 * One action centre item (user, 2026-11-22): a white card with a rule in the
 * item's tone down its left edge, the item's icon in an outlined square, its
 * title and what it needs, a chevron, and under a hairline its urgency as a chip
 * and the figure (a count, a room, an amount). Ghosts itself in a skeleton.
 */
export function ActionCard({ item, onPress }: { item: ActionItem; onPress: () => void }) {
  const { colors, fonts, type } = useTheme();
  const tone = toneColors(colors, item.tone);
  const Chip = TONE_CHIP[item.tone];
  return (
    <AnimatedPressable
      accessibilityLabel={`${item.label}, ${item.detail}`}
      accessibilityRole="button"
      onPress={onPress}
      style={{ borderRadius: radii.card, ...cardShadow(colors.shadow) }}
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderCurve: "continuous",
          borderRadius: radii.card,
          borderWidth: 1,
          flexDirection: "row",
          overflow: "hidden",
        }}
      >
        <View style={{ backgroundColor: tone.rule, width: 4 }} />
        <View style={{ flex: 1, gap: spacing.sm, padding: spacing.md }}>
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
            <View
              style={{
                alignItems: "center",
                borderColor: colors.border,
                borderCurve: "continuous",
                borderRadius: 12,
                borderWidth: 1,
                height: 42,
                justifyContent: "center",
                width: 42,
              }}
            >
              {/* The item's colour mark (user, 2026-11-22). */}
              <GhostIcon color={colors.ink} icon={item.icon} size={32} />
            </View>
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <GhostText ghostWidth="70%" style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20 }}>{item.label}</GhostText>
              <GhostText ghostWidth="88%" style={[type.caption, { color: colors.muted, lineHeight: 17 }]}>{item.detail}</GhostText>
            </View>
            <GhostIcon color={colors.kicker} icon={ChevronRight} size={18} strokeWidth={2.4} />
          </View>
          <View style={{ alignItems: "center", borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm }}>
            <GhostPill width={76}>
              <View style={{ alignItems: "center", backgroundColor: tone.chip, borderRadius: 999, flexDirection: "row", gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
                <Chip.icon color={tone.ink} size={13} strokeWidth={2.4} />
                <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 11.5 }}>{Chip.word}</Text>
              </View>
            </GhostPill>
            <View style={{ flex: 1 }} />
            <GhostText ghostWidth={70} numberOfLines={1} style={{ color: tone.ink, fontFamily: fonts.display, fontSize: 13, fontVariant: ["tabular-nums"] }}>
              {figure(item)}
            </GhostText>
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
}
