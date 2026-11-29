import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeftRight, Check, ChevronRight, FileSignature } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { ActionButton } from "@/features/owner/owner-ui";
import { Card } from "@/components/card";
import { AlreadyVerifiedArt, KycVerificationArt, ManualVerificationArt } from "@/components/control-art";
import { SheetShell } from "@/components/sheet-shell";
import { VerifiedTenantBadgeArt } from "@/features/account/verified-tenant-badge-art";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The verification route's head (user, 2026-11-21): its drawing in a white disc
 * on a soft gradient in the drawing's own colours, the route's name and what it
 * asks, and the way back.
 */
// Each route's drawing, name, line and wash. BEFORE is an existing tenant
// verified when they moved in (user, 2026-11-21: drawn like the other two).
const ROUTES = {
  MANUAL: { art: ManualVerificationArt, dark: ["#1A2244", "#3A2414"], light: ["#E8EFFF", "#FFEBDD"], line: "Check their government photo ID yourself.", title: "Manual verification" },
  KYC: { art: KycVerificationArt, dark: ["#1A2244", "#16244A"], light: ["#E8EFFF", "#DCE8FF"], line: "They verify themselves through an official check.", title: "KYC verification" },
  // The tenant's Verified tenant badge (user, 2026-11-28).
  BADGE: { art: VerifiedTenantBadgeArt, dark: ["#16244A", "#0F2A22"], light: ["#E8EFFF", "#E3F7EE"], line: "They hold a Verified tenant badge. Nothing for them to do.", title: "Verified tenant" },
  BEFORE: { art: AlreadyVerifiedArt, dark: ["#0F2A22", "#1A2244"], light: ["#E3F7EE", "#E8EFFF"], line: "You checked their ID when they moved in.", title: "Already verified" },
} as const;

export function VerifyRouteHeader({ kind, onChange }: { kind: keyof typeof ROUTES; onChange?: () => void }) {
  const { colors, fonts, isDark } = useTheme();
  const route = ROUTES[kind];
  const Art = route.art;
  const wash = isDark ? route.dark : route.light;
  return (
    <View style={{ gap: spacing.sm }}>
    <View style={{ borderCurve: "continuous", borderRadius: 14, overflow: "hidden" }}>
      <LinearGradient
        colors={wash as [string, string]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, padding: spacing.sm }}
      >
        <View style={{ alignItems: "center", backgroundColor: colors.surface, borderRadius: 999, height: 50, justifyContent: "center", width: 50 }}>
          <Art size={36} />
        </View>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16.5 }}>
            {route.title}
          </Text>
          <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16 }}>
            {route.line}
          </Text>
        </View>
      </LinearGradient>
    </View>
    {/* The way back to the choice, as a full-width filled button under the card
        (user, 2026-11-21): the Add room gradient, a swap mark. In a row, since the
        button is flex 1 and would otherwise grow down the column. */}
    {onChange ? (
      <View style={{ flexDirection: "row" }}>
        <ActionButton icon={ArrowLeftRight} label="Change verification method" onPress={onChange} variant="gradient" />
      </View>
    ) : null}
    </View>
  );
}

/**
 * The owner's declaration under the ID details, redrawn (user, 2026-11-21): its
 * mark and name, the start of the statement as a quote, the whole of it one tap
 * away in a sheet, and one large row to confirm it, green once confirmed. The
 * statement is long by law, so the card shows enough to know what it is.
 */
export function DeclarationCard({ checked, onToggle, previewLines = 3, statement, subtitle = "What you confirm about the ID you checked" }: {
  checked: boolean;
  onToggle: () => void;
  /** Lines of the statement shown before Read in full (user, 2026-11-28: more where the screen has room). */
  previewLines?: number;
  statement: string;
  subtitle?: string;
}) {
  const { colors, fonts } = useTheme();
  const [reading, setReading] = useState(false);
  const violet = "#7C3AED";
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: `${violet}1A`, borderRadius: 12, height: 38, justifyContent: "center", width: 38 }}>
            <FileSignature color={violet} size={19} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Your declaration</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{subtitle}</Text>
          </View>
        </View>

        {/* The statement's opening, as a quote, and the way to the rest. */}
        <View style={{ backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 12, flexDirection: "row", overflow: "hidden" }}>
          <View style={{ backgroundColor: violet, width: 3 }} />
          <View style={{ flex: 1, gap: spacing.xs, padding: spacing.md }}>
            <Text numberOfLines={previewLines} style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19 }}>
              {statement || "Loading the declaration"}
            </Text>
            {statement ? (
              <AnimatedPressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => setReading(true)}
                style={{ alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 2 }}
              >
                <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 12.5 }}>Read in full</Text>
                <ChevronRight color={colors.primary} size={14} strokeWidth={2.5} />
              </AnimatedPressable>
            ) : null}
          </View>
        </View>

        <AnimatedPressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          disabled={!statement}
          onPress={onToggle}
          style={{
            alignItems: "center",
            backgroundColor: checked ? colors.jadeSoft : colors.surface,
            borderColor: checked ? colors.jade : colors.borderStrong,
            borderCurve: "continuous",
            borderRadius: radii.card,
            borderWidth: checked ? 1.5 : 1,
            flexDirection: "row",
            gap: spacing.sm,
            padding: spacing.md,
          }}
        >
          <View
            style={{
              alignItems: "center",
              backgroundColor: checked ? colors.jade : colors.surface,
              borderColor: checked ? colors.jade : colors.borderStrong,
              borderRadius: 7,
              borderWidth: 1.5,
              height: 24,
              justifyContent: "center",
              width: 24,
            }}
          >
            {checked ? <Check color="#FFFFFF" size={15} strokeWidth={3} /> : null}
          </View>
          <Text style={{ color: checked ? colors.jade : colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>
            I make this declaration
          </Text>
        </AnimatedPressable>
      </View>

      {reading ? (
        <SheetShell onClose={() => setReading(false)} title="Your declaration">
          <ScrollView style={{ maxHeight: 460 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 22 }}>{statement}</Text>
          </ScrollView>
        </SheetShell>
      ) : null}
    </Card>
  );
}
