import type { ReactNode } from "react";
import { useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { ChevronDisc } from "@/components/chevron-disc";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/*
 * Lifted out of the onboarding wizard (user, 2026-11-29) so the owner's
 * Tenancy agreement screen draws its duration and clauses in the same cards.
 */
/** Agreement settings use plain card titles and a summary when collapsed. */
export function CollapsibleSection({
  accentTail,
  art,
  children,
  collapsible = true,
  contentGap = 0,
  defaultOpen,
  divided,
  onContentLayout,
  summary,
  title,
  trailing,
}: {
  /** A line between the title and the content when open: the checklist's sections (2026-10-29). */
  divided?: boolean;
  accentTail?: string;
  /** A coloured drawing before the title (user, 2026-11-21). */
  art?: ReactNode;
  children: ReactNode;
  /** A control beside the title, before the chevron: the checklist's Add (2026-10-29). */
  trailing?: ReactNode;
  /**
   * False: the same card and title, always open, nothing to tap, the content
   * close under the title (user, 2026-10-28: Agreement document).
   */
  collapsible?: boolean;
  /** Space between a fixed card's title and its content (user, 2026-10-29: more on the term cards). */
  contentGap?: number;
  defaultOpen?: boolean;
  /** The content block's layout within the card, for a screen that measures what is inside (2026-11-29). */
  onContentLayout?: (event: LayoutChangeEvent) => void;
  summary?: string;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();
  const [toggled, setOpen] = useState(Boolean(defaultOpen));
  const open = collapsible ? toggled : true;

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        // The same lift as every Card, the keys card's (user, 2026-10-29).
        ...cardShadow(colors.shadow),
      }}
    >
      <AnimatedPressable
        accessibilityRole={collapsible ? "button" : "header"}
        accessibilityState={collapsible ? { expanded: open } : undefined}
        disabled={!collapsible}
        onPress={() => setOpen((current) => !current)}
        style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: collapsible ? spacing.md : spacing.xxs, paddingTop: spacing.md }}
      >
        {art ?? null}
        {/* The title and its summary on the left; the controls centred on the
            whole of it, title and summary together (user, 2026-10-29). */}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
            {title}{accentTail ? <Text style={{ color: colors.accent }}> {accentTail}</Text> : null}
          </Text>
          {!open && summary ? <Text style={[type.description, { color: colors.muted }]}>{summary}</Text> : null}
        </View>
        {trailing}
        {collapsible ? <ChevronDisc direction={open ? "up" : "down"} size={32} /> : null}
      </AnimatedPressable>

      {open ? (
        <View
          onLayout={onContentLayout}
          style={{
            gap: spacing.md,
            paddingBottom: spacing.lg,
            paddingHorizontal: spacing.lg,
            paddingTop: divided ? spacing.md : collapsible ? spacing.xs : contentGap,
            ...(divided ? { borderTopColor: colors.border, borderTopWidth: 1 } : null),
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}
