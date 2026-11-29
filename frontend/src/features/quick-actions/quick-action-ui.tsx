import { SectionHeading } from "@/components/section-heading";
import { EmptySearch } from "@/components/empty-art";
import { ScrollView, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { AnimatedPressable } from "@/components/animated-pressable";
import { FitText } from "@/components/fit-text";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { QUICK_ACTION_CATEGORIES, searchQuickActions, type QuickAction } from "./catalogue";
import { quickActionColors, quickActionHue } from "./action-colors";


/** The action's icon in its own colour: a deeper outline over a pale fill (user, 2026-11-22). */
function ColorIcon({ action, size }: { action: QuickAction; size: number }) {
  const hue = quickActionHue(action);
  const Icon = action.icon;
  const { colors } = useTheme();
  // The mark's cut takes the tile's own white (or dark) behind it.
  return <Icon color={hue.stroke} fill={hue.fill} knockout={colors.surface} size={size} strokeWidth={1.8} />;
}

export function QuickActionRow({ action, detail, onPress }: { action: QuickAction; detail?: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();
  return <AnimatedPressable accessibilityRole="button" accessibilityLabel={detail ? `${action.label}, ${detail}` : action.label} onPress={onPress}
    style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: 58, paddingVertical: spacing.sm }}>
    <View style={{ alignItems: "center", justifyContent: "center", height: 38, width: 38 }}>
      <ColorIcon action={action} size={26} />
    </View>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>{action.label}</FitText>
      {detail ? <Text style={{ color: colors.muted, fontFamily: fonts.sans, fontSize: 12 }}>{detail}</Text> : null}
    </View>
    <ChevronRight color={colors.kicker} size={17} />
  </AnimatedPressable>;
}

/**
 * A Home suggestion (user, 2026-11-22): one row of a grouped list, its icon in an
 * outlined square, the label, the pending count and a chevron. Rows after the
 * first draw a hairline above them, so the list reads as one box.
 */
export function QuickActionSuggestionRow({ action, compact = false, count, detail, first = false, onPress }: {
  /** Home's tighter rows (user, 2026-11-28). */
  compact?: boolean;
  action: QuickAction; count?: number; detail?: string; first?: boolean; onPress: () => void;
}) {
  const { colors, fonts, isDark } = useTheme();
  const palette = quickActionColors(action, isDark);
  const label = detail ? `${action.label}, ${detail}` : count != null && count > 0 ? `${action.label}, ${count} waiting` : action.label;
  return <AnimatedPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={{ alignSelf: "stretch", alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: compact ? 46 : 54,
      paddingHorizontal: 2, paddingVertical: compact ? 6 : 9, backgroundColor: colors.surface,
      borderTopColor: colors.border, borderTopWidth: first ? 0 : 1 }}>
    <View style={{ alignItems: "center", justifyContent: "center", width: compact ? 32 : 36, height: compact ? 32 : 36, borderRadius: 10,
      borderColor: colors.border, borderWidth: 1 }}>
      <ColorIcon action={action} size={compact ? 20 : 22} />
    </View>
    <FitText numberOfLines={2} minimumFontScale={0.9} style={{ flex: 1, minWidth: 0, color: colors.ink,
      fontFamily: fonts.sansBold, fontSize: 14, lineHeight: 19 }}>{action.label}</FitText>
    {count != null && count > 0 ? <View style={{ alignItems: "center", justifyContent: "center", minWidth: 22,
      minHeight: 20, paddingHorizontal: 6, borderRadius: 999, backgroundColor: palette.ink }}>
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 14 }}>{count > 99 ? "99+" : count}</Text>
    </View> : null}
    {/* No chevron (user, 2026-11-29): the row is the button. */}
  </AnimatedPressable>;
}

/** Icon-and-label tiles for the square category grid. */
export function QuickActionTile({ action, compact = false, count, detail, square = false, onPress }: {
  action: QuickAction; compact?: boolean; count?: number; detail?: string; square?: boolean; onPress: () => void;
}) {
  const { colors, fonts, isDark } = useTheme();
  const palette = quickActionColors(action, isDark);
  return <AnimatedPressable accessibilityRole="button" accessibilityLabel={detail ? `${action.label}, ${detail}` : action.label}
    onPress={onPress}
    // Catalogue tiles keep their icons on one line: the icon at the top, a long
    // label taking the room below it (user, 2026-11-29).
    style={{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: compact ? "flex-start" : "center", flexDirection: "column",
      aspectRatio: square ? 1 : undefined, height: compact ? QUICK_ACTION_TILE_HEIGHT : undefined, minHeight: compact ? undefined : 64,
      gap: square || compact ? 6 : 4, paddingHorizontal: 4, paddingVertical: compact ? 8 : 4,
      // White, not the pale blue (user, 2026-11-22): the colour is in the icon.
      borderRadius: 10, backgroundColor: colors.surface }}>
    <ColorIcon action={action} size={square || compact ? 28 : 25} />
    <FitText minimumFontScale={0.9} numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.sansBold,
      fontSize: square ? 13 : 12, lineHeight: square ? 17 : compact ? 16 : 14, textAlign: "center", alignSelf: "stretch", flexShrink: 1 }}>{action.label}</FitText>
    {count != null && count > 0 ? <View style={{ position: "absolute", right: 4, top: 3, backgroundColor: palette.ink, borderRadius: 8, minWidth: 15, paddingHorizontal: 3, alignItems: "center" }}>
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 9, lineHeight: 14 }}>{count > 99 ? "99+" : count}</Text>
    </View> : null}
  </AnimatedPressable>;
}

/** The height of a tile in the catalogue: compact, not square (user, 2026-11-22). */
// 84 since 2026-11-29: two lines of label fit whole, nothing cut at the foot.
export const QUICK_ACTION_TILE_HEIGHT = 84;

/** Equal compact tiles, three to a row, including the last partial row; they never stretch to fill missing columns. */
export function QuickActionGrid({ actions, onSelect }: { actions: QuickAction[]; onSelect: (action: QuickAction) => void }) {
  const columns = 3;
  return <View style={{ gap: spacing.xs }}>
    {Array.from({ length: Math.ceil(actions.length / columns) }, (_, row) => (
      <View key={row} style={{ flexDirection: "row", gap: spacing.xs }}>
        {Array.from({ length: columns }, (_, column) => {
          const action = actions[row * columns + column];
          return action ? <QuickActionTile key={action.id} action={action} compact onPress={() => onSelect(action)} />
            : <View key={`empty-${column}`} pointerEvents="none" style={{ flex: 1, minWidth: 0 }} />;
        })}
      </View>
    ))}
  </View>;
}

/**
 * A category on the Quick actions screen (user, 2026-11-22): a white card, its
 * name and how many actions in the header, a hairline, then its tiles. Only this
 * screen draws categories this way.
 */
export function QuickActionSection({ children, count, title }: { children: React.ReactNode; count?: number; title: string }) {
  const { colors, fonts } = useTheme();
  return <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderCurve: "continuous", borderRadius: 16,
    borderWidth: 1, overflow: "hidden" }}>
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 12 }}>
      <Text numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 15 }}>{title}</Text>
      {count != null ? <View style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, justifyContent: "center",
        minWidth: 24, paddingHorizontal: 8, paddingVertical: 2 }}>
        <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12 }}>{count}</Text>
      </View> : null}
    </View>
    <View style={{ borderTopColor: colors.border, borderTopWidth: 1, padding: spacing.xs }}>{children}</View>
  </View>;
}

/** A bounded attached results box: long searches scroll here, not past the Home card. */
export function QuickActionSearchResults({ actions, query, onSelect }: { actions: QuickAction[]; query: string; onSelect: (action: QuickAction) => void }) {
  const { colors, fonts } = useTheme();
  const results = searchQuickActions(actions, query);
  const box = { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: 14, borderWidth: 1, overflow: "hidden" as const };
  return <View style={{ gap: spacing.sm }}>
    <View accessibilityLabel="Quick action search results" style={{ ...box, paddingBottom: spacing.sm }}>
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator style={{ maxHeight: 500 }} contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
        {!results.matches.length ? (
          // What was asked, then where to go instead: the actions below (user, 2026-10-29).
          // No line under the title, as every empty state in the app.
          <View style={{ alignItems: "center", gap: spacing.sm, paddingBottom: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.lg }}>
            {/* Discovery's empty search drawing, not the raster (user, 2026-11-29). */}
            <EmptySearch size={104} />
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 17, textAlign: "center" }}>
              Nothing called “{query.trim()}”
            </Text>
          </View>
        ) : results.matches.map((action) => <QuickActionRow action={action} key={action.id} onPress={() => onSelect(action)}
          detail={QUICK_ACTION_CATEGORIES.find((category) => category.id === action.category)?.label} />)}
      </ScrollView>
    </View>
    {/* Their own box under the results, no rule, headed in the subheading face
        as Recent searches is (user, 2026-11-29). */}
    {results.related.length ? <View style={{ gap: spacing.xs }}>
      <SectionHeading title={results.other ? "Other quick actions" : "Similar actions"} />
      <View style={{ ...box, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
        {results.related.map((action) => <QuickActionRow action={action} key={action.id} onPress={() => onSelect(action)}
          detail={QUICK_ACTION_CATEGORIES.find((category) => category.id === action.category)?.label} />)}
      </View>
    </View> : null}
  </View>;
}
