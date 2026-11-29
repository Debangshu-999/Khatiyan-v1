import { useState } from "react";
import { EmptyNudges } from "@/components/empty-art";
import { GhostText } from "@/components/skeletons/boundary";
import { ListLoading } from "@/components/ring-spinner";
import { FloatingAction, FloatingActions } from "@/features/chat/floating-actions";
import { Text, View } from "react-native";
import { BellRing } from "lucide-react-native";

import { LoadFailed, loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { NudgeSheet } from "@/features/nudge/nudge-sheet";
import { useAppSelector } from "@/store/hooks";
import { NUDGE_REFETCH_OPTIONS, useListSentNudgesQuery, type Nudge } from "@/store/services/nudge-api";
import { useListMyPropertiesQuery, type OwnerProperty } from "@/store/services/property-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { useGuardedRouter } from "@/navigation/use-guarded-router";



/**
 * The nudges management sent for the active property.
 *
 * <p>One list, no tabs. Sending starts from a Nudge button, which opens
 * {@link NudgeSheet}: the tenants, then the message for the one picked.
 *
 * <p>Embedded, this is the Nudges section of the Chats tab, and that screen owns
 * the floating button and the sheet, because a button inside its scroll content
 * would scroll away. Standing alone, the button sits under the header.
 */
export default function OwnerNudgesScreen({ embedded = false }: { embedded?: boolean }) {
  const { colors, type } = useTheme();
  const router = useGuardedRouter();

  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const propertiesQuery = useListMyPropertiesQuery();
  const selectedProperty = resolveSelectedProperty(propertiesQuery.data ?? [], selectedPropertyId);

  const [sheetOpen, setSheetOpen] = useState(false);

  const sentQuery = useListSentNudgesQuery(selectedProperty?.id ?? "", {
    ...NUDGE_REFETCH_OPTIONS,
    skip: !selectedProperty,
  });
  const sent = sentQuery.data ?? [];

  const content = (
    <>
      {!selectedProperty && !propertiesQuery.isFetching ? (
        <EmptyState
          description="Nudges are scoped to the active owner property."
          icon={BellRing}
          title="No property selected"
        />
      ) : null}

      {selectedProperty ? (
        // No count heading. The list is the whole section, and a "0 nudges"
        // band above an empty state said the same thing twice.
        sentQuery.isFetching && sent.length === 0 ? (
          <ListLoading />
        ) : sent.length === 0 ? (
          // Held in the middle of the space under the pills, like the other
          // sections of the Chats tab. Needs the scroll content to grow.
          <View style={{ flex: 1, justifyContent: "center" }}>
            <EmptyState
              description="Nudges you and your managers send appear here for seven days. Send one with the Nudge button."
              artworkNode={<EmptyNudges size={120} />}
              title="Nothing sent"
            />
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            {sent.map((nudge) => (
              <SentNudgeCard key={nudge.id} nudge={nudge} />
            ))}
            <Text style={[type.caption, { color: colors.kicker, textAlign: "center" }]}>
              Showing the last 7 days.
            </Text>
          </View>
        )
      ) : null}
    </>
  );

  const loadFailed = loadFailure(propertiesQuery, sentQuery);
  if (loadFailed) {
    return embedded
      ? <LoadFailed error={loadFailed.error} onReload={loadFailed.reload} />
      : <LoadFailedScreen failure={loadFailed} />;
  }

  if (embedded) return content;

  return (
    <View style={{ flex: 1 }}>
    <ScreenScrollView contentContainerStyle={{ flexGrow: 1 }} safeAreaEdges={["top", "bottom"]}>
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
      {/* The black Nudge pill it had on the Chats tab, pinned bottom right (user, 2026-11-21). */}
      {selectedProperty ? (
        <FloatingActions aboveTabBar={false}>
          <FloatingAction accessibilityLabel="Nudge a tenant" icon={BellRing} label="Nudge" onPress={() => setSheetOpen(true)} />
        </FloatingActions>
      ) : null}
      {sheetOpen && selectedProperty ? (
        <NudgeSheet onClose={() => setSheetOpen(false)} propertyId={selectedProperty.id} />
      ) : null}
    </View>
  );
}

function SentNudgeCard({ nudge }: { nudge: Nudge }) {
  const { colors, type } = useTheme();

  return (
    <Card>
      <View style={{ gap: spacing.xs }}>
        {/* Ghost text, so the loading cards are bars like the chat list's (user, 2026-11-21). */}
        <GhostText ghostWidth="42%" style={[type.eyebrow, { color: colors.kicker }]}>
          To {nudge.recipientName ?? "tenant"}
          {nudge.roomNumber ? ` · Room ${nudge.roomNumber}` : ""}
        </GhostText>
        <GhostText ghostWidth="86%" style={[type.quote, { color: colors.ink }]}>
          {nudge.message}
        </GhostText>
        {/* Who and when share the footer row, pushed to opposite edges — the
            two facts you scan a sent list for, and neither belongs buried in
            the eyebrow with the addressee. */}
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" }}>
          <GhostText ghostWidth="40%" numberOfLines={1} style={[type.caption, { color: colors.kicker, flex: 1 }]}>
            {nudge.sentByViewer ? "Sent by you" : `Sent by ${nudge.senderName ?? "a manager"}`}
          </GhostText>
          <GhostText ghostWidth={70} style={[type.caption, { color: colors.kicker }]}>
            {formatWhen(nudge.sentAt)}
          </GhostText>
        </View>
      </View>
    </Card>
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

function resolveSelectedProperty(properties: OwnerProperty[], selectedPropertyId: string | null) {
  return selectedPropertyId
    ? properties.find((property) => property.id === selectedPropertyId) ?? null
    : properties.length === 1
      ? properties[0]
      : null;
}
