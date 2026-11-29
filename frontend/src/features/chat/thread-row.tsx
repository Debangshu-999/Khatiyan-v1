import { View } from "react-native";
import { AlertTriangle, Ban, FileText, Image as ImageIcon } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { DeleteIcon } from "@/components/delete-icon";
import { GhostText } from "@/components/skeletons/boundary";
import { selectHaptic } from "@/lib/haptics";
import { LinearGradient } from "expo-linear-gradient";
import { ChatAvatar } from "@/features/chat/chat-avatar";
import { threadStamp } from "@/features/chat/chat-time";
import type { ChatThread } from "@/store/services/chat-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Big enough to be a face rather than a marker.
 *
 * <p>At 40 the photo was a decoration beside the name; at 52 it is the thing
 * you actually scan the list by, which is how anyone finds a conversation they
 * have not named to themselves.
 */
const AVATAR_SIZE = 52;

/**
 * A bar width that follows the text it stands for, so a loading list of sample
 * rows does not look ruled. Only read inside a SkeletonBoundary.
 */
function ghostWidthFor(text: string | null | undefined, min: number, max: number): `${number}%` {
  return `${Math.min(max, min + (text?.length ?? 0) * 2)}%`;
}

/**
 * One conversation in a list.
 *
 * <p>Handles the row that has no conversation behind it yet: the tenant's
 * pinned Property Management Team row exists because their stay does, so it
 * arrives with a null id and no last message. It invites rather than reports,
 * and tapping it is what creates the thread.
 */
export function ThreadRow({
  featured,
  onDelete,
  onLongPress,
  onPress,
  selected,
  subtitle,
  thread,
}: {
  /**
   * The tenant's property team chat (user, 2026-11-15): a soft gradient behind
   * it, the tenant status bar's colours, so the one official line stands out.
   */
  featured?: boolean;
  /**
   * Picks the row out for deletion.
   *
   * <p>Absent on a roster row that has no conversation behind it yet — there is
   * nothing to delete, and offering it would suggest the person could be
   * removed rather than the chat.
   */
  onLongPress?: () => void;
  /**
   * Deletes the held row. Its bin replaces the time and unread dot at the
   * row's right end while the row is selected (user, 2026-10-02); it used to
   * sit beside the screen title.
   */
  onDelete?: () => void;
  onPress: () => void;
  selected?: boolean;
  /** Room number, role, whatever places this person. Optional. */
  subtitle?: string | null;
  thread: ChatThread;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  const started = Boolean(thread.lastMessageAt);
  // Not "is this a team thread" — "is the other side of it a PLACE?". Both
  // parties look at the same team thread and see different things: the tenant
  // is writing to the property, while management is reading a person. The
  // server already says which, by leaving counterpartUserId null exactly when
  // the other side is the management role rather than somebody.
  const facingTheProperty = thread.kind === "TEAM" && thread.counterpartUserId === null;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`Open conversation with ${thread.title}`}
      onLongPress={
        onLongPress
          ? () => {
              selectHaptic();
              onLongPress();
            }
          : undefined
      }
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: selected ? colors.surfaceSunken : "transparent",
        flexDirection: "row",
        gap: spacing.sm + 2,
        // Left only. The rule below belongs to the text block, not to the row,
        // so it has to start after the avatar — see the wrapper beneath.
        overflow: featured ? "hidden" : undefined,
        paddingLeft: spacing.lg,
      }}
    >
      {featured ? (
        <LinearGradient
          colors={isDark
            ? ["rgba(91, 124, 250, 0.26)", "rgba(180, 108, 240, 0.22)", "rgba(255, 154, 118, 0.18)"]
            : ["rgba(91, 124, 250, 0.14)", "rgba(180, 108, 240, 0.11)", "rgba(255, 154, 118, 0.13)"]}
          end={{ x: 1, y: 0.5 }}
          pointerEvents="none"
          start={{ x: 0, y: 0.5 }}
          style={{ bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }}
        />
      ) : null}
      <ChatAvatar
        name={thread.title}
        photoUrl={thread.counterpartPhotoUrl}
        size={AVATAR_SIZE}
        team={facingTheProperty}
      />

      {/* No rule. Ruling every row turned a list of people into a table, and
          on white the lines were the loudest thing on the screen. Space does
          the separating instead — enough of it that two rows never read as one
          block, which is the only job the line was doing. */}
      <View
        style={{
          alignItems: "center",
          alignSelf: "stretch",
          flex: 1,
          flexDirection: "row",
          gap: spacing.sm,
          paddingRight: spacing.lg,
          paddingVertical: spacing.md,
        }}
      >
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: 6, minWidth: 0 }}>
        <GhostText
          ghostWidth={ghostWidthFor(thread.title, 32, 62)}
          numberOfLines={1}
          // The family is the weight. Left to `fontWeight` alone the name
          // fell back to the platform face and Android bolded it a second
          // time, which is why unread rows looked heavier on device than in
          // the browser.
          style={{
            color: started ? colors.ink : colors.inkSoft,
            fontFamily: thread.unread ? fonts.sansBold : fonts.sansSemiBold,
            flexShrink: 1,
            fontSize: 15,
          }}
        >
          {thread.title}
        </GhostText>
        {/* The tenant has not signed yet: worth knowing before replying. */}
        {thread.pendingAgreement ? (
          <AlertTriangle
            accessibilityLabel="Agreement not signed yet"
            color="#FFFFFF"
            fill={colors.warning}
            size={17}
            strokeWidth={2.2}
          />
        ) : null}
        </View>

        <Preview thread={thread} />

        {subtitle ? (
          <GhostText style={[type.caption, { color: colors.kicker, fontSize: 11 }]} numberOfLines={1}>
            {subtitle}
          </GhostText>
        ) : null}
      </View>

      {/* Time above, mark below, both hard right. The mark used to be a
          sibling of the whole text block and so sat centred against three
          lines of it, landing beside the preview instead of under the date it
          belongs to. */}
      {selected && onDelete ? (
        <AnimatedPressable
          accessibilityLabel="Delete conversation"
          accessibilityRole="button"
          // Smaller mark (user, 2026-11-15); the wider touch area keeps it easy to hit.
          hitSlop={14}
          onPress={onDelete}
          style={{ padding: 2 }}
        >
          <DeleteIcon color={colors.danger} size={19} strokeWidth={2.2} />
        </AnimatedPressable>
      ) : (
      // Never squeezed by a long preview: on a phone it gave way and "9 Nov" lost its
      // month to a second line (user, 2026-11-21). One line, its own width.
      <View style={{ alignItems: "flex-end", flexShrink: 0, gap: 6 }}>
        {started ? (
          <GhostText fit={false} ghostWidth={34} numberOfLines={1} style={[type.caption, { color: colors.muted, fontSize: 11 }]}>
            {threadStamp(thread.lastMessageAt)}
          </GhostText>
        ) : null}

        {/* A dot, not a count. A thread either wants attention or it does not,
            and the number of messages inside it does not change the answer. */}
        {thread.unread ? (
          <View
            style={{
              backgroundColor: colors.primary,
              borderRadius: 999,
              height: 9,
              width: 9,
            }}
          />
        ) : null}
      </View>
      )}
      </View>
    </AnimatedPressable>
  );
}

function Preview({ thread }: { thread: ChatThread }) {
  const { colors, type } = useTheme();

  if (!thread.lastMessageAt) {
    return (
      <GhostText style={[type.caption, { color: colors.muted }]}>
        Tap to start a conversation
      </GhostText>
    );
  }

  const deleted = thread.lastMessageKind === "DELETED";
  const attachment = thread.lastMessageKind === "IMAGE" || thread.lastMessageKind === "FILE";
  const Icon = deleted ? Ban : thread.lastMessageKind === "IMAGE" ? ImageIcon : FileText;

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
      {deleted || attachment ? <Icon color={colors.muted} size={13} strokeWidth={2.2} /> : null}
      {/* A preview is cut, never shrunk: the message runs on by nature (user, 2026-10-28). */}
      <GhostText
        fit={false}
        ghostWidth={ghostWidthFor(thread.lastMessagePreview, 50, 88)}
        numberOfLines={1}
        style={{
          // Withdrawn text stays muted even in an unread row. Bolding it would
          // be drawing attention to the one thing there is nothing to read.
          color: deleted || !thread.unread ? colors.muted : colors.ink,
          flex: 1,
          fontSize: 13.5,
          fontStyle: deleted ? "italic" : "normal",
        }}
      >
        {thread.lastMessagePreview ?? ""}
      </GhostText>
    </View>
  );
}
