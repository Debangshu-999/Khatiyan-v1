import type { ComponentType, ReactNode } from "react";
import { Text, View } from "react-native";
import { ShieldCheck, type LucideProps } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";

import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { GenderPairIcon } from "@/components/gender-pair-icon";
import { HandsetArt, PersonArt } from "@/features/account/settings-art";

import { FitText } from "@/components/fit-text";
import { SheetShell } from "@/components/sheet-shell";
import { GENDER_LABELS } from "@/features/account/gender-picker";
import { VerifiedTenantBadgeArt } from "@/features/account/verified-tenant-badge-art";
import type { VerifiedTenantBadge } from "@/store/services/auth-api";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const BADGE_BLUE = "#2F6BEA";

/** "28 Nov 2026", in India time. */
export function formatBadgeDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata", year: "numeric" });
}

/** "** ** 2001": the year alone, for an owner (user, 2026-11-29). */
function maskedDob(iso: string | null) {
  if (!iso) return "-";
  return `** ** ${iso.slice(0, 4)}`;
}

function formatDob(iso: string | null) {
  if (!iso) return "-";
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", timeZone: "UTC", year: "numeric",
  });
}

/**
 * The Verified tenant badge, opened from the badge beside the name or the
 * Aadhaar verification card (user, 2026-11-28): no title, the drawn badge close
 * to the top, "Aadhaar verified on", and the details as small cards with their
 * marks, the mobile with a green Matched pill.
 */
export function VerifiedTenantModal({
  badge,
  maskDob = false,
  onClose,
}: {
  badge: VerifiedTenantBadge;
  /** An owner's view: the year only, day and month hidden, for privacy (user, 2026-11-29). */
  maskDob?: boolean;
  onClose: () => void;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  return (
    <SheetShell onClose={onClose} size="content" title="">
      <View style={{ alignItems: "center", gap: 2, paddingBottom: spacing.md }}>
        <VerifiedTenantBadgeArt size={104} />
        <Text style={{ color: BADGE_BLUE, fontFamily: fonts.display, fontSize: 20, marginTop: spacing.xs }}>Verified tenant</Text>
        <Text style={[type.caption, { color: colors.muted }]}>Aadhaar verified on {formatBadgeDate(badge.verifiedAt)}</Text>
      </View>

      <View style={{ gap: spacing.sm }}>
        {/* Name on its own row, then mobile, date of birth and gender (user, 2026-11-28). */}
        <DetailTile icon={PersonArt} label="Verified name" value={badge.fullName} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <MiniTile art={<HandsetArt size={20} />} label="Mobile" value="Matched" />
          <MiniTile art={<ColorCalendarIcon size={20} />} label="Date of birth" value={maskDob ? maskedDob(badge.dateOfBirth) : formatDob(badge.dateOfBirth)} />
          <MiniTile art={<GenderPairIcon size={20} />} label="Gender" value={badge.gender ? GENDER_LABELS[badge.gender] : "-"} />
        </View>
      </View>

      {/* A note with its mark, not bare text under the cards (user, 2026-11-28). */}
      <View
        style={{
          alignItems: "center",
          borderColor: colors.jade,
          borderCurve: "continuous",
          borderRadius: 12,
          borderStyle: "dashed",
          borderWidth: 1.2,
          marginTop: spacing.sm,
          overflow: "hidden",
        }}
      >
        {/* A pale green wash inside the dashed edge (user, 2026-11-28). */}
        <LinearGradient
          colors={isDark ? ["#0F2A22", "#123526"] : ["#F0FDF4", "#DCFCE7"]}
          end={{ x: 1, y: 1 }}
          start={{ x: 0, y: 0 }}
          style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm }}
        >
          {/* The Account status card's own mark: a filled green shield with a white tick. */}
          <ShieldCheck color="#FFFFFF" fill={colors.jade} size={26} strokeWidth={2.1} />
          <Text style={[type.caption, { color: colors.inkSoft, flex: 1, fontFamily: fonts.sansSemiBold, lineHeight: 17 }]}>
            Properties can see this badge when you request to join them, so further verification might not be required.
          </Text>
        </LinearGradient>
      </View>
    </SheetShell>
  );
}

/** The Account screen's own coloured calendar, at tile size. */
function CalendarTileIcon({ size }: LucideProps) {
  return <ColorCalendarIcon size={typeof size === "number" ? size + 2 : 18} />;
}

/** The gender card's own sign pair, the one Account uses, at tile size. */
function GenderTileIcon({ size }: LucideProps) {
  return <GenderPairIcon size={typeof size === "number" ? size + 2 : 18} />;
}

/** One verified detail as a small card: its mark in an outlined disc, the label above the value. */
export function DetailTile({
  icon: Icon,
  label,
  trailing,
  value,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  trailing?: React.ReactNode;
  value: string;
}) {
  const { colors, fonts, type } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flex: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: spacing.sm + 2,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "center", borderColor: colors.borderStrong, borderRadius: 999, borderWidth: 1, height: 34, justifyContent: "center", width: 34 }}>
        <Icon color={BADGE_BLUE} size={20} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[type.caption, { color: colors.muted, fontSize: 11.5 }]}>{label}</Text>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{value}</Text>
      </View>
      {trailing}
    </View>
  );
}

/** A small upright tile, three to a row: the coloured mark, the label, the value. */
export function MiniTile({ art, grow = 1, label, value }: { art: ReactNode; grow?: number; label: string; value: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flex: grow,
        gap: 4,
        minWidth: 0,
        padding: spacing.sm + 2,
        ...cardShadow(colors.shadow),
      }}
    >
      {art}
      {/* Shrinks rather than cuts a longer label like "Date of birth". */}
      <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, fontSize: 11 }]}>{label}</FitText>
      <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
        {value}
      </FitText>
    </View>
  );
}
