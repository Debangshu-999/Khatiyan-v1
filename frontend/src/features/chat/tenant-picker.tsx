import { Text, View } from "react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { SheetShell } from "@/components/sheet-shell";
import { ChatAvatar } from "@/features/chat/chat-avatar";
import type { ChatThread } from "@/store/services/chat-api";
import { PersonArt } from "@/features/account/settings-art";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

/**
 * Which tenant to write to, at the property desk.
 *
 * <p>Separate from {@link ContactPicker} because it opens a different KIND of
 * conversation. The Tenants section is the shared team desk, so picking somebody
 * here opens the thread the whole management side can answer — not a private
 * one-to-one, which would then appear under My chats rather than where it was
 * started.
 *
 * <p>Built from the roster the section already loaded, so it needs no lookup of
 * its own and cannot disagree with the list behind it.
 */
export function TenantPicker({
  onClose,
  onPick,
  tenants: allTenants,
}: {
  onClose: () => void;
  onPick: (tenant: ChatThread) => void;
  /** Every current tenant, conversation or not. */
  tenants: ChatThread[];
}) {
  const { colors, fonts, type } = useTheme();
  // Not anyone whose agreement is unsigned: they are not a tenant until they accept it (user, 2026-11-21).
  const tenants = allTenants.filter((tenant) => !tenant.pendingAgreement);

  return (
    // Drawn as the My chats picker is (user, 2026-11-21): no title, a bold heading,
    // rows with no box and no lines, the face further left.
    // No cross (user, 2026-11-29): swipe down or back closes it.
    <SheetShell closeHidden size="tall" dismissOnDrag onClose={onClose} title="">
      {tenants.length === 0 ? (
        <Text style={[type.modalDescription, { color: colors.muted, paddingVertical: spacing.md }]}>
          There are no active tenants on this property yet.
        </Text>
      ) : null}

      {tenants.length > 0 ? (
        // A card like the My chats picker's groups (user, 2026-11-29): the
        // drawing and title inside, a line under them, then the tenants.
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderCurve: "continuous",
            borderRadius: radii.card,
            borderWidth: 1,
            marginBottom: spacing.md,
            paddingHorizontal: spacing.md,
            ...cardShadow(colors.shadow),
          }}
        >
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm + 2 }}>
            <PersonArt size={24} />
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>Tenants</Text>
          </View>
          <View style={{ backgroundColor: colors.border, height: 1, marginBottom: spacing.xs, marginHorizontal: -spacing.md }} />
      {tenants.map((tenant) => (
        <AnimatedPressable
          accessibilityRole="button"
          key={tenant.originId ?? tenant.title}
          onPress={() => onPick(tenant)}
          style={{
            alignItems: "center",
            borderRadius: 12,
            flexDirection: "row",
            gap: spacing.sm,
            paddingLeft: spacing.xs,
            paddingRight: spacing.sm,
            paddingVertical: spacing.sm,
          }}
        >
          <ChatAvatar name={tenant.title} photoUrl={tenant.counterpartPhotoUrl} size={34} />
          <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontWeight: "600" }}>
            {tenant.title}
          </FitText>
        </AnimatedPressable>
      ))}
        </View>
      ) : null}
    </SheetShell>
  );
}
