import { Text, View } from "react-native";


import { EmptyNudges } from "@/components/empty-art";
import { GhostText } from "@/components/skeletons/boundary";
import { ListLoading } from "@/components/ring-spinner";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { LoadFailed } from "@/components/load-failed";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { NUDGE_REFETCH_OPTIONS, useListReceivedNudgesQuery, type Nudge } from "@/store/services/nudge-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";



/**
 * The tenant's nudges.
 *
 * <p>No tabs and no actions: a nudge cannot be replied to, cleared or archived,
 * so the whole screen is a list. Fetching it is what marks them read — the
 * response still carries the state from before this visit, so the ones that were
 * new are marked as new on the visit that clears them.
 */
export default function NudgesScreen({ embedded = false }: { embedded?: boolean }) {
  const { colors, type } = useTheme();
  const router = useGuardedRouter();
  const nudgesQuery = useListReceivedNudgesQuery(undefined, NUDGE_REFETCH_OPTIONS);

  const nudges = nudgesQuery.data ?? [];

  const content = (
    <>
      {nudgesQuery.isLoading ? (
        <ListLoading />
      ) : null}

      {nudgesQuery.isError ? (
        <LoadFailed error={nudgesQuery.error} onReload={() => void nudgesQuery.refetch()} />
      ) : null}

      {!nudgesQuery.isLoading && !nudgesQuery.isError && nudges.length === 0 ? (
        <EmptyState
          description="When your owner or manager sends you one, it shows up here."
          artworkNode={<EmptyNudges size={120} />}
          title="No nudges"
        />
      ) : null}

      {nudges.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          {nudges.map((nudge) => (
            <NudgeRow key={nudge.id} nudge={nudge} />
          ))}
          <Text style={[type.caption, { color: colors.kicker, textAlign: "center" }]}>
            Showing the last 7 days.
          </Text>
        </View>
      ) : null}
    </>
  );

  if (embedded) return content;

  return (
    <ScreenScrollView safeAreaEdges={["top", "bottom"]}>
      {/* Opened from "Chats | Nudges" on the Chats tab, and named the same way (user, 2026-11-21). */}
      <ScreenHeader
        alignLeft
        hideBack
        title="Nudges"
        titleSwitch={[
          { label: "Chats", onPress: () => (router.canGoBack() ? router.back() : router.replace("/chat")), selected: false },
          { label: "Nudges", selected: true },
        ]}
      />
      {content}
    </ScreenScrollView>
  );
}

/**
 * A coloured left rule rather than a card: a nudge is a message to read, not a
 * record to act on, and the deposit-movement rule is the treatment this app
 * already uses for that. Unread ones carry the accent; read ones a hairline.
 */
function NudgeRow({ nudge }: { nudge: Nudge }) {
  const { colors, type } = useTheme();
  const unread = nudge.readAt === null;

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderLeftColor: unread ? colors.primary : colors.borderStrong,
        borderLeftWidth: 5,
        borderWidth: 1,
        gap: spacing.xs,
        padding: spacing.md,
      }}
    >
      {/* Ghost text, so the loading rows are bars like the chat list's (user, 2026-11-21). */}
      <GhostText ghostWidth="48%" style={[type.eyebrow, { color: colors.kicker }]}>
        {nudge.senderName ?? "Your property"} · {formatWhen(nudge.sentAt)}
      </GhostText>
      <GhostText ghostWidth="86%" style={[type.quote, { color: colors.ink }]}>
        {nudge.message}
      </GhostText>
    </View>
  );
}

function formatWhen(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}
