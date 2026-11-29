import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { ChecklistArt } from "@/components/checklist-art";
import { GhostText, useIsSkeleton } from "@/components/skeletons/boundary";
import { Skeleton } from "@/components/skeletons/primitives";
import { FactColumn } from "@/features/tenancy/request-form-cards";
import { radii, spacing } from "@/theme/spacing";
import { cardShadow } from "@/theme/shadows";
import { useTheme } from "@/theme/use-theme";

/** The green accepted card and the yellow one waiting on the tenant (user, 2026-11-11). */
export const CHECKLIST_TONES = {
  accepted: { border: "#A6F4C5", caption: "#067647", colors: ["#ECFDF3", "#D1FADF"] as const, rule: "#6CE9A6" },
  // A dispute waiting on the property (user, 2026-11-21).
  disputed: { border: "#FECDCA", caption: "#B42318", colors: ["#FEF3F2", "#FEE4E2"] as const, rule: "#FDA29B" },
  pending: { border: "#FEDF89", caption: "#B54708", colors: ["#FFFAEB", "#FEF0C7"] as const, rule: "#FEC84B" },
};

/**
 * The checklist's state on a card (user, 2026-11-11): the art, a title and
 * what it means, and below a perforated tear three counts.
 */
export function ChecklistStateCard({
  facts,
  message,
  title,
  tone,
}: {
  facts: { label: string; tone?: string; value: string }[];
  message: string;
  title: string;
  tone: keyof typeof CHECKLIST_TONES;
}) {
  const { colors, fonts, type } = useTheme();
  const palette = CHECKLIST_TONES[tone];
  const skeleton = useIsSkeleton();
  const notch = { backgroundColor: colors.background, borderColor: palette.border, borderRadius: 999, borderWidth: 1, height: 20, position: "absolute", top: -10, width: 20 } as const;
  return (
    <View style={{ borderRadius: radii.card, ...cardShadow(colors.shadow) }}>
      <LinearGradient
        colors={palette.colors}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ borderColor: palette.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, overflow: "hidden" }}
      >
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, minHeight: 150, padding: spacing.lg }}>
          <View style={{ flex: 1, gap: spacing.xs, minWidth: 0 }}>
            <GhostText fit={false} ghostWidth="40%" style={[type.caption, { color: palette.caption }]}>Move-in record</GhostText>
            <GhostText fit={false} ghostWidth="65%" style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 22, lineHeight: 27 }}>{title}</GhostText>
            <GhostText fit={false} ghostWidth="90%" style={[type.caption, { color: colors.inkSoft, lineHeight: 17 }]}>{message}</GhostText>
          </View>
          {skeleton ? <Skeleton height={80} radius={16} width={80} /> : <ChecklistArt pending={tone !== "accepted"} />}
        </View>
        {/* The tear line: a dashed rule between two notches cut into the edges. */}
        <View style={{ height: 1 }}>
          <View style={{ borderColor: palette.rule, borderStyle: "dashed", borderTopWidth: 1.5, marginHorizontal: spacing.md }} />
          <View style={[notch, { left: -11 }]} />
          <View style={[notch, { right: -11 }]} />
        </View>
        <View style={{ flexDirection: "row", paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
          {facts.map((fact, index) => (
            <FactColumn divided={index > 0} key={fact.label} label={fact.label} tone={fact.tone} value={fact.value} />
          ))}
        </View>
      </LinearGradient>
    </View>
  );
}

/** A checklist date, "21 Nov 2026", in India time. */
export function formatChecklistDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata", year: "numeric" }).format(date);
}
