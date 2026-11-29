import { PropsWithChildren, useCallback, useId, useRef } from "react";
import { View, type LayoutChangeEvent, type ViewProps } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { setBottomBar } from "@/components/bottom-bar-store";
import { COMPACT_SCREEN_HEADERS } from "@/components/compact-screen-header";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * A button pinned to the bottom of a scrolling screen.
 *
 * <p>It <b>overlays</b> the scroll area rather than sitting below it in flow, so
 * content scrolls underneath it right to the bottom of the screen.
 *
 * <p><b>Separated by a line</b> (user, 2026-11-01): see {@link pinnedFooterEdge}.
 * An opaque strip in the page's own colour, with the same gap under the button as
 * the Property filters page.
 *
 * <p>The scroll view behind it needs bottom padding of roughly
 * {@link PINNED_FOOTER_CLEARANCE} so its last item can still be scrolled clear
 * of the button.
 */
/**
 * The line around any fixed bottom bar: slightly bold, and the same thickness
 * round the curves and down the sides, so the bar reads as a raised sheet (user,
 * 2026-11-01). A top border alone thins to nothing along the curve. A bar that is
 * not a PinnedFooter spreads this too, so they stay one line.
 */
export function pinnedFooterEdge(colors: { borderStrong: string }) {
  return {
    borderColor: colors.borderStrong,
    borderCurve: "continuous",
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1.5,
  } as const;
}

/** The tab bar's row, which a footer on a tab screen sits on top of. */
const TAB_BAR_ROW = 60;

export function PinnedFooter({
  aboveTabBar = false,
  bare = false,
  children,
  onLayout,
  solid = false,
}: PropsWithChildren<{
  /**
   * On a tab screen, above the floating tab bar rather than behind it (user,
   * 2026-11-21: the tenant's agreement). The bar clears the system inset itself.
   */
  aboveTabBar?: boolean;
  /** The button alone: no strip, edge or shadow round it (user, 2026-11-21: the tenant's agreement). */
  bare?: boolean;
  /**
   * With `bare`, the screen's own colour behind the buttons so nothing shows
   * under them, still with no edge (user, 2026-11-29: the tenant's agreement).
   */
  solid?: boolean;
  /**
   * Reports the strip's real height.
   *
   * <p>For callers whose footer is not the standard one — a note under the
   * button, or several controls — where {@link PINNED_FOOTER_CLEARANCE} is the
   * wrong number and a second literal would drift from it.
   */
  onLayout?: ViewProps["onLayout"];
}>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = aboveTabBar ? TAB_BAR_ROW + insets.bottom : 0;

  // How far up the screen this footer reaches, told to the toast while this
  // screen is focused so a toast sits just above it (user, 2026-11-27).
  const id = useId();
  const reach = useRef(0);
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      setBottomBar(id, reach.current);
      return () => {
        focused.current = false;
        setBottomBar(id, null);
      };
    }, [id]),
  );
  function measure(event: LayoutChangeEvent) {
    reach.current = event.nativeEvent.layout.height + bottom;
    if (focused.current) setBottomBar(id, reach.current);
    onLayout?.(event);
  }

  return (
    <View
      onLayout={measure}
      pointerEvents="box-none"
      style={{
        ...(bare ? null : pinnedFooterEdge(colors)),
        backgroundColor: bare ? (solid ? colors.background : "transparent") : COMPACT_SCREEN_HEADERS ? colors.surface : colors.background,
        bottom,
        left: 0,
        position: "absolute",
        right: 0,
        // Sum, not max. The inset clears the system bar; the gap is the breathing
        // room below the button. Taking the larger of the two let a tall inset
        // swallow the gap entirely, so on an Android three-button navigation bar
        // the button sat flush against it. Where there is no inset this is still
        // just the gap, so nothing changes on iOS gesture bars or the web.
        // md matches the Property filters page (user, 2026-11-01).
        paddingBottom: (aboveTabBar ? 0 : insets.bottom) + spacing.md,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
      }}
    >
      {children}
    </View>
  );
}

/**
 * Bottom padding a scroll view needs so its last item clears a PinnedFooter.
 *
 * <p>The strip is the top gap, a 48pt button and the bottom gap — 86pt — plus a
 * little room so the last item does not sit flush on the strip's edge. It was
 * 132 while the footer carried a tall runway for its fade.
 */
export const PINNED_FOOTER_CLEARANCE = 104;
