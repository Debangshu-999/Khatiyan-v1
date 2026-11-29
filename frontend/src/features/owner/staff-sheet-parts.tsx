import type { ComponentType, ReactNode } from "react";
import { Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronRight, Folder, Plus, type LucideProps } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { FitText } from "@/components/fit-text";
import { WalletArt } from "@/features/account/settings-art";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The pieces the staff sheets are built from (user, 2026-11-27): a card per
 * topic with its colour art and heading, rows with an art each, a locked field
 * that reads as a fact, and the person's hero card at the top of their details.
 */

const ROW_ART = 30;

/** A card of related fields or facts, headed by its colour art and a title. */
export function SheetSection({ art: Art, children, title }: { art: ComponentType<LucideProps>; children: ReactNode; title: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <Art size={26} />
        <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 16 }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** One fact in a section: its art, the label, and the value at the right. */
export function SheetFactRow({
  art: Art,
  first = false,
  label,
  tone = "ink",
  value,
}: {
  art: ComponentType<LucideProps>;
  first?: boolean;
  label: string;
  tone?: "ink" | "good" | "muted";
  value: string;
}) {
  const { colors, fonts, type } = useTheme();
  const valueColor = tone === "good" ? colors.jade : tone === "muted" ? colors.muted : colors.ink;
  return (
    <View
      style={{
        alignItems: "center",
        borderTopColor: colors.border,
        borderTopWidth: first ? 0 : 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingTop: first ? 0 : spacing.sm,
      }}
    >
      <Art size={ROW_ART} />
      <Text style={[type.description, { color: colors.muted, flex: 1 }]}>{label}</Text>
      <FitText numberOfLines={2} style={{ color: valueColor, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 14, maxWidth: "58%", textAlign: "right" }}>
        {value}
      </FitText>
    </View>
  );
}

/** A field that cannot be changed here, shown as a fact with why. */
export function LockedField({ hint, label, value }: { hint: string; label: string; value: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.label, { color: colors.muted }]}>{label}</Text>
      <View
        style={{
          backgroundColor: colors.surfaceSunken,
          borderColor: colors.border,
          borderCurve: "continuous",
          borderRadius: 14,
          borderWidth: 1.5,
          justifyContent: "center",
          minHeight: 50,
          paddingHorizontal: spacing.md,
        }}
      >
        <FitText style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 15 }}>{value}</FitText>
      </View>
      <Text style={[type.caption, { color: colors.kicker, lineHeight: 17 }]}>{hint}</Text>
    </View>
  );
}

/**
 * The person at the top of their details: the brand navy, their initials in a
 * ringed disc, name, phone and record code, and their status at the right.
 */
export function PersonHeroCard({ code, name, phone, status }: { code: string; name: string; phone: string; status: string | null }) {
  const { fonts } = useTheme();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <LinearGradient
      colors={["#14315F", "#24497F"]}
      end={{ x: 1, y: 1 }}
      start={{ x: 0, y: 0 }}
      style={{ borderCurve: "continuous", borderRadius: radii.card, flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "center" }}
    >
      <View style={{ alignItems: "center", backgroundColor: "#2F5A96", borderColor: "#AEB9CC", borderRadius: 999, borderWidth: 2, height: 56, justifyContent: "center", width: 56 }}>
        <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 20 }}>{initials || "?"}</Text>
      </View>
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <FitText numberOfLines={1} style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 19 }}>{name}</FitText>
        <Text style={{ color: "#C8D3E6", fontFamily: fonts.sansMedium, fontSize: 13.5 }}>{phone}</Text>
        <Text style={{ color: "#AEB9CC", fontFamily: fonts.sansBold, fontSize: 11.5, letterSpacing: 0.4 }}>{code}</Text>
      </View>
      {status ? (
        <View style={{ backgroundColor: "rgba(255, 255, 255, 0.16)", borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 11.5 }}>{status}</Text>
        </View>
      ) : null}
    </LinearGradient>
  );
}

/** The disc colours: managers navy, staff by category, past employees grey. */
const AVATAR_TONES = {
  manager: ["#14315F", "#2F5A96"],
  past: ["#475569", "#94A3B8"],
  staff: [
    ["#0F766E", "#14B8A6"],
    ["#6D28D9", "#8B5CF6"],
    ["#B45309", "#F59E0B"],
    ["#BE185D", "#EC4899"],
    ["#15803D", "#22C55E"],
  ],
} as const;

export type AvatarTone = "manager" | "past" | { staffCategory: string };

/** A staff category's colours: the same pair its people's discs and its filter row use. */
export function categoryColors(name: string): readonly [string, string] {
  return toneColors({ staffCategory: name });
}

function toneColors(tone: AvatarTone): readonly [string, string] {
  if (tone === "manager") return AVATAR_TONES.manager;
  if (tone === "past") return AVATAR_TONES.past;
  const name = tone.staffCategory.toLowerCase();
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  return AVATAR_TONES.staff[hash % AVATAR_TONES.staff.length];
}

/** A person's initials on a coloured disc (user, 2026-11-27: the staff rows). */
export function InitialsAvatar({ name, size = 44, tone }: { name: string; size?: number; tone: AvatarTone }) {
  const { fonts } = useTheme();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <LinearGradient
      colors={toneColors(tone)}
      end={{ x: 1, y: 1 }}
      start={{ x: 0, y: 0 }}
      style={{ alignItems: "center", borderRadius: 999, height: size, justifyContent: "center", width: size }}
    >
      <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: size * 0.38 }}>{initials || "?"}</Text>
    </LinearGradient>
  );
}

/** Active, Not started or Ended: a tint and caps label, no dot. */
export function EmploymentPill({ label }: { label: string }) {
  const { colors, fonts } = useTheme();
  const tone = label === "Active"
    ? { background: colors.successSoft, ink: colors.successText }
    : label === "Ended"
      ? { background: colors.neutralSoft, ink: colors.neutralText }
      : { background: colors.warningSoft, ink: colors.warningText };
  return (
    <View style={{ backgroundColor: tone.background, borderRadius: 999, flexShrink: 0, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 0.4 }}>{label.toUpperCase()}</Text>
    </View>
  );
}

/**
 * A manager or staff member in the Team lists (user, 2026-11-27): their disc,
 * the record code over the name, then pay with its icon and their status, and
 * the category when they have one.
 */
export function StaffRecordRow({
  category,
  code,
  name,
  onPress,
  pay,
  status,
  tone,
  trailing,
}: {
  category?: string | null;
  code: string;
  name: string;
  /** Without one the row is read-only, like a daily worker's payable on Payroll. */
  onPress?: () => void;
  pay?: string | null;
  status?: string | null;
  tone: AvatarTone;
  /** In place of the chevron: the payable on a daily worker's row. */
  trailing?: ReactNode;
}) {
  const { colors, fonts, type } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel={onPress ? `Open ${name}` : name}
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, marginHorizontal: -spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md }}
    >
      <InitialsAvatar name={name} tone={tone} />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
          <FitText numberOfLines={1} style={[type.eyebrow, { color: colors.kicker, flexShrink: 1 }]}>{code}</FitText>
          {category ? (
            <View style={{ alignItems: "center", borderColor: colors.border, borderRadius: 999, borderWidth: 1, flexDirection: "row", flexShrink: 0, gap: 3, paddingHorizontal: 6, paddingVertical: 1 }}>
              <Folder color={colors.muted} size={10} strokeWidth={2.4} />
              <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 10 }}>{category}</Text>
            </View>
          ) : null}
        </View>
        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 16 }}>{name}</FitText>
        {pay || status ? (
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            {pay ? (
              <>
                <WalletArt size={16} />
                <FitText numberOfLines={1} style={[type.description, { color: colors.inkSoft, flexShrink: 1 }]}>{pay}</FitText>
              </>
            ) : null}
            {status ? <EmploymentPill label={status} /> : null}
          </View>
        ) : null}
      </View>
      {trailing ?? (onPress ? <ChevronRight color={colors.muted} size={18} strokeWidth={2.2} /> : null)}
    </AnimatedPressable>
  );
}

/** A Team card's header (user, 2026-11-27): art and title, a borderless add, a full-width rule under it. */
export function TeamCardHeader({
  accessory,
  actionLabel,
  art: Art,
  onAction,
  title,
}: {
  accessory?: ReactNode;
  actionLabel?: string;
  art: ComponentType<LucideProps>;
  onAction?: () => void;
  title: string;
}) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <Art size={28} />
        <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.display, fontSize: 18 }}>{title}</FitText>
        {accessory}
        {actionLabel && onAction ? (
          <AnimatedPressable accessibilityLabel={actionLabel} accessibilityRole="button" hitSlop={8} onPress={onAction} style={{ alignItems: "center", flexDirection: "row", gap: 4 }}>
            <Plus color={colors.primary} size={16} strokeWidth={2.6} />
            <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 13.5 }}>{actionLabel}</Text>
          </AnimatedPressable>
        ) : null}
      </View>
      <View style={{ backgroundColor: colors.border, height: 1, marginHorizontal: -spacing.md }} />
    </View>
  );
}
