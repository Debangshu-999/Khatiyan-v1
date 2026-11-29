import { View } from "react-native";
import { Skeleton } from "@/components/skeleton";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** The same category card as the catalogue: its header, a hairline, and a row of compact tiles. */
export function QuickActionCategorySkeleton() {
  const { colors } = useTheme();
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 16, borderWidth: 1, overflow: "hidden" }}>
    <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingVertical: 14 }}>
      <Skeleton height={16} width="36%" />
      <Skeleton height={18} radius={999} width={24} />
    </View>
    <View style={{ borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", gap: spacing.xs, padding: spacing.xs }}>
      {Array.from({ length: 3 }, (_, index) => <View key={index} style={{ flex: 1, minWidth: 0, height: 78, alignItems: "center",
        justifyContent: "center", gap: 6 }}>
        <Skeleton height={26} width={26} />
        <Skeleton height={12} width="70%" />
      </View>)}
    </View>
  </View>;
}

/** The title/search stay usable while permissions or the catalogue are prepared. */
export function QuickActionsScreenSkeleton() {
  return <View accessibilityLabel="Loading quick actions" accessibilityState={{ busy: true }} style={{ gap: spacing.md }}>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", gap: spacing.sm, overflow: "hidden" }}>
      {[50, 92, 86, 84].map((width, index) => <Skeleton key={index} height={34} width={width} radius={999} />)}
    </View>
    <QuickActionCategorySkeleton />
    <QuickActionCategorySkeleton />
  </View>;
}
