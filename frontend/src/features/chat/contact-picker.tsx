import { ChatAvatar } from "@/features/chat/chat-avatar";
import { useMemo } from "react";
import { Text, View } from "react-native";

import { LoadFailedCard, loadFailure } from "@/components/load-failed";
import { AnimatedPressable } from "@/components/animated-pressable";
import { SheetShell } from "@/components/sheet-shell";
import { SkeletonCard } from "@/components/skeleton";
import { initialsOf } from "@/features/chat/chat-time";
import {
  CHAT_LIVE_OPTIONS,
  useListChatContactsQuery,
  type ChatContact,
} from "@/store/services/chat-api";
import { PersonArt, TeamArt } from "@/features/account/settings-art";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

const ROLE_LABEL: Record<ChatContact["role"], string> = {
  MANAGER: "Managers",
  OWNER: "Owner",
  TENANT: "Tenants",
};

/**
 * Who you can start a one-to-one with.
 *
 * <p>Only ever opens a personal conversation. The team thread with a tenant is
 * reached from their row in the Tenants list, which is why picking a tenant here
 * is unambiguous — it means "message them privately", not "answer them at the
 * desk".
 *
 * <p>A person already spoken to still carries their existing thread, so tapping
 * them opens it rather than making a second one — but nothing SAYS so on the
 * row. A thread that exists with nothing in it is invisible in the list, and a
 * badge claiming otherwise was the two views disagreeing about the same person.
 */
export function ContactPicker({
  onClose,
  onPick,
  propertyId,
  roles,
  // No title over the list (user, 2026-11-14), as on the property sheet.
  title = "",
}: {
  onClose: () => void;
  onPick: (contact: ChatContact) => void;
  propertyId: string;
  /**
   * Which kinds of person this picker is for.
   *
   * <p>The Tenants section offers tenants only, because a manager picked there
   * would open a private one-to-one that then appears in a different section
   * from the one it was started in.
   */
  roles: ChatContact["role"][];
  title?: string;
}) {
  const { colors, fonts, type } = useTheme();
  const contactsQuery = useListChatContactsQuery(propertyId, {
    ...CHAT_LIVE_OPTIONS,
    skip: !propertyId,
  });

  const grouped = useMemo(() => {
    const contacts = contactsQuery.data ?? [];
    const order: ChatContact["role"][] = ["OWNER", "MANAGER", "TENANT"];
    return order
      .filter((role) => roles.includes(role))
      .map((role) => ({ people: contacts.filter((contact) => contact.role === role), role }))
      .filter((group) => group.people.length > 0);
  }, [contactsQuery.data, roles]);

  const loadFailed = loadFailure(contactsQuery);
  if (loadFailed) {
    return (
      <SheetShell onClose={onClose} title={title}>
        <LoadFailedCard error={loadFailed.error} onReload={loadFailed.reload} />
      </SheetShell>
    );
  }

  return (
    // A fixed 60 percent, the list scrolling inside (user, 2026-11-28: 70 was too tall).
    // No cross (user, 2026-11-29): swipe down or back closes it.
    <SheetShell closeHidden size="sixty" dismissOnDrag onClose={onClose} title={title}>
      {contactsQuery.isLoading ? <SkeletonCard /> : null}

      {!contactsQuery.isLoading && grouped.length === 0 ? (
        <Text style={[type.modalDescription, { color: colors.muted, paddingVertical: spacing.md }]}>
          There is nobody here to start a conversation with yet.
        </Text>
      ) : null}

      {grouped.map((group) => (
        // Each group a card of its own, its title inside with a line under it
        // (user, 2026-11-29).
        <View
          key={group.role}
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
          {/* The group's colour drawing before its title (user, 2026-11-29). */}
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm + 2 }}>
            {group.role === "MANAGER" ? <TeamArt size={24} /> : <PersonArt size={24} />}
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>
              {ROLE_LABEL[group.role]}
            </Text>
          </View>
          <View style={{ backgroundColor: colors.border, height: 1, marginHorizontal: -spacing.md, marginBottom: spacing.xs }} />
          {group.people.map((contact) => (
            <AnimatedPressable
              accessibilityRole="button"
              key={contact.userId}
              onPress={() => onPick(contact)}
              style={{
                // No box and no lines, the face further left (user, 2026-11-14).
                alignItems: "center",
                borderRadius: 12,
                flexDirection: "row",
                gap: spacing.sm,
                paddingLeft: spacing.xs,
                paddingRight: spacing.sm,
                paddingVertical: spacing.sm,
              }}
            >
              {/* Their profile photo, initials when they have none (user, 2026-11-29). */}
              <ChatAvatar name={contact.name} photoUrl={contact.photoUrl ?? null} size={34} />
              <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontWeight: "600" }}>
                {cardName(contact.name)}
              </FitText>
            </AnimatedPressable>
          ))}
        </View>
      ))}
    </SheetShell>
  );
}
