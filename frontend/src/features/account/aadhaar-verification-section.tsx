import { useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, ChevronRight, CircleHelp } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { Divider } from "@/components/divider";
import { HowItWorksSheet } from "@/components/how-it-works-sheet";
import { IdentityCardArt } from "@/components/id-card-art";
import { VerifiedTenantModal, formatBadgeDate } from "@/features/account/verified-tenant-modal";
import type { VerifiedTenantBadge } from "@/store/services/auth-api";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** "28 Nov 2026, 10:32 pm", in India time. */
function formatVerifiedMoment(iso: string) {
  const time = new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return `${formatBadgeDate(iso)}, ${time.toLowerCase()}`;
}

/**
 * Aadhaar verification on the Account tab, above Share details (user, 2026-11-28).
 * Once verified, the Verified tenant card stands on its own: a wash with the
 * ticked card and the badge's words, then what the check did, then View badge.
 * Until then, a section headed by the identity card with the upload option.
 */
export function AadhaarVerificationSection({
  canVerify,
  locked,
  verifiedTenant,
}: {
  canVerify: boolean;
  /** A tenancy holds name, date of birth and gender: a new check waits for its end. */
  locked: boolean;
  verifiedTenant: VerifiedTenantBadge | null;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  const router = useRouter();
  const [badgeOpen, setBadgeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  if (verifiedTenant) {
    const bold = { color: colors.ink, fontFamily: fonts.sansBold };
    return (
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderCurve: "continuous",
          borderRadius: radii.card,
          borderWidth: 1,
          overflow: "hidden",
          ...cardShadow(colors.shadow),
        }}
      >
        <LinearGradient
          colors={isDark ? ["#0F2A22", "#16244A"] : ["#E3F7EE", "#E8EFFF"]}
          end={{ x: 1, y: 1 }}
          start={{ x: 0, y: 0 }}
          style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, padding: spacing.md }}
        >
          <IdentityCardArt size={68} status="verified" />
          <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 18 }}>Verified tenant</Text>
              <BadgeCheck color="#FFFFFF" fill="#4ADE80" size={20} strokeWidth={2.2} />
            </View>
            <Text style={[type.caption, { color: colors.inkSoft, fontFamily: fonts.sansMedium }]}>
              Aadhaar verified on {formatBadgeDate(verifiedTenant.verifiedAt)}
            </Text>
          </View>
        </LinearGradient>

        <View style={{ gap: spacing.md, padding: spacing.md }}>
          <Text style={[type.body, { color: colors.inkSoft, fontSize: 13, lineHeight: 19 }]}>
            Your Aadhaar was verified on <Text style={bold}>{formatVerifiedMoment(verifiedTenant.verifiedAt)}</Text>.
            Your <Text style={bold}>name</Text>, <Text style={bold}>date of birth</Text>, <Text style={bold}>gender</Text> and{" "}
            <Text style={bold}>address</Text> from it were added to your account.{" "}
            {locked
              ? "These details are locked for the duration of your current tenancy. A new verification can be completed once your current tenancy ends."
              : "If your name, date of birth or gender is changed, a new verification is required to restore the badge."}
            {" "}You are now a <Text style={bold}>verified tenant</Text>, and properties can see this verification status in your next tenancy.
          </Text>
          <AnimatedPressable
            accessibilityLabel="View your Verified tenant badge"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setBadgeOpen(true)}
            style={{ alignSelf: "center", borderRadius: 999, overflow: "hidden" }}
          >
            {/* A small pill in the app's purple gradient (user, 2026-11-28). */}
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
        </View>

        {badgeOpen ? <VerifiedTenantModal badge={verifiedTenant} onClose={() => setBadgeOpen(false)} /> : null}
      </View>
    );
  }

  if (!canVerify) return null;

  return (
    <Card style={{ gap: spacing.sm, padding: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        {/* The card a little left, closer to the title (user, 2026-11-29). */}
        <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
          <View style={{ marginLeft: -4 }}>
            <IdentityCardArt size={26} />
          </View>
          <Text accessibilityRole="header" style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 16 }}>
            Aadhaar verification
          </Text>
          {/* The check's points behind a ?, beside the title (user, 2026-11-29). */}
          <AnimatedPressable
            accessibilityLabel="How Aadhaar verification works"
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => setHelpOpen(true)}
            style={{ marginLeft: 1 }}
          >
            <CircleHelp color={colors.muted} size={16} strokeWidth={2.2} />
          </AnimatedPressable>
        </View>
        <Divider style={{ marginHorizontal: -spacing.md }} />
      </View>

      {/* The upload option: a grey section with the card and its up arrow, and a small black button. */}
      <View
        style={{
          alignItems: "center",
          backgroundColor: colors.surfaceSunken,
          borderColor: colors.borderStrong,
          borderCurve: "continuous",
          borderRadius: radii.card,
          borderStyle: "dashed",
          borderWidth: 1.5,
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.lg,
        }}
      >
        <IdentityCardArt size={72} status="upload" />
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>Verify with your e-Aadhaar</Text>
        <Text style={[type.caption, { color: colors.muted, textAlign: "center" }]}>
          Upload the PDF from the UIDAI website to become a Verified tenant.
        </Text>
        <AnimatedPressable
          accessibilityLabel="Verify your Aadhaar"
          accessibilityRole="button"
          onPress={() => router.push("/verify-aadhaar")}
          style={{ backgroundColor: colors.ink, borderRadius: 999, marginTop: 2, paddingHorizontal: spacing.lg, paddingVertical: 8 }}
        >
          <Text style={{ color: colors.surface, fontFamily: fonts.sansBold, fontSize: 13 }}>Verify</Text>
        </AnimatedPressable>
      </View>
      {helpOpen ? (
        <HowItWorksSheet
          eyebrow="Aadhaar verification"
          onClose={() => setHelpOpen(false)}
          showStepTitles
          steps={AADHAAR_CHECK_STEPS}
          title="How it works"
        />
      ) : null}
    </Card>
  );
}

/** The account check's four points, as on the check itself (user, 2026-11-29). */
const AADHAAR_CHECK_STEPS = [
  {
    body: "Your name here must match your Aadhaar exactly, middle name included. If it does not, change it in your account. Verified names will be locked once you sign the tenancy.",
    title: "Name matching",
  },
  {
    body: "Your date of birth and gender are taken from your Aadhaar and replace what is in your account. They are locked once you sign the agreement. You must be 18 or older.",
    title: "Details from your Aadhaar",
  },
  {
    body: "Successful Aadhaar verification makes you a verified tenant, and the status will be visible across current and future tenancies.",
    title: "Verified tenant",
  },
  {
    body: "Download your e-Aadhaar PDF from the official UIDAI website. It needs an OTP on your Aadhaar mobile, which must be this phone's number.",
    title: "Get your e-Aadhaar",
  },
];
