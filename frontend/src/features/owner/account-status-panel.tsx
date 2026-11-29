import { Text, View } from "react-native";
import { BadgeCheck, CircleCheck, CircleX, Phone, UserRoundX } from "lucide-react-native";

import { AbsentArt, ActiveTenancyArt, CreateTenancyArt } from "@/components/control-art";
import { FitText } from "@/components/fit-text";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Who the number belongs to, as one designed panel (user, 2026-11-21): a tinted
 * ground in the outcome's colour, its drawing, the name and number, a chip that
 * names the outcome, and what it means under a rule. Green for an existing
 * Khatiyan account, violet for a new one, red when they cannot be onboarded.
 */
export function AccountStatusPanel({
  canOnboard,
  refusedLabel = "Cannot be onboarded",
  exists,
  message,
  name,
  phone,
  verifiedTenant = false,
}: {
  /** The chip when they cannot be taken on: "Cannot be assigned" for a manager. */
  refusedLabel?: string;
  canOnboard: boolean;
  exists: boolean;
  message: string;
  name: string;
  phone: string;
  /** The person holds the Verified tenant badge: the green badge after the name (user, 2026-11-29). */
  verifiedTenant?: boolean;
}) {
  const { colors, fonts, isDark } = useTheme();
  const tone = !canOnboard
    ? { Art: AbsentArt, chip: refusedLabel, ChipIcon: CircleX, edge: "#F5B5B8", fill: colors.dangerSoft, ink: colors.danger }
    : exists
      ? { Art: ActiveTenancyArt, chip: "Khatiyan account", ChipIcon: CircleCheck, edge: "#A7E3C6", fill: colors.jadeSoft, ink: colors.jade }
      : {
          Art: CreateTenancyArt,
          chip: "No active account",
          ChipIcon: UserRoundX,
          edge: "#D9C8FA",
          fill: isDark ? "#21183A" : "#F6F1FF",
          ink: "#6D3FD6",
        };

  return (
    <View
      style={{
        backgroundColor: tone.fill,
        borderColor: tone.edge,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.sm,
        padding: spacing.md,
      }}
    >
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <View style={{ alignItems: "center", backgroundColor: colors.surface, borderRadius: 999, height: 52, justifyContent: "center", width: 52 }}>
          <tone.Art size={40} />
        </View>
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          {/* The green badge after the name (user, 2026-11-29). */}
          <View style={{ alignItems: "center", flexDirection: "row", gap: 4, minWidth: 0 }}>
            <FitText numberOfLines={1} style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.display, fontSize: 17 }}>
              {name}
            </FitText>
            {verifiedTenant ? (
              <BadgeCheck accessibilityLabel="Verified tenant" color="#FFFFFF" fill="#4ADE80" size={20} strokeWidth={2.2} />
            ) : null}
          </View>
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            <Phone color={colors.muted} size={12} strokeWidth={2.2} />
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{phone}</Text>
          </View>
          <View style={{ alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.surface, borderColor: tone.edge, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 4, marginTop: 2, paddingHorizontal: spacing.sm, paddingVertical: 2 }}>
            <tone.ChipIcon color={tone.ink} size={12} strokeWidth={2.5} />
            <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 11 }}>{tone.chip}</Text>
          </View>
        </View>
      </View>
      {message ? (
        <>
          <View style={{ backgroundColor: tone.edge, height: 1 }} />
          <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 18 }}>{message}</Text>
        </>
      ) : null}
    </View>
  );
}
