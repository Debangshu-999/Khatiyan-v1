import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useNavigation } from "expo-router";
import { ArrowLeft } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { FitText } from "@/components/fit-text";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The app-wide small header (user, 2026-10-31), which the user may ask to revert.
 *
 * <p><b>False puts every screen back on the old collapsing header with its
 * description.</b> See docs/compact-header-change.md for all that goes with it.
 */
export const COMPACT_SCREEN_HEADERS = true;
/** The back circle on its own, so it can go without undoing the rest. */
export const COMPACT_HEADER_BACK_BUTTON = true;

const BACK_SIZE = 36;
// The title's size (user, 2026-11-21: "a little smaller", from 22).
const TITLE_SIZE = 20;
const TITLE_LINE = 26;

/** No full stop at the end of a screen title (user, 2026-11-21, every screen): "Rooms and beds", not "Rooms and beds." */
export function withoutFullStop(text: string): string;
export function withoutFullStop(text: string | undefined): string | undefined;
export function withoutFullStop(text: string | undefined) {
  return text?.replace(/\.+\s*$/, "");
}

export type CompactHeaderContent = {
  /** The title at the left, beside the back button, instead of centred (Saved properties, user, 2026-11-14). */
  alignLeft?: boolean;
  badge?: ReactNode;
  /** No back arrow: a screen reached from a title switch goes back through it (Nudges, user 2026-11-21). */
  hideBack?: boolean;
  italicTail?: string;
  /** Instead of leaving the screen. Return true when it dealt with the press, false to leave anyway. */
  onBack?: () => boolean | void;
  /** Light text and controls over an explicitly dark screen surface. */
  onDark?: boolean;
  title: string;
  /**
   * Sibling screens named in the title, "Chats | Nudges" (user, 2026-11-21): the one shown in
   * blue, the others grey and tapped to go there. Replaces the title when given.
   */
  titleSwitch?: TitleSwitchItem[];
  trailing?: ReactNode;
};

export type TitleSwitchItem = { count?: number; label: string; onPress?: () => void; selected: boolean };

/**
 * Lets a header anywhere inside a screen's content draw above the scroll area,
 * so it is fixed without the screen being rewritten around it.
 */
export const CompactHeaderSlotContext = createContext<((content: CompactHeaderContent | null) => void) | null>(null);

export function CompactScreenHeader({
  content,
  inlineMargin = 0,
  surface,
}: {
  content: CompactHeaderContent;
  inlineMargin?: number;
  surface?: string;
}) {
  const slot = useContext(CompactHeaderSlotContext);
  const { alignLeft, badge, hideBack, italicTail, onBack, onDark, title, titleSwitch, trailing } = content;

  useLayoutEffect(() => {
    if (!slot) return;
    slot({ alignLeft, badge, hideBack, italicTail, onBack, onDark, title, titleSwitch, trailing });
    return () => slot(null);
  }, [alignLeft, badge, hideBack, italicTail, onBack, onDark, slot, title, titleSwitch, trailing]);

  return slot ? null : <CompactHeaderBar content={content} inlineMargin={inlineMargin} surface={surface} />;
}

export function CompactHeaderBar({
  content,
  inlineMargin = 0,
  surface,
}: {
  content: CompactHeaderContent;
  inlineMargin?: number;
  surface?: string;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  const router = useGuardedRouter();
  // Whether this header's own screen is a tab, asked of the navigator the screen sits in, not
  // of the app's route (user, 2026-11-22). The route moves the moment the next screen is
  // pushed: read live, the Chats tab's header flashed a back arrow as Nudges slid in
  // (2026-11-21); read once at mount, a screen pushed from Home mounted while the route
  // still said "(tabs)" and lost its back arrow. The screen's navigator never changes.
  const navigation = useNavigation();
  const [inTabs] = useState(() => navigation.getState()?.type === "tab");
  const [rightWidth, setRightWidth] = useState(0);
  const { alignLeft, badge, hideBack, onBack, onDark, titleSwitch, trailing } = content;
  const title = withoutFullStop(content.title);
  const italicTail = withoutFullStop(content.italicTail);

  // A tab is a root, with nothing behind it to go back to. Every other screen
  // has the button even with no history, as after a reload on web, which goes Home.
  const showBack = COMPACT_HEADER_BACK_BUTTON && !hideBack && (Boolean(onBack) || !inTabs);
  const hasRight = Boolean(badge || trailing);
  // A tab's title starts at the left (user, 2026-10-31). Everywhere else both
  // sides take the wider one's width, so the title stays on the screen's centre.
  const leftAligned = (inTabs && !showBack) || Boolean(alignLeft);
  const sideWidth = Math.max(showBack ? BACK_SIZE : 0, hasRight ? rightWidth : 0);

  return (
    <View
      style={{
        alignItems: "center",
        // Opaque and the same white as the page, with no line or shadow, so the
        // page reads as sliding under it (user, 2026-10-31).
        backgroundColor: surface ?? colors.surface,
        flexDirection: "row",
        gap: spacing.sm,
        marginHorizontal: inlineMargin,
        minHeight: 60,
        paddingHorizontal: 18,
        paddingVertical: spacing.sm,
        zIndex: 2,
      }}
    >
      <View style={{ display: leftAligned && !showBack ? "none" : "flex", width: leftAligned ? BACK_SIZE : sideWidth }}>
        {showBack ? (
          <AnimatedPressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            onPress={() => {
              if (onBack?.() === true) return;
              if (router.canGoBack()) router.back();
              else router.replace("/");
            }}
            // The bare arrow, no ring around it (user, 2026-11-15, app-wide).
            // Nudged toward the edge (user, 2026-11-21): the arrow sat too far in.
            style={{ alignItems: "center", borderRadius: 999, height: BACK_SIZE, justifyContent: "center", marginLeft: -8, width: BACK_SIZE }}
          >
            <ArrowLeft color={onDark ? "#FFFFFF" : isDark ? colors.ink : "#000000"} size={21} strokeWidth={2.75} />
          </AnimatedPressable>
        ) : null}
      </View>

      {titleSwitch ? (
        // Each name its own text, so an unread count can sit as a bubble at its top right
        // (user, 2026-11-21) rather than run on as more text.
        <View style={{ alignItems: "center", flex: 1, flexDirection: "row", justifyContent: leftAligned ? "flex-start" : "center", minWidth: 0 }}>
          {titleSwitch.map((item, index) => (
            <View key={item.label} style={{ alignItems: "center", flexDirection: "row" }}>
              {index > 0 ? (
                <Text style={[type.brand, { color: colors.borderStrong, fontSize: TITLE_SIZE, lineHeight: TITLE_LINE }]}>{"  |  "}</Text>
              ) : null}
              <View style={{ paddingRight: item.count ? 12 : 0 }}>
                <Text
                  accessibilityLabel={item.count ? `${item.label}, ${item.count} new` : item.label}
                  accessibilityRole={item.selected ? "header" : "link"}
                  accessibilityState={{ selected: item.selected }}
                  onPress={item.selected ? undefined : item.onPress}
                  style={[type.brand, { color: item.selected ? colors.primary : colors.muted, fontSize: TITLE_SIZE, lineHeight: TITLE_LINE }]}
                >
                  {item.label}
                </Text>
                {item.count ? (
                  <View
                    pointerEvents="none"
                    style={{
                      alignItems: "center",
                      backgroundColor: colors.danger,
                      borderRadius: 999,
                      height: 16,
                      justifyContent: "center",
                      minWidth: 16,
                      paddingHorizontal: 4,
                      position: "absolute",
                      right: -6,
                      top: -2,
                    }}
                  >
                    <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 10, lineHeight: 12 }}>
                      {item.count > 99 ? "99+" : item.count}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : (
      <FitText style={[type.brand, { color: onDark ? "#FFFFFF" : colors.ink, flex: 1, fontSize: TITLE_SIZE, lineHeight: TITLE_LINE, textAlign: leftAligned ? "left" : "center" }]}>
        {title}
        {italicTail ? (
          <Text style={[type.brandItalic, { color: onDark ? "#FFE4AA" : colors.accent, fontSize: TITLE_SIZE, lineHeight: TITLE_LINE }]}>{` ${italicTail}`}</Text>
        ) : null}
      </FitText>
      )}

      <View style={{ height: BACK_SIZE, justifyContent: "center", width: leftAligned ? (hasRight ? rightWidth : 0) : sideWidth }}>
        {hasRight ? (
          <View
            onLayout={(event) => setRightWidth(event.nativeEvent.layout.width)}
            style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, position: "absolute", right: 0 }}
          >
            {badge}
            {trailing}
          </View>
        ) : null}
      </View>
    </View>
  );
}
