import type { ComponentType } from "react";
import { Text, View } from "react-native";

import { Card } from "@/components/card";
import { AttentionArt, CriticalArt, UrgentArt, type EscalationArtProps } from "@/features/concerns/escalation-art";
import { FitText } from "@/components/fit-text";
import { escalationLabel, escalationRank, escalationReason } from "@/lib/concern-escalation";
import type { ConcernSummary } from "@/store/services/concern-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

type BannerConcern = Pick<ConcernSummary, "createdAt" | "escalationLevel" | "inProgressAt" | "lastActivityAt" | "reopenedAt" | "status">;
type Colors = ReturnType<typeof useTheme>["colors"];
// Colour vector art, not a white colour art (user, 2026-11-27).
type Tone = { art: ComponentType<EscalationArtProps>; fill: string; ink: string };

const LEVELS = ["ATTENTION", "ESCALATED", "CRITICAL"] as const;

/** Amber for Attention, red for Urgent and Critical. A soft tint, never a solid block. */
export function escalationPalette(level: string, colors: Colors): Tone | null {
  switch (escalationRank(level)) {
    case 3:
      return { art: CriticalArt, fill: colors.dangerSoft, ink: colors.danger };
    case 2:
      return { art: UrgentArt, fill: colors.dangerSoft, ink: colors.danger };
    case 1:
      return { art: AttentionArt, fill: colors.warningSoft, ink: colors.warningText };
    default:
      return null;
  }
}

/**
 * The head of an escalated concern card (user, 2026-11-27, redesigned the same
 * day): a full-width tinted band flush with the card's top edge, the level's
 * colour art, the level and why, and a three-step meter at the
 * right. The card under it is unchanged. Renders nothing when not escalated, so
 * the card puts its own padding back (see `ConcernCard`).
 */
export function EscalationBanner({ concern, inset = spacing.lg }: { concern: BannerConcern; inset?: number }) {
  const { colors, fonts, type } = useTheme();
  const tone = escalationPalette(concern.escalationLevel, colors);
  if (!tone) return null;
  const LevelArt = tone.art;
  const label = escalationLabel(concern.escalationLevel);
  const reason = escalationReason(concern);

  return (
    <View
      accessibilityLabel={`Escalation ${label}. ${reason}`}
      style={{
        alignItems: "center",
        backgroundColor: tone.fill,
        borderBottomColor: colors.border,
        borderBottomWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: inset,
        paddingVertical: spacing.sm + 2,
      }}
    >
      <LevelArt size={34} />
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.7, lineHeight: 14 }}>
          {label.toUpperCase()}
        </Text>
        <FitText minimumFontScale={0.8} numberOfLines={1} style={[type.caption, { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16 }]}>
          {reason}
        </FitText>
      </View>
      <EscalationLevelMeter level={concern.escalationLevel} />
    </View>
  );
}

/** Three short bars, filled up to the level: where it is on the way to Critical. */
export function EscalationLevelMeter({ level, wide = false }: { level: string; wide?: boolean }) {
  const { colors } = useTheme();
  const tone = escalationPalette(level, colors);
  const rank = escalationRank(level);
  return (
    <View accessibilityLabel={`Level ${rank} of 3`} style={{ flexDirection: "row", gap: wide ? 6 : 4, ...(wide ? { flex: 1 } : null) }}>
      {LEVELS.map((step, index) => (
        <View
          key={step}
          style={{
            backgroundColor: index < rank && tone ? tone.ink : colors.borderStrong,
            borderRadius: 3,
            height: wide ? 6 : 5,
            opacity: index < rank ? 1 : 0.55,
            ...(wide ? { flex: 1 } : { width: 12 }),
          }}
        />
      ))}
    </View>
  );
}

/**
 * The escalation, given a card of its own at the top of the owner's concern
 * screen (user, 2026-11-27): it used to be one grey fact tile among four. The
 * level and why, and the one thing that stops it rising.
 */
export function EscalationCallout({ concern }: { concern: BannerConcern }) {
  const { colors, fonts, type } = useTheme();
  const tone = escalationPalette(concern.escalationLevel, colors);
  if (!tone) return null;
  const LevelArt = tone.art;
  const rank = escalationRank(concern.escalationLevel);
  const stalled = concern.status === "IN_PROGRESS";
  const nextStep = stalled
    ? "Post a status note to inform the tenant."
    : rank < 3
      ? "Take it up so it stops rising."
      : "Take it up now. It has waited the longest it can.";

  return (
    <Card style={{ gap: 0, overflow: "hidden", padding: 0 }}>
      <View style={{ backgroundColor: tone.ink, height: 5 }} />
      <View style={{ alignItems: "center", backgroundColor: tone.fill, flexDirection: "row", gap: spacing.md, padding: spacing.lg }}>
        <LevelArt size={52} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.7 }}>
            {stalled ? "STALLED CONCERN" : "WAITING CONCERN"}
          </Text>
          <Text style={{ color: tone.ink, fontFamily: fonts.display, fontSize: 26, lineHeight: 31 }}>
            {escalationLabel(concern.escalationLevel)}
          </Text>
          <FitText minimumFontScale={0.8} numberOfLines={1} style={[type.caption, { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 12.5 }]}>
            {escalationReason(concern)}
          </FitText>
        </View>
      </View>
      {/* No Attention/Urgent/Critical row here (user, 2026-11-27): the band above says it. */}
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
        <Text style={[type.description, { color: colors.inkSoft }]}>{nextStep}</Text>
      </View>
    </Card>
  );
}
