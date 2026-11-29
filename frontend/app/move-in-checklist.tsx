import { useState } from "react";
import { DisputedItemsSection, DisputeSheet, DottedRule, ItemMark, ItemPhotoStrip } from "@/features/tenancy/move-in-dispute";
import { KeysArt, RoomItemsArt, WashroomArt } from "@/components/control-art";
import { ItemConditionChip } from "@/features/tenancy/item-condition";
import { Image, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ClipboardList } from "lucide-react-native";
import { ChecklistStateCard, formatChecklistDate } from "@/features/tenancy/checklist-state-card";
import { LinearGradient } from "expo-linear-gradient";

import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Lightbox } from "@/components/image-carousel";
import { PinnedFooter, PINNED_FOOTER_CLEARANCE } from "@/components/pinned-footer";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SkeletonCard } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import { AlertModal } from "@/components/alert-modal";
import { errorMessage } from "@/features/forms/server-error";
import { ActionButton, NoticeBar } from "@/features/owner/owner-ui";
import { useGetMoveInChecklistQuery, useGetMyActiveTenancyQuery, useListMyRoomItemsQuery, useRespondMoveInChecklistMutation, type MoveInChecklist, type MyRoomItem } from "@/store/services/tenancy-api";
import { DamageLevelPill } from "@/features/tenancy/damage-level";
import { radii, spacing } from "@/theme/spacing";
import { cardShadow, softShadow } from "@/theme/shadows";
import { FactColumn } from "@/features/tenancy/request-form-cards";
import { useTheme } from "@/theme/use-theme";

/**
 * A stay's move-in checklist (user, 2026-10-29): the room's condition when the
 * tenant moved in. The tenant reads it and answers within 48 hours, "Looks
 * right" or a note of what is different. Management reads it, and it is the
 * record the room is compared against at move-out.
 */
export default function MoveInChecklistScreen() {
  const { colors, fonts, isDark, type } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ tenancyId?: string; role?: string }>();
  const tenancyId = typeof params.tenancyId === "string" ? params.tenancyId : "";
  const asTenant = params.role === "tenant";
  const query = useGetMoveInChecklistQuery(tenancyId, { skip: !tenancyId });
  const [respond, respondState] = useRespondMoveInChecklistMutation();
  const [disputing, setDisputing] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const checklist = query.data ?? null;
  // Nothing on record: the tenant still sees their room's items (user, 2026-11-11).
  const activeTenancyQuery = useGetMyActiveTenancyQuery(undefined, { skip: !asTenant });
  const roomItemsQuery = useListMyRoomItemsQuery(undefined, { skip: !asTenant || query.isLoading || Boolean(checklist) });

  async function accept() {
    try {
      await respond({ looksRight: true, note: null, tenancyId }).unwrap();
      toast.success("Checklist accepted.");
    } catch (caught) {
      setRefusal(errorMessage(caught));
    }
  }

  // The footer: the tenant's answer, or management's Resolve while a dispute waits (2026-11-21).
  const tenantFooter = Boolean(checklist?.canRespond);
  const ownerFooter = !asTenant && Boolean(checklist?.canResolve);
  const hasFooter = tenantFooter || ownerFooter;

  const loadFailed = loadFailure(query);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView
        bottomPaddingCovered={hasFooter}
        // A little room under the last item, above the footer (user, 2026-11-21).
        contentContainerStyle={{ paddingBottom: (hasFooter ? PINNED_FOOTER_CLEARANCE : 0) + spacing.xl }}
        safeAreaEdges={["top", "bottom"]}
      >
        <ScreenHeader
          italicTail="checklist."
          subtitle={checklist ? `The room's condition when ${asTenant ? "you" : "the tenant"} moved in, recorded on ${formatChecklistDate(new Date(checklist.recordedAt))}.` : "The room's condition at move-in."}
          title="Move-in"
        />

        {query.isLoading ? (
          <SkeletonCard />
        ) : !checklist && asTenant ? (
          <RoomItemsAccepted acceptedOn={activeTenancyQuery.data?.tenancy.startDate ?? null} items={roomItemsQuery.data ?? []} loading={roomItemsQuery.isLoading} />
        ) : !checklist ? (
          <EmptyState description="No checklist was recorded when this stay began." icon={ClipboardList} title="No move-in checklist" />
        ) : (
          <>
            <StatusNotice asTenant={asTenant} checklist={checklist} />

            {/* Keys first, then the items by section, as they were recorded (user, 2026-10-29). */}
            {/* One compact line on a warm key-gold card (user, 2026-11-21). */}
            <View
              style={{
                alignItems: "center",
                backgroundColor: isDark ? "#2A2210" : "#FFF8E6",
                borderColor: isDark ? "#5C4715" : "#F3D58A",
                borderCurve: "continuous",
                borderRadius: radii.card,
                borderWidth: 1,
                flexDirection: "row",
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
              }}
            >
              <KeysArt size={28} />
              <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 19 }}>
                {checklist.keysHandedOver == null ? (
                  "No keys recorded"
                ) : (
                  <>
                    <Text style={{ fontFamily: fonts.sansBold }}>
                      {`${checklist.keysHandedOver} ${checklist.keysHandedOver === 1 ? "key" : "keys"}`}
                    </Text>
                    {`${checklist.keysHandedOver === 1 ? " has" : " have"} been handed over to ${asTenant ? "you" : "the tenant"}`}
                  </>
                )}
              </Text>
            </View>

            {/* Each item's condition, note and photos, no damage levels (user, 2026-11-07). */}
            {/* The disputed items first, on their own (user, 2026-11-21). */}
            <DisputedItemsSection asTenant={asTenant} items={checklist.items} onOpenPhoto={(images, at) => setLightbox({ images, index: at })} />

            {SECTIONS.map(({ section, tail, title }) => {
              const items = checklist.items.filter((item) => (item.section ?? "ROOM") === section && !item.disputeReason);
              if (items.length === 0) return null;
              return (
                <View key={section} style={{ gap: spacing.sm }}>
                  <SectionHeading section={section} tail={tail} title={title} />
                  <Card>
                    <View style={{ gap: spacing.sm }}>
                      {items.map((item, index) => (
                        <View
                          key={`${item.name}-${index}`}
                          style={{
                            gap: 4,
                            paddingBottom: index === items.length - 1 ? 0 : spacing.md,
                          }}
                        >
                          {/* A dotted rule between items (user, 2026-11-21). */}
                          {index < items.length - 1 ? <DottedRule /> : null}
                          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                            <ItemMark name={item.name} />
                            <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>{item.name}</Text>
                            {/* Its condition at this move-in (user, 2026-11-07). */}
                            <ItemConditionChip condition={item.condition} />
                          </View>
                          {item.note ? <Text style={[type.description, { color: colors.muted }]}>{item.note}</Text> : null}
                          {/* The photos in their tray, a little below the name, every item alike (user, 2026-11-21). */}
                          <View style={{ height: spacing.xs }} />
                          <ItemPhotoStrip onOpenPhoto={(images, at) => setLightbox({ images, index: at })} urls={item.photoUrls} />
                        </View>
                      ))}
                    </View>
                  </Card>
                </View>
              );
            })}
          </>
        )}
      </ScreenScrollView>

      {tenantFooter && checklist ? (
        <PinnedFooter>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {/* Disagree only before any answer: one round (user, 2026-11-21). */}
            {checklist.canDispute ? (
              <ActionButton disabled={respondState.isLoading} label="Disagree" onPress={() => setDisputing(true)} variant="secondary" />
            ) : null}
            <ActionButton disabled={respondState.isLoading} label={respondState.isLoading ? "Accepting…" : "Accept"} onPress={() => void accept()} />
          </View>
          {checklist.status === "RESOLVED" ? (
            <Text style={[type.caption, { color: colors.muted, marginTop: spacing.xs, textAlign: "center" }]}>
              Still disagree? Raise a concern from Tenancy tools.
            </Text>
          ) : null}
        </PinnedFooter>
      ) : null}

      {ownerFooter ? (
        <PinnedFooter>
          <ActionButton label="Resolve dispute" onPress={() => router.push({ pathname: "/owner-resolve-dispute", params: { tenancyId } })} variant="gradient" />
        </PinnedFooter>
      ) : null}

      {disputing && checklist ? (
        <DisputeSheet
          checklist={checklist}
          onClose={() => setDisputing(false)}
          onOpenPhoto={(images, at) => setLightbox({ images, index: at })}
          tenancyId={tenancyId}
        />
      ) : null}

      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
      {lightbox ? <Lightbox images={lightbox.images} initialIndex={lightbox.index} onClose={() => setLightbox(null)} /> : null}
    </View>
  );
}

/** A section's heading with the owner's section art beside it (user, 2026-11-22). */
function SectionHeading({ section, tail, title }: { section: "AMENITY" | "BATHROOM" | "ROOM"; tail: string; title: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
      {section === "BATHROOM" ? <WashroomArt size={30} /> : <RoomItemsArt size={30} />}
      <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
        {title}<Text style={{ color: colors.accent }}> {tail}</Text>
      </Text>
    </View>
  );
}

const SECTIONS: { section: "AMENITY" | "BATHROOM" | "ROOM"; title: string; tail: string }[] = [
  { section: "AMENITY", tail: "amenities", title: "Room" },
  { section: "BATHROOM", tail: "bathroom", title: "Attached" },
  { section: "ROOM", tail: "items", title: "Room" },
];

/**
 * A current tenant with no checklist on record (user, 2026-11-11): it counts as
 * accepted, and the room's items show at the level each is at now.
 */
function RoomItemsAccepted({ acceptedOn, items, loading }: { acceptedOn: string | null; items: MyRoomItem[]; loading: boolean }) {
  const { colors, fonts, type } = useTheme();
  if (loading) return <SkeletonCard />;
  return (
    <>
      <AcceptedSummaryCard acceptedOn={acceptedOn} items={items} />
      {items.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No items recorded for this room" />
      ) : SECTIONS.map(({ section, tail, title }) => {
        const inSection = items.filter((item) => (item.section ?? "ROOM") === section);
        if (inSection.length === 0) return null;
        return (
          <View key={section} style={{ gap: spacing.sm }}>
            <SectionHeading section={section} tail={tail} title={title} />
            <Card>
              <View style={{ gap: spacing.sm }}>
                {inSection.map((item, index) => (
                  <View
                    key={`${item.itemName}-${index}`}
                    style={{ alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: index === inSection.length - 1 ? 0 : 1, flexDirection: "row", gap: spacing.sm, paddingBottom: spacing.sm }}
                  >
                    <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>{item.itemName}</Text>
                    {item.level ? <DamageLevelPill level={item.level} /> : <Text style={[type.caption, { color: colors.muted }]}>Not graded</Text>}
                  </View>
                ))}
              </View>
            </Card>
          </View>
        );
      })}
    </>
  );
}

/** A current tenant with no checklist on record: accepted. */
function AcceptedSummaryCard({ acceptedOn, items }: { acceptedOn: string | null; items: MyRoomItem[] }) {
  const { colors } = useTheme();
  const worn = items.filter((item) => item.level === "D2" || item.level === "D3").length;
  return (
    <ChecklistStateCard
      facts={[
        { label: "Items", value: String(items.length) },
        { label: "Worn or damaged", tone: worn > 0 ? colors.warningText : colors.jade, value: String(worn) },
        // Accepted the day they moved in (user, 2026-11-11).
        { label: "Accepted on", value: acceptedOn ? formatChecklistDate(new Date(`${acceptedOn}T12:00:00+05:30`)) : "-" },
      ]}
      message="You moved in before move-in checklists began, so your room is accepted as it is."
      title="Room items accepted"
      tone="accepted"
    />
  );
}

/** A recorded checklist still waiting on the tenant: review it. */
function PendingReviewCard({ checklist }: { checklist: MoveInChecklist }) {
  const { colors } = useTheme();
  // Recorded Damaged or Broken counts (user, 2026-11-22): checklists record a condition, not a level.
  const worn = checklist.items.filter((item) => item.condition === "DAMAGED" || item.condition === "BROKEN" || item.damageLevel === "D2" || item.damageLevel === "D3").length;
  const deadline = formatChecklistDate(new Date(checklist.respondBy));
  return (
    <ChecklistStateCard
      facts={[
        { label: "Items", value: String(checklist.items.length) },
        { label: "Worn or damaged", tone: worn > 0 ? colors.warningText : colors.jade, value: String(worn) },
        { label: "Answer by", tone: colors.warningText, value: deadline },
      ]}
      message="Check each item against your room and answer below. If you do not answer in time, it counts as accepted."
      title="Review room items"
      tone="pending"
    />
  );
}

/** The dispute's card: awaiting the property, then resolved and awaiting the tenant. */
function DisputeStateCard({ asTenant, checklist }: { asTenant: boolean; checklist: MoveInChecklist }) {
  const { colors } = useTheme();
  const disputed = checklist.items.filter((item) => Boolean(item.disputeReason));
  const corrected = disputed.filter((item) => item.resolution === "CORRECTED").length;
  const items = `${disputed.length} ${disputed.length === 1 ? "item" : "items"}`;
    return (
      <ChecklistStateCard
        facts={[
          { label: "Items", value: String(checklist.items.length) },
          { label: "Disputed", tone: colors.danger, value: String(disputed.length) },
          { label: "Disputed on", value: checklist.disputedAt ? formatChecklistDate(new Date(checklist.disputedAt)) : "-" },
        ]}
        message={asTenant
          ? `Your property is reviewing ${items}. Nothing counts as accepted until it answers.`
          : `The tenant disputed ${items}. Resolve them below. No damage can be recorded against them until then.`}
        title="Awaiting resolution"
        tone="disputed"
      />
    );

}

/** Where the tenant's answer stands, said once at the top. */
function StatusNotice({ asTenant, checklist }: { asTenant: boolean; checklist: MoveInChecklist }) {
  const deadline = formatChecklistDate(new Date(checklist.respondBy));
  // Answered disputes go back to the ordinary pending card (user, 2026-11-22): the items
  // section says what was resolved.
  if (checklist.status === "PENDING" || checklist.status === "RESOLVED") {
    return asTenant ? (
      <PendingReviewCard checklist={checklist} />
    ) : (
      <NoticeBar message={`The tenant has until ${deadline} to accept it or note a difference.`} title="Waiting for the tenant" tone="info" />
    );
  }
  if (checklist.status === "NOTED") {
    return <NoticeBar message={checklist.tenantNote ?? ""} title={asTenant ? "You noted a difference" : "The tenant noted a difference"} tone="warning" />;
  }
  // A dispute (user, 2026-11-21): a card of its own, like the review card, while it
  // waits on the property and then on the tenant.
  if (checklist.status === "DISPUTED") {
    return <DisputeStateCard asTenant={asTenant} checklist={checklist} />;
  }
  return <AcceptedChecklistCard asTenant={asTenant} checklist={checklist} />;
}

/**
 * An accepted checklist (user, 2026-11-22): the green ticket card the room-items
 * view uses, not a notice bar. The items, how many are worn, and when it counted.
 */
function AcceptedChecklistCard({ asTenant, checklist }: { asTenant: boolean; checklist: MoveInChecklist }) {
  const { colors } = useTheme();
  const worn = checklist.items.filter((item) => item.condition === "DAMAGED" || item.condition === "BROKEN" || item.damageLevel === "D2" || item.damageLevel === "D3").length;
  const byDefault = checklist.status === "ACCEPTED_BY_DEFAULT";
  // The property left the dispute unanswered 48 hours: the tenant's version stands (user, 2026-11-27).
  const lapsed = checklist.status === "LAPSED";
  const acceptedAt = lapsed ? checklist.resolvedAt ?? checklist.respondBy : byDefault ? checklist.respondBy : checklist.respondedAt ?? checklist.respondBy;
  return (
    <ChecklistStateCard
      facts={[
        { label: "Items", value: String(checklist.items.length) },
        { label: "Worn or damaged", tone: worn > 0 ? colors.warningText : colors.jade, value: String(worn) },
        { label: lapsed ? "Confirmed on" : "Accepted on", value: formatChecklistDate(new Date(acceptedAt)) },
      ]}
      message={lapsed
        ? asTenant
          ? "Your property did not answer your dispute within 48 hours, so your version of the disputed items stands."
          : "The dispute was not answered within 48 hours, so the tenant's version of the disputed items stands."
        : byDefault
        ? "There was no answer within 48 hours, so it counts as accepted."
        : asTenant ? "You confirmed the room is as recorded." : "The tenant confirmed the room is as recorded."}
      title={lapsed ? "Room items confirmed" : "Room items accepted"}
      tone="accepted"
    />
  );
}


