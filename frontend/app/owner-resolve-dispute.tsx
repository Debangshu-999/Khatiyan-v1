import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarDays, CircleCheck, ClipboardCheck, ClipboardList, DoorOpen, PencilLine, Save, UserRound } from "lucide-react-native";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { Lightbox } from "@/components/image-carousel";
import { InfoGrid } from "@/components/info-grid";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { PinnedFooter, PINNED_FOOTER_CLEARANCE } from "@/components/pinned-footer";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SheetShell } from "@/components/sheet-shell";
import { GhostBlock, GhostPill, GhostText, SkeletonBoundary, useIsSkeleton } from "@/components/skeletons/boundary";
import { Skeleton } from "@/components/skeletons/primitives";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/features/forms/server-error";
import { ConditionChoices } from "@/features/owner/onboard-handover-ui";
import { ActionButton, FormInput } from "@/features/owner/owner-ui";
import { ItemConditionChip } from "@/features/tenancy/item-condition";
import { ChecklistStateCard, formatChecklistDate } from "@/features/tenancy/checklist-state-card";
import { ItemPhotoStrip } from "@/features/tenancy/move-in-dispute";
import { DamageNote } from "@/features/damage/damage-record-detail-sheet";
import { ImageCarousel } from "@/components/image-carousel";
import { RoomItemsArt, WashroomArt } from "@/components/control-art";
import { TenancyTimingBadge } from "@/features/owner/tenancy-list";
import { MultiImageField } from "@/features/uploads/multi-image-field";
import { cardName } from "@/lib/person-name";
import { useAppSelector } from "@/store/hooks";
import { useListPropertyRoomsQuery } from "@/store/services/property-api";
import {
  useGetMoveInChecklistQuery,
  useListPropertyTenanciesQuery,
  useResolveMoveInChecklistMutation,
  type ItemCondition,
  type MoveInChecklistItem,
} from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** One item's answer: kept as recorded, or corrected to a condition and photos. */
type Answer = { condition: ItemCondition; mode: "KEEP" | "CORRECT"; note: string; photos: string[] };

/** Who and where the dispute is from, read from the property rather than carried in the route. */
type Stay = { disputedOn: string; expires: { label: string; tone: "danger" | "warning" } | null; room: string; tenant: string };

/** The property's 48 hours to answer, counted from the dispute (user, 2026-11-22). Shown only, nothing happens at the end. */
const ANSWER_WINDOW_MS = 48 * 60 * 60 * 1000;

/** "Expires in 37h", minutes in the last hour, Overdue after. */
function expiresChip(disputedAt: string | null | undefined, now: number): Stay["expires"] {
  if (!disputedAt) return null;
  const remainingMs = new Date(disputedAt).getTime() + ANSWER_WINDOW_MS - now;
  if (Number.isNaN(remainingMs)) return null;
  if (remainingMs <= 0) return { label: "Overdue", tone: "danger" };
  const minutes = Math.floor(remainingMs / 60_000);
  // "h" and "m", not words (user, 2026-11-22).
  if (minutes < 60) return { label: `Expires in ${Math.max(1, minutes)}m`, tone: "danger" };
  return { label: `Expires in ${Math.floor(minutes / 60)}h`, tone: "warning" };
}

const REPLY_MAX = 300;

/**
 * Resolving a move-in checklist dispute (user, 2026-11-22): the disputed items in
 * a list, each with its room and tenant in a data row and two buttons. View
 * dispute opens the dispute in a bottom sheet; Resolve opens the answer in one.
 * The answer's Resolve sends that item now; Save keeps it here, and the footer's
 * Resolve n items sends every saved one together. The tenant is told when the
 * last disputed item is resolved.
 */
export default function ResolveDisputeScreen() {
  const { colors, fonts } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ tenancyId?: string }>();
  const tenancyId = typeof params.tenancyId === "string" ? params.tenancyId : "";
  const query = useGetMoveInChecklistQuery(tenancyId, { skip: !tenancyId });
  const propertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId) ?? "";
  const tenanciesQuery = useListPropertyTenanciesQuery({ includePast: true, propertyId }, { skip: !propertyId });
  const roomsQuery = useListPropertyRoomsQuery(propertyId, { skip: !propertyId });
  const [resolve, resolveState] = useResolveMoveInChecklistMutation();
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [viewing, setViewing] = useState<number | null>(null);
  const [resolving, setResolving] = useState<number | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  // The clock the expiry chips count down on, a tick a minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const loadFailed = loadFailure(query);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  const checklist = query.data ?? null;
  const disputed = (checklist?.items ?? [])
    .map((item, index) => ({ index, item }))
    .filter(({ item }) => Boolean(item.disputeReason));
  // Resolved on the server, and the rest still waiting; saved answers wait here for the batch.
  const resolvedCount = disputed.filter(({ item }) => Boolean(item.resolution)).length;
  const saved = disputed.filter(({ index, item }) => !item.resolution && answers[index]);
  const canResolve = Boolean(checklist?.canResolve) && disputed.length > 0;
  const openPhoto = (images: string[], index: number) => setLightbox({ images, index });

  const tenancy = tenanciesQuery.data?.find((item) => item.id === tenancyId) ?? null;
  const roomNumber = tenancy ? roomsQuery.data?.find((room) => room.id === tenancy.roomId)?.roomNumber : null;
  const stay: Stay = {
    disputedOn: checklist?.disputedAt ? formatChecklistDate(new Date(checklist.disputedAt)) : "-",
    expires: expiresChip(checklist?.disputedAt, now),
    room: roomNumber ? `Room ${roomNumber}` : "-",
    tenant: tenancy?.tenantName ? cardName(tenancy.tenantName) : "-",
  };

  const viewed = disputed.find(({ index }) => index === viewing) ?? null;
  const resolvingItem = disputed.find(({ index }) => index === resolving) ?? null;

  /** Sends these answers now. True when they went through. */
  async function resolveItems(list: { answer: Answer; index: number; item: MoveInChecklistItem }[]) {
    try {
      const result = await resolve({
        items: list.map(({ answer, index, item }) => {
          const corrected = answer.mode === "CORRECT";
          const photosChanged = corrected && answer.photos.length > 0 && answer.photos.join("|") !== item.photoUrls.join("|");
          return {
            condition: corrected ? answer.condition : item.condition,
            index,
            note: answer.note.trim() || null,
            photoUrls: photosChanged ? answer.photos : null,
          };
        }),
        tenancyId,
      }).unwrap();
      setAnswers((current) => {
        const next = { ...current };
        list.forEach(({ index }) => delete next[index]);
        return next;
      });
      if (result.status === "RESOLVED") {
        // The last one: the tenant now checks and accepts.
        toast.success("Every item is resolved. Sent to the tenant to check and accept.");
        router.back();
      } else {
        toast.success(list.length === 1 ? `${list[0].item.name} resolved.` : `${list.length} items resolved.`);
      }
      return true;
    } catch (caught) {
      setRefusal(errorMessage(caught));
      return false;
    }
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView
        bottomPaddingCovered={canResolve}
        // A smaller gap under the title, as on My bills (user, 2026-11-22).
        contentContainerStyle={{ paddingBottom: (canResolve ? PINNED_FOOTER_CLEARANCE : 0) + spacing.xl, paddingTop: spacing.xxs }}
        safeAreaEdges={["top", "bottom"]}
      >
        <ScreenHeader italicTail="disputes." subtitle="Answer each item the tenant disputed at move-in." title="Resolve" />

        {query.isLoading ? (
          // The real summary and an item card, ghosted, as far as the fold (skeletons are the real screen).
          <SkeletonBoundary>
            <View style={{ gap: spacing.lg }}>
              <ChecklistStateCard
                facts={[
                  { label: "Disputed", value: "1" },
                  { label: "Resolved", value: "0 of 1" },
                  { label: "Disputed on", value: "21 Nov 2026" },
                ]}
                message="Resolve items one by one, or save answers and resolve them together."
                title="1 item disputed"
                tone="disputed"
              />
              <GhostText ghostWidth="40%" style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>Disputed items</GhostText>
              <DisputedItemCard item={GHOST_ITEM} onResolve={() => undefined} onView={() => undefined} stay={GHOST_STAY} />
            </View>
          </SkeletonBoundary>
        ) : !checklist || !canResolve ? (
          <EmptyState description="This checklist has no open dispute." icon={ClipboardList} title="Nothing to resolve" />
        ) : (
          <>
            <ChecklistStateCard
              facts={[
                { label: "Disputed", tone: colors.danger, value: String(disputed.length) },
                { label: "Resolved", tone: resolvedCount > 0 ? colors.jade : undefined, value: `${resolvedCount} of ${disputed.length}` },
                { label: "Disputed on", value: stay.disputedOn },
              ]}
              message="Resolve items one by one, or save answers and resolve them together. The tenant then has 48 hours to accept."
              title={`${disputed.length} ${disputed.length === 1 ? "item" : "items"} disputed`}
              tone="disputed"
            />

            <GhostText style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
              Disputed<Text style={{ color: colors.accent }}> items</Text>
            </GhostText>
            {disputed.map(({ index, item }) => (
              <DisputedItemCard
                answer={item.resolution ? undefined : answers[index]}
                item={item}
                key={`${item.name}-${index}`}
                onResolve={() => setResolving(index)}
                onView={() => setViewing(index)}
                stay={stay}
              />
            ))}
          </>
        )}
      </ScreenScrollView>

      {canResolve ? (
        <PinnedFooter>
          {/* Every saved answer at once (user, 2026-11-22): "Resolve item" until one is saved. */}
          <ActionButton
            disabled={saved.length === 0 || resolveState.isLoading}
            label={resolveState.isLoading ? "Resolving…" : saved.length === 0 ? "Resolve item" : `Resolve ${saved.length} ${saved.length === 1 ? "item" : "items"}`}
            onPress={() => void resolveItems(saved.map(({ index, item }) => ({ answer: answers[index], index, item })))}
          />
        </PinnedFooter>
      ) : null}

      {viewed ? (
        <ViewDisputeSheet
          canResolve={!viewed.item.resolution}
          item={viewed.item}
          onClose={() => setViewing(null)}
          onOpenPhoto={openPhoto}
          onResolve={() => {
            setViewing(null);
            setResolving(viewed.index);
          }}
          stay={stay}
        />
      ) : null}
      {resolvingItem ? (
        <ResolveSheet
          initial={answers[resolvingItem.index]}
          item={resolvingItem.item}
          onClose={() => setResolving(null)}
          onResolve={async (answer) => {
            if (await resolveItems([{ answer, index: resolvingItem.index, item: resolvingItem.item }])) setResolving(null);
          }}
          onSave={(answer) => {
            setAnswers((current) => ({ ...current, [resolvingItem.index]: answer }));
            setResolving(null);
          }}
          resolving={resolveState.isLoading}
        />
      ) : null}

      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
      {lightbox ? <Lightbox images={lightbox.images} initialIndex={lightbox.index} onClose={() => setLightbox(null)} /> : null}
    </View>
  );
}

/** A disputed item in the list: its name and condition, a room and tenant data row, the answer given, and two buttons. */
function DisputedItemCard({ answer, item, onResolve, onView, stay }: {
  answer?: Answer;
  item: MoveInChecklistItem;
  onResolve: () => void;
  onView: () => void;
  stay: Stay;
}) {
  const { colors, fonts } = useTheme();
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        {/* The section's art, the item and its section under it (user, 2026-11-22). */}
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <SectionArt section={item.section} />
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <GhostText fit={false} ghostWidth="55%" numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>{item.name}</GhostText>
            <GhostText fit={false} ghostWidth="40%" numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{sectionName(item.section)}</GhostText>
          </View>
          {/* The hours left to answer, where the condition chip was (user, 2026-11-22). */}
          {stay.expires && !item.resolution ? (
            <GhostPill width={96}>
              <TenancyTimingBadge label={stay.expires.label} tone={stay.expires.tone} />
            </GhostPill>
          ) : null}
        </View>
        <View style={{ borderColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
          <InfoGrid
            cells={[
              { icon: DoorOpen, label: "Room", value: stay.room },
              { icon: UserRound, label: "Tenant", value: stay.tenant },
              { icon: ClipboardCheck, label: "Recorded as", value: conditionLabel(item.condition) },
            ]}
            columns={3}
          />
        </View>
        {item.resolution ? (
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            <CircleCheck color={colors.jade} size={17} strokeWidth={2.4} />
            <Text numberOfLines={1} style={{ color: colors.jade, flex: 1, fontFamily: fonts.sansBold, fontSize: 13 }}>
              {item.resolution === "KEPT" ? "Resolved, kept as recorded" : "Resolved, recorded data updated"}
            </Text>
          </View>
        ) : answer ? (
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
            <Save color={colors.primary} size={16} strokeWidth={2.4} />
            <Text numberOfLines={1} style={{ color: colors.primary, flex: 1, fontFamily: fonts.sansBold, fontSize: 13 }}>{`Saved, ${answerLine(item, answer)}`}</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <GhostBlock height={44}>
              <View style={{ flexDirection: "row" }}>
                <ActionButton label="View dispute" onPress={onView} variant="outline" />
              </View>
            </GhostBlock>
          </View>
          {item.resolution ? null : (
            <View style={{ flex: 1 }}>
              <GhostBlock height={44}>
                <View style={{ flexDirection: "row" }}>
                  <ActionButton label={answer ? "Edit answer" : "Resolve"} onPress={onResolve} variant="gradient" />
                </View>
              </GhostBlock>
            </View>
          )}
        </View>
      </View>
    </Card>
  );
}

/** What an answer says, in a line on the item's card. */
function answerLine(item: MoveInChecklistItem, answer: Answer) {
  if (answer.mode === "KEEP") return "kept as recorded";
  if (answer.condition !== item.condition) return `updated to ${conditionWord(answer.condition)}`;
  return "updated with new photos";
}

function conditionWord(condition: ItemCondition) {
  return condition === "WORKING" ? "working" : condition === "DAMAGED" ? "damaged" : "broken";
}

/**
 * One item's dispute in a bottom sheet (user, 2026-11-22): the item, its facts in
 * a grid, the photos as recorded, and the tenant's reason with their photo.
 * Resolve in the footer moves straight to the answer.
 */
function ViewDisputeSheet({ canResolve, item, onClose, onOpenPhoto, onResolve, stay }: {
  canResolve: boolean;
  item: MoveInChecklistItem;
  onClose: () => void;
  onOpenPhoto: (images: string[], index: number) => void;
  onResolve: () => void;
  stay: Stay;
}) {
  const { colors, fonts } = useTheme();
  return (
    <SheetShell footer={canResolve ? <ActionButton label="Resolve" onPress={onResolve} variant="gradient" /> : undefined} onClose={onClose} size="content" title={`${item.name} dispute`}>
      {/* The tenant's reason first, as a damage note is shown: their photo beside it (user, 2026-11-22). */}
      <View style={{ alignItems: "stretch", flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
        {item.disputePhotoUrl ? (
          // Framed with a hairline, like the photos below (user, 2026-11-22).
          <View style={{ borderColor: colors.borderStrong, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, flexShrink: 0, overflow: "hidden", width: 112 }}>
            <ImageCarousel height={103} images={[item.disputePhotoUrl]} radius={radii.card - 1} />
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <DamageNote label="Tenant's reason" minHeight={item.disputePhotoUrl ? 105 : undefined} note={item.disputeReason ?? ""} />
        </View>
      </View>
      <View style={{ borderColor: colors.border, borderBottomWidth: 1, borderTopWidth: 1, paddingVertical: spacing.sm }}>
        <InfoGrid
          cells={[
            { icon: DoorOpen, label: "Room", value: stay.room },
            { icon: UserRound, label: "Tenant", value: stay.tenant },
            { icon: ClipboardCheck, label: "Recorded as", value: conditionLabel(item.condition) },
            { icon: CalendarDays, label: "Disputed on", value: stay.disputedOn },
          ]}
        />
      </View>
      {item.note ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 12 }}>Note at move-in</Text>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20 }}>{item.note}</Text>
        </View>
      ) : null}
      <ItemPhotoStrip onOpenPhoto={onOpenPhoto} urls={item.photoUrls} />
    </SheetShell>
  );
}

/** The checklist section an item sits in, as the move-in checklist names it. */
function sectionName(section: MoveInChecklistItem["section"]) {
  return section === "AMENITY" ? "Room amenities" : section === "BATHROOM" ? "Attached bathroom" : "Room items";
}

/** The section's art from the move-in checklist: room items, or the washroom. */
function SectionArt({ section }: { section: MoveInChecklistItem["section"] }) {
  const skeleton = useIsSkeleton();
  return (
    <View style={{ alignItems: "center", height: 40, justifyContent: "center", width: 40 }}>
      {skeleton ? <Skeleton height={36} radius={10} width={36} /> : section === "BATHROOM" ? <WashroomArt size={36} /> : <RoomItemsArt size={36} />}
    </View>
  );
}

/** Sample data for the ghosted card while the screen loads: never shown as text. */
const GHOST_ITEM: MoveInChecklistItem = {
  condition: "WORKING",
  custom: false,
  disputeReason: "Reason",
  name: "Item name",
  note: null,
  photoUrls: [],
  section: "ROOM",
};
const GHOST_STAY: Stay = { disputedOn: "-", expires: { label: "Expires in 48h", tone: "warning" }, room: "Room 101", tenant: "Tenant name" };

function conditionLabel(condition: ItemCondition) {
  return condition === "WORKING" ? "Working" : condition === "DAMAGED" ? "Damaged" : "Broken";
}

/**
 * The answer for one item in a bottom sheet (user, 2026-11-22): keep it as
 * recorded or update it, and a resolution note. Save keeps the answer for the
 * batch; Resolve sends this item now. The sheet's × closes it without saving.
 */
function ResolveSheet({ initial, item, onClose, onResolve, onSave, resolving }: {
  initial?: Answer;
  item: MoveInChecklistItem;
  onClose: () => void;
  onResolve: (answer: Answer) => void;
  onSave: (answer: Answer) => void;
  resolving: boolean;
}) {
  const { colors, fonts, type } = useTheme();
  const [draft, setDraft] = useState<Answer>(
    initial ?? { condition: item.condition, mode: "KEEP", note: "", photos: item.photoUrls },
  );
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<Answer>) => {
    setError(null);
    setDraft((current) => ({ ...current, ...patch }));
  };

  /** The answer, or null with the reason shown when an update changes nothing. */
  function checked() {
    if (draft.mode === "CORRECT") {
      const photosChanged = draft.photos.length > 0 && draft.photos.join("|") !== item.photoUrls.join("|");
      if (draft.condition === item.condition && !photosChanged) {
        setError("Change the condition or the photos, or keep it as recorded.");
        return null;
      }
    }
    return draft;
  }

  return (
    <SheetShell
      // What it was recorded as, under the title (user, 2026-11-22).
      belowTitle={(
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <Text style={[type.caption, { color: colors.muted }]}>Recorded as</Text>
          <ItemConditionChip condition={item.condition} />
        </View>
      )}
      footer={(
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <ActionButton
            disabled={resolving}
            label="Save"
            onPress={() => {
              const answer = checked();
              if (answer) onSave(answer);
            }}
            variant="outline"
          />
          <ActionButton
            disabled={resolving}
            label={resolving ? "Resolving…" : "Resolve"}
            onPress={() => {
              const answer = checked();
              if (answer) onResolve(answer);
            }}
          />
        </View>
      )}
      onClose={onClose}
      size="content"
      title={`Resolve ${item.name}`}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <ModeChoice
          chosen={draft.mode === "KEEP"}
          icon={CircleCheck}
          line="As recorded"
          onPress={() => update({ condition: item.condition, mode: "KEEP", photos: item.photoUrls })}
          title="Keep"
        />
        <ModeChoice chosen={draft.mode === "CORRECT"} icon={PencilLine} line="Update recorded data" onPress={() => update({ mode: "CORRECT" })} title="Update" />
      </View>

      {draft.mode === "CORRECT" ? (
        <>
          <ConditionChoices onChange={(condition) => update({ condition })} value={draft.condition} />
          {/* Labelled like the fields around it, with the count (user, 2026-11-22). */}
          <MultiImageField
            fieldLabel
            label={`Photos (${draft.photos.length} of 3)`}
            max={3}
            onChange={(photos) => update({ photos })}
            target="MOVE_IN_PHOTO"
            urls={draft.photos}
          />
        </>
      ) : null}

      <FormInput
        label="Resolution note"
        maxLength={REPLY_MAX}
        multiline
        onChangeText={(note) => update({ note })}
        placeholder="Enter a resolution note"
        value={draft.note}
      />

      {error ? <Text style={[type.caption, { color: colors.danger }]}>{error}</Text> : null}
    </SheetShell>
  );
}

/** Keep or Correct, as two cards side by side; the chosen one in blue. */
function ModeChoice({ chosen, icon: Icon, line, onPress, title }: {
  chosen: boolean;
  icon: typeof CircleCheck;
  line: string;
  onPress: () => void;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();
  const ink = chosen ? colors.primary : colors.ink;
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      style={{
        backgroundColor: chosen ? colors.primarySoft : colors.surface,
        borderColor: chosen ? colors.primary : colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: 14,
        borderWidth: chosen ? 1.5 : 1,
        flex: 1,
        gap: 2,
        padding: spacing.md,
      }}
      tapLockMs={0}
    >
      <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
        <Icon color={ink} size={17} strokeWidth={2.4} />
        <Text style={{ color: ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>{title}</Text>
      </View>
      <Text style={[type.caption, { color: chosen ? colors.primary : colors.muted }]}>{line}</Text>
    </AnimatedPressable>
  );
}
