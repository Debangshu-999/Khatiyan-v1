import { useState, type ReactNode } from "react";
import { IdentityCardArt } from "@/components/id-card-art";
import { Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  BadgeCheck,
  Check,
  ChevronRight,
  Clock3,
  IdCard,
  Info,
  ShieldX,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react-native";

import { AlreadyVerifiedArt, ManualVerifiedArt } from "@/components/control-art";
import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { GenderPairIcon } from "@/components/gender-pair-icon";
import { IdCardArt, PersonArt } from "@/features/account/settings-art";
import { DetailTile, MiniTile, VerifiedTenantModal } from "@/features/account/verified-tenant-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import type { VerifiedTenantBadge } from "@/store/services/auth-api";

import { LoadFailedCard } from "@/components/load-failed";
import { FitText } from "@/components/fit-text";
import { Section } from "@/components/section";
import { cardName } from "@/lib/person-name";
import {
  useGetTenantIdentityChecksQuery,
  type TenantManualCheck,
} from "@/store/services/compliance-api";
import type { VerificationGrant, VerificationServiceCode } from "@/store/services/verification-api";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const CHECK_NAMES: Record<VerificationServiceCode, string> = {
  // Checked offline from the e-Aadhaar or card QR, not the Aadhaar App (user, 2026-11-28).
  AADHAAR: "Aadhaar verification",
  AADHAAR_OKYC: "Aadhaar OTP e-KYC",
};

const DOCUMENT_NAMES: Record<string, string> = {
  AADHAAR: "Aadhaar",
  DRIVING_LICENCE: "Driving licence",
  OTHER: "Other ID",
  PAN: "PAN",
  PASSPORT: "Passport",
  VOTER_ID: "Voter ID",
};

const GENDER_NAMES: Record<string, string> = {
  FEMALE: "Female",
  MALE: "Male",
  OTHER: "Other",
  TRANSGENDER: "Transgender",
};

type Tone = "good" | "bad" | "waiting" | "neutral";
type Outcome = "passed" | "failed" | "noted";
type Fact = { label: string; outcome: Outcome };

/**
 * How this tenant was verified, read from the record (user, 2026-10-31): each
 * e-KYC check with what it established, the manual ID check with who made it,
 * the declaration carried over from before Khatiyan, or plainly that nobody
 * verified them. A failed read says it failed: it must never read as "Not verified".
 */
export function TenantVerificationSection({ tenancyId }: { tenancyId: string }) {
  const query = useGetTenantIdentityChecksQuery(tenancyId, {
    refetchOnMountOrArgChange: true,
    skip: !tenancyId,
  });
  const checks = query.data;
  const nothingOnRecord =
    checks && checks.ekycChecks.length === 0 && !checks.manualCheck && !checks.verifiedBeforeKhatiyan;

  return (
    <View style={{ gap: spacing.sm }}>
      <Section title="Tenant verification" />
      {!checks && query.isError ? <LoadFailedCard error={query.error} onReload={() => void query.refetch()} /> : null}
      {!checks && !query.isError ? (
        <CheckCard art={<StatusDisc icon={Clock3} tone="neutral" />} subtitle="Reading the record." title="Loading" tone="neutral" />
      ) : null}
      {checks?.ekycChecks.map((check) => <EkycCard check={check} key={check.id} />)}
      {checks?.manualCheck ? <ManualCard check={checks.manualCheck} /> : null}
      {checks?.verifiedBeforeKhatiyan ? (
        <CheckCard
          art={<AlreadyVerifiedArt size={44} />}
          status="DECLARED"
          subtitle="Declared at onboarding. No check ran in the app."
          title="Verified before Khatiyan"
          tone="neutral"
        />
      ) : null}
      {/* The tenant's Verified tenant badge, for the property to open (user, 2026-11-28). */}
      {checks?.verifiedTenant ? <ViewBadgePill badge={checks.verifiedTenant} /> : null}
      {nothingOnRecord ? (
        <CheckCard
          art={<StatusDisc icon={ShieldX} tone="bad" />}
          status="NOT VERIFIED"
          subtitle="No identity check is on record for this stay."
          title="Not verified"
          tone="bad"
        />
      ) : null}
    </View>
  );
}

function EkycCard({ check }: { check: VerificationGrant }) {
  // A check taken from the tenant's Verified tenant badge says so (2026-11-28).
  // A passed Aadhaar check reads "Aadhaar verified" (user, 2026-11-29).
  const name = check.fromBadge
    ? "Verified tenant"
    : check.status === "VERIFIED" && check.serviceCode === "AADHAAR"
      ? "Aadhaar verified"
      : (CHECK_NAMES[check.serviceCode] ?? "e-KYC");

  if (check.status !== "VERIFIED") {
    const outOfAttempts = check.status === "EXHAUSTED";
    return (
      <CheckCard
        art={outOfAttempts ? <StatusDisc icon={ShieldX} tone="bad" /> : <IdentityCardArt size={52} status="upload" />}
        status={outOfAttempts ? "NOT VERIFIED" : "PENDING"}
        subtitle={outOfAttempts ? "Not verified. The tenant used every attempt." : "Pending. Waiting for the tenant to finish this check."}
        title={name}
        tone={outOfAttempts ? "bad" : "waiting"}
      >
        {/* Aadhaar has no limit on tries, so no meter (user, 2026-11-28). */}
        {check.limitedTries && check.attemptsGranted !== null && check.attemptsRemaining !== null ? (
          <AttemptsMeter granted={check.attemptsGranted} remaining={check.attemptsRemaining} />
        ) : null}
      </CheckCard>
    );
  }

  const facts: Fact[] = [];
  if (check.faceMatched !== null) {
    facts.push({ label: check.faceMatched ? "Face check passed" : "Face check failed", outcome: check.faceMatched ? "passed" : "failed" });
  }

  return (
    <CheckCard
      art={<IdentityCardArt size={52} status="verified" />}
      status="VERIFIED"
      subtitle={`Verified on ${formatInstant(check.verifiedAt)}`}
      title={name}
      tone="good"
    >
      <View style={{ gap: spacing.sm }}>
        <DetailTile icon={PersonArt} label="Name on Aadhaar" value={check.verifiedName ?? "-"} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <MiniTile art={<IdCardArt size={22} />} grow={1.4} label="Aadhaar ending" value={check.maskedIdLastFour ?? "-"} />
          <MiniTile art={<ColorCalendarIcon size={20} />} label="Age" value={check.adultAtVerification === null ? "-" : check.adultAtVerification ? "18+" : "Under 18"} />
          <MiniTile art={<GenderPairIcon size={20} />} label="Gender" value={check.verifiedGender ? (GENDER_NAMES[check.verifiedGender] ?? "-") : "-"} />
        </View>
      </View>
      <FactChips facts={facts} />
    </CheckCard>
  );
}

function ManualCard({ check }: { check: TenantManualCheck }) {
  const documentName = (check.documentType && DOCUMENT_NAMES[check.documentType]) || "Document";
  const checker = check.checkedByName
    ? `${cardName(check.checkedByName)}${check.checkedByRole === "OWNER" ? " (Owner)" : check.checkedByRole === "MANAGER" ? " (Manager)" : ""}`
    : "-";

  return (
    <CheckCard
      art={<ManualVerifiedArt size={44} />}
      status="VERIFIED"
      subtitle={`Checked on ${formatInstant(check.checkedAt)}`}
      title="Manual ID check"
      tone="good"
    >
      {/* Who checked on a row of its own, then three tiles (user, 2026-11-28). */}
      <View style={{ gap: spacing.sm }}>
        <DetailTile icon={PersonArt} label="Checked by" value={checker} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {/* The document first, a little wider (user, 2026-11-28). */}
          <MiniTile art={<IdCardArt size={22} />} grow={1.4} label={`${documentName} ending`} value={check.lastFour ?? "-"} />
          <MiniTile art={<ColorCalendarIcon size={20} />} label="Age" value={check.ageChecked ? "18+" : "-"} />
          <MiniTile art={<GenderPairIcon size={20} />} label="Gender" value={check.gender ? (GENDER_NAMES[check.gender] ?? "-") : "-"} />
        </View>
      </View>
    </CheckCard>
  );
}

/**
 * The tenant's badge as a card of its own under the checks (user, 2026-11-28): the
 * green badge and "<name> is a verified tenant", the View badge pill at the right.
 */
export function ViewBadgePill({ badge }: { badge: VerifiedTenantBadge }) {
  const { colors, fonts } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 2,
        ...cardShadow(colors.shadow),
      }}
    >
      {/* The badge close to the name, the name alone (user, 2026-11-28). */}
      <View style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: 4, minWidth: 0 }}>
        <AnimatedPressable accessibilityLabel="Open the Verified tenant badge" accessibilityRole="button" hitSlop={8} onPress={() => setOpen(true)}>
          <BadgeCheck color="#FFFFFF" fill="#4ADE80" size={22} strokeWidth={2.2} />
        </AnimatedPressable>
        <FitText numberOfLines={1} style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.sansSemiBold, fontSize: 13.5 }}>
          Verified tenant
        </FitText>
      </View>
      <AnimatedPressable
        accessibilityLabel="View the tenant's Verified tenant badge"
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={{ borderRadius: 999, overflow: "hidden" }}
      >
        <LinearGradient
          colors={["#3D6BEA", "#5A5CE6", "#7A52DC"]}
          end={{ x: 1, y: 0 }}
          start={{ x: 0, y: 0 }}
          style={{ alignItems: "center", flexDirection: "row", gap: 2, paddingLeft: 14, paddingRight: 10, paddingVertical: 6 }}
        >
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12 }}>View badge</Text>
          <ChevronRight color="#FFFFFF" size={14} strokeWidth={2.6} />
        </LinearGradient>
      </AnimatedPressable>
      {open ? <VerifiedTenantModal badge={badge} maskDob onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

/**
 * The tenant's Aadhaar verification as their Verified tenant badge holds it
 * (user, 2026-11-29): the same Aadhaar verified card as on the tenant profile,
 * for the owner's onboarding. Pressable there: choosing it onboards on the
 * badge with no further check.
 */
export function BadgeAadhaarCard({
  badge,
  onPress,
  selected = false,
}: {
  badge: VerifiedTenantBadge;
  onPress?: () => void;
  selected?: boolean;
}) {
  const adult = badge.dateOfBirth ? isAdultOn(badge.dateOfBirth, badge.verifiedAt) : null;
  const card = (
    <CheckCard
      art={<IdentityCardArt size={52} status="verified" />}
      selected={selected}
      status="VERIFIED"
      subtitle={`Verified on ${formatInstant(badge.verifiedAt)}`}
      title="Aadhaar verified"
      tone="good"
    >
      <View style={{ gap: spacing.sm }}>
        <DetailTile icon={PersonArt} label="Name on Aadhaar" value={badge.fullName || "-"} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <MiniTile art={<IdCardArt size={22} />} grow={1.4} label="Aadhaar ending" value={badge.aadhaarLastFour ?? "-"} />
          <MiniTile art={<ColorCalendarIcon size={20} />} label="Age" value={adult === null ? "-" : adult ? "18+" : "Under 18"} />
          <MiniTile art={<GenderPairIcon size={20} />} label="Gender" value={badge.gender ? (GENDER_NAMES[badge.gender] ?? "-") : "-"} />
        </View>
      </View>
    </CheckCard>
  );
  if (!onPress) return card;
  return (
    <AnimatedPressable
      accessibilityLabel="Use the tenant's Aadhaar verification"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
    >
      {card}
    </AnimatedPressable>
  );
}

/** 18 or over on the day of the check, from a yyyy-mm-dd birth date. */
function isAdultOn(dateOfBirth: string, at: string) {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const on = new Date(at);
  const turned18 = Date.UTC(year + 18, month - 1, day);
  return on.getTime() >= turned18;
}

/** A filled status disc with a white glyph, for the cards with no drawing of their own. */
function StatusDisc({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  const { colors } = useTheme();
  const fill = { bad: colors.danger, good: colors.jadeDeep, neutral: colors.muted, waiting: colors.warning }[tone];
  return (
    <View style={{ alignItems: "center", backgroundColor: fill, borderRadius: 999, height: 44, justifyContent: "center", width: 44 }}>
      <Icon color={colors.surface} size={22} strokeWidth={2.2} />
    </View>
  );
}

/**
 * One way of verifying (redesigned, user 2026-11-28): a soft wash in its
 * result's colour holding the check's own drawing, its name and date and a
 * solid status chip (user, 2026-11-28: green fill, white text), then its
 * details as tiles like the Verified tenant modal's.
 */
function CheckCard({
  art,
  children,
  selected = false,
  status,
  subtitle,
  title,
  tone,
}: {
  art: ReactNode;
  children?: ReactNode;
  /** Chosen as the onboarding's verification: a blue ring (user, 2026-11-29). */
  selected?: boolean;
  /** The chip's words, on a solid fill in the result's colour with white text. */
  status?: string;
  subtitle: string;
  title: string;
  tone: Tone;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  const wash: Record<Tone, [string, string]> = isDark
    ? { bad: ["#3A1418", "#2A1A1E"], good: ["#0F2A22", "#16244A"], neutral: ["#1F2430", "#1A1F2A"], waiting: ["#3A2A0E", "#2A2414"] }
    : { bad: ["#FEECEC", "#FFF5F5"], good: ["#E3F7EE", "#E8EFFF"], neutral: ["#F1F4F8", "#F7F9FC"], waiting: ["#FFF4DB", "#FFF9EC"] };
  const fill = { bad: colors.danger, good: colors.jadeDeep, neutral: colors.muted, waiting: colors.warning }[tone];

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: selected ? colors.primary : colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: selected ? 2 : 1,
        overflow: "hidden",
        ...cardShadow(colors.shadow),
      }}
    >
      <LinearGradient
        colors={wash[tone]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, padding: spacing.md }}
      >
        {art}
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 17 }}>
            {title}
          </FitText>
          <Text style={[type.caption, { color: colors.inkSoft, fontFamily: fonts.sansMedium }]}>{subtitle}</Text>
        </View>
        {status ? (
          <View style={{ backgroundColor: fill, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 10.5, letterSpacing: 0.4 }}>{status}</Text>
          </View>
        ) : null}
      </LinearGradient>
      {children ? <View style={{ gap: spacing.md, padding: spacing.md }}>{children}</View> : null}
    </View>
  );
}

/** What the check was about, as two small tiles side by side. */
function DetailTiles({ tiles }: { tiles: { icon: LucideIcon; label: string; value: string }[] }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {tiles.map(({ icon: Icon, label, value }) => (
        <View
          key={label}
          style={{
            borderColor: colors.border,
            borderCurve: "continuous",
            borderRadius: 12,
            borderWidth: 1,
            flex: 1,
            gap: 6,
            minWidth: 0,
            padding: spacing.sm + 2,
          }}
        >
          <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
            <Icon color={colors.primary} size={14} strokeWidth={2.3} />
            <Text numberOfLines={1} style={[type.caption, { color: colors.muted, flex: 1, fontSize: 11.5 }]}>{label}</Text>
          </View>
          <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>
            {value}
          </FitText>
        </View>
      ))}
    </View>
  );
}

/** What the check established, as chips: a green tick, a red cross, or a grey note. */
function FactChips({ facts }: { facts: Fact[] }) {
  const { colors, fonts } = useTheme();
  if (facts.length === 0) {
    return null;
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {facts.map(({ label, outcome }) => {
        const Mark = outcome === "passed" ? Check : outcome === "failed" ? X : Info;
        const markColor = outcome === "passed" ? colors.jadeDeep : outcome === "failed" ? colors.danger : colors.muted;
        return (
          <View
            key={label}
            style={{
              alignItems: "center",
              borderColor: outcome === "failed" ? colors.danger : colors.borderStrong,
              borderRadius: 999,
              borderWidth: 1,
              flexDirection: "row",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Mark color={markColor} size={13} strokeWidth={3} />
            <Text style={{ color: outcome === "failed" ? colors.danger : colors.inkSoft, fontFamily: fonts.sansSemiBold, fontSize: 12 }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The day it happened in India, whatever the phone's own zone. */
function formatInstant(value: string | null) {
  if (!value) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).format(new Date(value));
}

/** One segment per attempt given, filled while it is still left to use. */
function AttemptsMeter({ granted, remaining }: { granted: number; remaining: number }) {
  const { colors, fonts, type } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={[type.caption, { color: colors.muted }]}>Attempts left</Text>
        <Text style={{ color: remaining === 0 ? colors.danger : colors.ink, fontFamily: fonts.sansBold, fontSize: 13 }}>
          {`${remaining} of ${granted}`}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: granted }, (_, index) => (
          <View
            key={index}
            style={{
              backgroundColor: index < remaining ? colors.warning : colors.surfaceSunken,
              borderRadius: 999,
              flex: 1,
              height: 6,
            }}
          />
        ))}
      </View>
    </View>
  );
}
