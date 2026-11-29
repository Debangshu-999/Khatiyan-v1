import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Line } from "react-native-svg";
import { ChecklistArt } from "@/components/checklist-art";
import { ItemIcon } from "@/features/property/item-icon";
import { Card } from "@/components/card";
import { OpenConcernArt } from "@/components/control-art";
import { DamageNote } from "@/features/damage/damage-record-detail-sheet";
import { ImageCarousel } from "@/components/image-carousel";
import { Image, Text, View } from "react-native";
import { Camera, Check, ChevronRight, Hourglass } from "lucide-react-native";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { SheetShell } from "@/components/sheet-shell";
import { useToast } from "@/components/toast";
import { errorMessage } from "@/features/forms/server-error";
import { ActionButton, FormInput } from "@/features/owner/owner-ui";
import { ItemConditionChip } from "@/features/tenancy/item-condition";
import { MultiImageField } from "@/features/uploads/multi-image-field";
import {
  useDisputeMoveInChecklistMutation,
  type ItemCondition,
  type MoveInChecklist,
  type MoveInChecklistItem,
} from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Disputing a move-in checklist (user, 2026-11-21): the tenant picks the items
 * that are not as recorded, a reason each and a photo if they took one; the
 * owner or a manager answers every one, correcting it or keeping it. One round.
 */

const REASON_MAX = 300;

/** A framed photo, tapped to open it large. */
function Thumb({ onOpen, size = 56, url }: { onOpen?: () => void; size?: number; url: string }) {
  const { colors } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel="Open photo"
      accessibilityRole="imagebutton"
      disabled={!onOpen}
      onPress={onOpen}
      style={{
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.borderStrong,
        borderCurve: "continuous",
        borderRadius: 10,
        borderWidth: 1.5,
        height: size,
        overflow: "hidden",
        width: size,
      }}
    >
      <Image resizeMode="cover" source={{ uri: url }} style={{ height: "100%", width: "100%" }} />
    </AnimatedPressable>
  );
}

/** A square tick box, ink once ticked. */
function TickBox({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: checked ? colors.primary : colors.surface,
        borderColor: checked ? colors.primary : colors.borderStrong,
        borderRadius: 7,
        borderWidth: 1.5,
        height: 22,
        justifyContent: "center",
        width: 22,
      }}
    >
      {checked ? <Check color="#FFFFFF" size={14} strokeWidth={3} /> : null}
    </View>
  );
}

/** The tenant's dispute: tick the items, a reason each, a photo if they took one. */
export function DisputeSheet({ checklist, onClose, onOpenPhoto, tenancyId }: {
  checklist: MoveInChecklist;
  onClose: () => void;
  onOpenPhoto: (images: string[], index: number) => void;
  tenancyId: string;
}) {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const [dispute, disputeState] = useDisputeMoveInChecklistMutation();
  const [picked, setPicked] = useState<Record<number, { photo: string[]; reason: string }>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const count = Object.keys(picked).length;

  function toggle(index: number) {
    setPicked((current) => {
      const next = { ...current };
      if (next[index]) delete next[index];
      else next[index] = { photo: [], reason: "" };
      return next;
    });
    setErrors((current) => {
      const next = { ...current };
      delete next[index];
      return next;
    });
  }

  async function send() {
    const missing: Record<number, string> = {};
    Object.entries(picked).forEach(([index, entry]) => {
      if (!entry.reason.trim()) missing[Number(index)] = "Write why it is not as recorded.";
    });
    if (Object.keys(missing).length > 0) {
      setErrors(missing);
      return;
    }
    try {
      await dispute({
        items: Object.entries(picked).map(([index, entry]) => ({
          index: Number(index),
          photoUrl: entry.photo[0] ?? null,
          reason: entry.reason.trim(),
        })),
        tenancyId,
      }).unwrap();
      onClose();
      toast.success("Sent to your property. You will be told when it is answered.");
    } catch (caught) {
      setRefusal(errorMessage(caught));
    }
  }

  return (
    <>
      <SheetShell onClose={onClose} size="seventy" title="What is different?">
        <Text style={[type.modalDescription, { color: colors.muted, fontSize: 13, lineHeight: 18 }]}>
          Select the items that are not as recorded and say why. You can dispute only once, so add everything at once.
        </Text>
        {checklist.items.map((item, index) => {
          const entry = picked[index];
          return (
            <View
              key={`${item.name}-${index}`}
              style={{
                borderColor: entry ? colors.primary : colors.border,
                borderCurve: "continuous",
                borderRadius: 14,
                borderWidth: entry ? 1.5 : 1,
                gap: spacing.sm,
                padding: spacing.md,
              }}
            >
              <AnimatedPressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: Boolean(entry) }}
                onPress={() => toggle(index)}
                style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}
              >
                <TickBox checked={Boolean(entry)} />
                <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>{item.name}</Text>
                <ItemConditionChip condition={item.condition} />
              </AnimatedPressable>
              {entry ? (
                <View style={{ gap: spacing.sm }}>
                  <FormInput
                    error={errors[index]}
                    label="Why it is not as recorded"
                    maxLength={REASON_MAX}
                    multiline
                    onChangeText={(value) => {
                      setPicked((current) => ({ ...current, [index]: { ...current[index], reason: value } }));
                      setErrors((current) => {
                        const next = { ...current };
                        delete next[index];
                        return next;
                      });
                    }}
                    placeholder="Enter your dispute reason"
                    required
                    value={entry.reason}
                  />
                  <MultiImageField
                    label="Your photo (optional)"
                    max={1}
                    onChange={(urls) => setPicked((current) => ({ ...current, [index]: { ...current[index], photo: urls } }))}
                    target="MOVE_IN_PHOTO"
                    urls={entry.photo}
                  />
                </View>
              ) : item.photoUrls.length > 0 ? (
                <View style={{ flexDirection: "row", gap: spacing.xs, paddingLeft: 30 }}>
                  {item.photoUrls.map((url, photo) => <Thumb key={url} onOpen={() => onOpenPhoto(item.photoUrls, photo)} size={44} url={url} />)}
                </View>
              ) : null}
            </View>
          );
        })}
        <ActionButton
          disabled={count === 0 || disputeState.isLoading}
          // "Dispute n items" (user, 2026-11-21).
          label={disputeState.isLoading ? "Sending…" : count === 0 ? "Pick an item" : `Dispute ${count} ${count === 1 ? "item" : "items"}`}
          onPress={() => void send()}
        />
      </SheetShell>
      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
    </>
  );
}

/** The item's own icon in an outlined square (user, 2026-11-21), every item card alike. */
export function ItemMark({ name }: { name: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: 10,
        borderWidth: 1,
        height: 34,
        justifyContent: "center",
        width: 34,
      }}
    >
      <ItemIcon color={colors.inkSoft} name={name} size={18} />
    </View>
  );
}

/** One photo: a rounded tile with a hairline frame and a soft lift, tapped to open. */
function PhotoTile({ onOpen, size = 76, url }: { onOpen?: () => void; size?: number; url: string }) {
  const { colors } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel="Open photo"
      accessibilityRole="imagebutton"
      disabled={!onOpen}
      onPress={onOpen}
      style={{
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: 12,
        borderWidth: 1,
        height: size,
        overflow: "hidden",
        shadowColor: "#0F172A",
        shadowOffset: { height: 2, width: 0 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        width: size,
        elevation: 1,
      }}
    >
      <Image resizeMode="cover" source={{ uri: url }} style={{ height: "100%", width: "100%" }} />
    </AnimatedPressable>
  );
}

/**
 * An item's photos (user, 2026-11-21), every item card alike: a sunken tray with
 * a camera and the count, then the photos as rounded tiles, scrolling sideways
 * when there are more than fit.
 */
export function ItemPhotoStrip({ label = "Recorded photos", onOpenPhoto, urls }: {
  label?: string;
  onOpenPhoto: (images: string[], index: number) => void;
  urls: string[];
}) {
  const { colors, fonts } = useTheme();
  if (urls.length === 0) return null;
  return (
    <View style={{ backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 14, gap: spacing.sm, padding: spacing.sm }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
        <Camera color={colors.muted} size={13} strokeWidth={2.4} />
        <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 11.5 }}>
          {`${label} (${urls.length})`}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {urls.map((url, photo) => <PhotoTile key={url} onOpen={() => onOpenPhoto(urls, photo)} url={url} />)}
      </View>
    </View>
  );
}

/**
 * The disputed items in a section of their own above the rest (user, 2026-11-21):
 * each item on a rose card with its recorded photos, the tenant's reason and
 * photo, and where it stands, waiting or answered.
 */
export function DisputedItemsSection({ asTenant, items, onOpenPhoto }: {
  asTenant: boolean;
  items: MoveInChecklistItem[];
  onOpenPhoto: (images: string[], index: number) => void;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  const disputed = items.filter((item) => Boolean(item.disputeReason));
  if (disputed.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {/* Its own art beside the heading, as Room items has (user, 2026-11-22). */}
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <OpenConcernArt size={30} />
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
          Disputed<Text style={{ color: colors.accent }}> items</Text>
        </Text>
      </View>
      {/* One bordered card, the items ruled apart, as the room items are (user, 2026-11-22). */}
      <Card>
      <View style={{ gap: spacing.sm }}>
      {disputed.map((item, index) => {
        const answered = Boolean(item.resolution);
        const corrected = item.resolution === "CORRECTED";
        // Unanswered for 48 hours: the tenant's version stands (user, 2026-11-27).
        const lapsedItem = item.resolution === "LAPSED";
        return (
          <View
            key={`${item.name}-${index}`}
            style={{ gap: spacing.sm, paddingBottom: index === disputed.length - 1 ? 0 : spacing.md }}
          >
            {index < disputed.length - 1 ? <DottedRule /> : null}
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
              <ItemMark name={item.name} />
              <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 15 }}>{item.name}</Text>
              <ItemConditionChip condition={item.condition} />
            </View>

            {/* Their reason first, as the owner's View dispute sheet shows it (user, 2026-11-22):
                their photo framed beside a noted box. */}
            <View style={{ alignItems: "stretch", flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
              {item.disputePhotoUrl ? (
                <View style={{ borderColor: colors.borderStrong, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, flexShrink: 0, overflow: "hidden", width: 112 }}>
                  <ImageCarousel height={103} images={[item.disputePhotoUrl]} radius={radii.card - 1} />
                </View>
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <DamageNote label={asTenant ? "Your reason" : "Tenant's reason"} minHeight={item.disputePhotoUrl ? 105 : undefined} note={item.disputeReason ?? ""} white />
              </View>
            </View>

            {/* The recorded photos, and the corrected ones beside them after a change. */}
            <ItemPhotoStrip
              label={item.originalPhotoUrls?.length ? "As recorded" : "Recorded photos"}
              onOpenPhoto={onOpenPhoto}
              urls={item.originalPhotoUrls?.length ? item.originalPhotoUrls : item.photoUrls}
            />
            {item.originalPhotoUrls?.length ? <ItemPhotoStrip label="Corrected photos" onOpenPhoto={onOpenPhoto} urls={item.photoUrls} /> : null}
            {corrected && item.originalCondition ? (
              <Text style={[type.caption, { color: colors.muted }]}>Recorded as {conditionWord(item.originalCondition)}</Text>
            ) : null}

            {answered ? (
              // "Dispute resolved" in a green chip, the resolution note running on after it
              // (user, 2026-11-22); without a note, what was decided.
              <View style={{ borderTopColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
                <Text style={[type.caption, { color: colors.inkSoft, lineHeight: 21 }]}>
                  <Text style={{ backgroundColor: colors.successSoft, color: colors.successText, fontFamily: fonts.sansBold, fontSize: 11.5 }}>
                    {lapsedItem ? (asTenant ? " Your version stands " : " Tenant's version stands ") : " Dispute resolved "}
                  </Text>
                  {lapsedItem
                    ? "  Not answered within 48 hours"
                    : `  ${item.resolutionNote?.trim() || (corrected ? `Corrected to ${conditionWord(item.condition).toLowerCase()}` : "Kept as recorded")}`}
                </Text>
              </View>
            ) : (
              <View style={{ alignItems: "center", borderTopColor: isDark ? "#5C2323" : "#FECDCA", borderTopWidth: 1, flexDirection: "row", gap: spacing.xs, paddingTop: spacing.sm }}>
                <Hourglass color={colors.danger} size={15} strokeWidth={2.3} />
                <Text style={{ color: colors.danger, fontFamily: fonts.sansBold, fontSize: 12.5 }}>
                  {asTenant ? "Waiting for your property" : "Waiting for you to resolve"}
                </Text>
              </View>
            )}
          </View>
        );
      })}
      </View>
      </Card>
    </View>
  );
}

/** "22 Nov 2026, 4:05 pm" in India time. */
function acceptedMoment(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", hour: "numeric", minute: "2-digit", month: "short", timeZone: "Asia/Kolkata", year: "numeric" })
    .format(new Date(iso))
    .replace(/(am|pm)/i, (part) => part.toLowerCase());
}

function conditionWord(condition: ItemCondition) {
  return condition === "WORKING" ? "Working" : condition === "DAMAGED" ? "Damaged" : "Broken";
}

/**
 * The move-in checklist on the tenant profile (user, 2026-11-21). Still open
 * (pending, disputed, answered): a yellow card, the count, and under it a yellow
 * chip with what it waits on. Accepted: a green card of its own with a tick. A
 * blue chevron at the right opens it; Resolve sits inside while it waits on the
 * property.
 */
export function MoveInChecklistProfileCard({ checklist, onOpen, onResolve, tenantView }: {
  checklist: MoveInChecklist;
  onOpen: () => void;
  onResolve?: () => void;
  tenantView: boolean;
}) {
  const { colors, fonts, isDark, type } = useTheme();
  // "n items in checklist": the section above already says move-in (user, 2026-11-21).
  const count = `${checklist.items.length} ${checklist.items.length === 1 ? "item" : "items"} in checklist`;
  const disputed = checklist.items.filter((item) => Boolean(item.disputeReason)).length;
  const lapsed = checklist.status === "LAPSED";
  const accepted = checklist.status === "ACCEPTED" || checklist.status === "ACCEPTED_BY_DEFAULT" || lapsed;

  // What it waits on, after the chip.
  const open: { chip: string; line: string } | null = accepted ? null : checklist.status === "DISPUTED"
    ? {
        chip: "DISPUTED",
        line: tenantView
          ? `${disputed} disputed ${disputed === 1 ? "item is" : "items are"} waiting for the property's response`
          : `${disputed} disputed ${disputed === 1 ? "item is" : "items are"} waiting for your response`,
      }
    : checklist.status === "RESOLVED"
      ? { chip: "PENDING", line: tenantView ? "Your dispute was answered, check it and accept" : "Answered, waiting for the tenant to accept" }
      : checklist.status === "NOTED"
        ? { chip: "PENDING", line: tenantView ? "You noted a difference" : "The tenant noted a difference" }
        : { chip: "PENDING", line: tenantView ? "Waiting for your answer" : "Waiting for the tenant to answer" };

  const palette = accepted
    ? { border: isDark ? "#14532D" : "#A6F4C5", colors: isDark ? ["#0B2A1C", "#0F3A26"] as const : ["#ECFDF3", "#D1FADF"] as const }
    : { border: isDark ? "#5C4715" : "#FEDF89", colors: isDark ? ["#2A2210", "#33290F"] as const : ["#FFFAEB", "#FEF0C7"] as const };

  return (
    <View style={{ borderRadius: radii.card }}>
      <LinearGradient
        colors={palette.colors}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ borderColor: palette.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, gap: spacing.md, padding: spacing.md }}
      >
        <AnimatedPressable
          accessibilityLabel={`Move-in checklist, ${accepted ? "accepted" : open?.chip.toLowerCase()}`}
          accessibilityRole="button"
          onPress={onOpen}
          style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}
        >
          {accepted ? (
            // Done: the checklist screen's own accepted clipboard, ticked (user, 2026-11-22).
            <ChecklistArt pending={false} size={52} />
          ) : (
            <ChecklistArt pending size={52} />
          )}
          <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 15.5 }}>{count}</Text>
            {open ? (
              <Text style={[type.caption, { color: colors.inkSoft, lineHeight: 19 }]}>
                <Text style={{ backgroundColor: isDark ? "#4A3A0C" : "#FDE68A", color: isDark ? "#FCD34D" : "#92400E", fontFamily: fonts.sansBold, fontSize: 10.5, letterSpacing: 0.4 }}>
                  {` ${open.chip} `}
                </Text>
                {`  ${open.line}`}
              </Text>
            ) : (
              <Text style={{ color: colors.successText, fontFamily: fonts.sansBold, fontSize: 12.5 }}>
                {/* When, not who (user, 2026-11-22): "Accepted on 22 Nov 2026, 4:05 pm". */}
                {lapsed
                  ? `Confirmed on ${acceptedMoment(checklist.resolvedAt ?? checklist.respondBy)}, the dispute went unanswered`
                  : `Accepted on ${acceptedMoment(checklist.status === "ACCEPTED_BY_DEFAULT" ? checklist.respondBy : checklist.respondedAt ?? checklist.respondBy)}`}
              </Text>
            )}
          </View>
          {/* The way in: a chevron on a frosted disc, centred on the card's height (user, 2026-11-21). */}
          <View
            style={{
              alignItems: "center",
              backgroundColor: isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(255, 255, 255, 0.6)",
              borderColor: isDark ? "rgba(255, 255, 255, 0.18)" : "rgba(255, 255, 255, 0.9)",
              borderRadius: 999,
              borderWidth: 1,
              height: 32,
              justifyContent: "center",
              width: 32,
            }}
          >
            <ChevronRight color={colors.ink} size={18} strokeWidth={2.6} />
          </View>
        </AnimatedPressable>
        {onResolve ? (
          <View style={{ flexDirection: "row" }}>
            <ActionButton label="Resolve dispute" onPress={onResolve} variant="gradient" />
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/** The chip for a checklist in dispute, on cards that sum it up. */
export function DisputeChip({ label }: { label: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radii.pill ?? 999, paddingHorizontal: spacing.sm, paddingVertical: 3 }}>
      <Text style={{ color: colors.danger, fontFamily: fonts.sansBold, fontSize: 10.5, letterSpacing: 0.4 }}>{label}</Text>
    </View>
  );
}

/**
 * A dotted rule along the foot of a row (user, 2026-11-21): small round dots,
 * drawn as an SVG line with round caps, so they are dots on every platform.
 */
export function DottedRule() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={{ bottom: 0, height: 2, left: 0, position: "absolute", right: 0 }}>
      <Svg height={2} width="100%">
        <Line stroke={colors.muted} strokeDasharray="0.1 5" strokeLinecap="round" strokeWidth={2} x1={1} x2="100%" y1={1} y2={1} />
      </Svg>
    </View>
  );
}
