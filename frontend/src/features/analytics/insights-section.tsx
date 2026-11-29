import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useIsSkeleton } from "@/components/skeleton-boundary";
import { Skeleton } from "@/components/skeletons/primitives";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * A section on the insights screens (user, 2026-11-22): a two-tone title, the
 * last word in the accent colour as the app's screen titles are, then its cards.
 * Only the insights screens use it; the blue-bar Section stays everywhere else.
 */
export function InsightsSection({ children, title }: { children: ReactNode; title: string }) {
  const { colors, fonts } = useTheme();
  const skeleton = useIsSkeleton();
  const words = title.trim().split(" ");
  const tail = words.length > 1 ? words.pop() : null;
  return (
    <View style={{ gap: spacing.sm + 2 }}>
      {skeleton ? (
        <Skeleton height={20} width="40%" />
      ) : (
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 19 }}>
          {words.join(" ")}
          {tail ? <Text style={{ color: colors.accent }}>{` ${tail}`}</Text> : null}
        </Text>
      )}
      {children}
    </View>
  );
}
