import { useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, DoorOpen, Info, Moon, RotateCcw, X } from "lucide-react-native";

import { AlertModal } from "@/components/alert-modal";
import { InPageDropdown, useInPageDropdown } from "@/components/anchored-dropdown";
import { AnimatedPressable } from "@/components/animated-pressable";
import { CalendarPicker } from "@/components/calendar-picker";
import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { RoundIconButton } from "@/components/month-selector";
import { AbsentArt, ActiveTenancyArt, LocationPinArt, NotMarkedArt, OnNoticeTenancyArt, RollCallArt, SelfMarkArt, StaffMarkArt, StayOutArt, WifiMarkArt } from "@/components/control-art";
import { EmptyState } from "@/components/empty-state";
import { PILL_CHOICE_MAX_WIDTH, pillChoice } from "@/components/filtered-queue";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { MetricTile } from "@/components/metric-tile";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SearchField } from "@/components/search-field";
import { SheetShell } from "@/components/sheet-shell";
import { Skeleton } from "@/components/skeletons/primitives";
import { useToast } from "@/components/toast";
import { type Tone } from "@/features/enquiry/enquiry-tags";
import { errorMessage } from "@/features/forms/server-error";
import { cardName } from "@/lib/person-name";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useAppSelector } from "@/store/hooks";
import { useListMyPropertiesQuery } from "@/store/services/property-api";
import {
  minutesLabel,
  rollCallTime,
  useGetPropertyRollCallQuery,
  useSetRollCallMarkMutation,
  type RollCallEntry,
  type RollCallMethod,
  type RollCallState,
  type WardenStatus,
} from "@/store/services/roll-call-api";
import { cardShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

type Filter = "ALL" | "NOT_MARKED" | "PRESENT" | "AWAY" | "ABSENT";

const FILTERS: { label: string; value: Filter }[] = [
  { label: "All", value: "ALL" },
  { label: "Not marked", value: "NOT_MARKED" },
  { label: "Present", value: "PRESENT" },
  { label: "Away", value: "AWAY" },
  { label: "Absent", value: "ABSENT" },
];

const STATE: Record<RollCallState, { label: string; tone: Tone }> = {
  ABSENT: { label: "Absent", tone: "danger" },
  AWAY: { label: "Away", tone: "neutral" },
  AWAY_DECLARED: { label: "Away", tone: "neutral" },
  NOT_MARKED: { label: "Not marked", tone: "warning" },
  PRESENT: { label: "Present", tone: "success" },
};

/** Who marked it (user, 2026-11-15): "You" for the viewer's own mark, the person's name, or how the tenant did. */
function markedBy(entry: RollCallEntry, viewerId: string | null, withBy = false) {
  if (entry.state === "AWAY_DECLARED") return "Stay out";
  if (!entry.method) return null;
  if (entry.method === "WARDEN") {
    // "By you" on the card, where no label says who (user, 2026-11-15); the sheet's column is labelled.
    const who = entry.markedByUserId && entry.markedByUserId === viewerId
      ? (withBy ? "you" : "You")
      : entry.markedByName ? cardName(entry.markedByName) : (withBy ? "property staff" : "Property staff");
    return withBy ? `By ${who}` : who;
  }
  return METHOD[entry.method];
}

/** The status word's colour in the mark sheet. */
const STATE_COLOR = (colors: ReturnType<typeof useTheme>["colors"]): Record<RollCallState, string> => ({
  ABSENT: colors.danger,
  AWAY: colors.warningText,
  AWAY_DECLARED: colors.warningText,
  NOT_MARKED: colors.warningText,
  PRESENT: colors.successText,
});

const METHOD: Record<RollCallMethod, string> = {
  LOCATION: "Location",
  SELF: "Self-marked",
  WARDEN: "Property staff",
  WIFI: "WiFi",
};

/**
 * Roll call (user, 2026-11-15, from the demo): one night's roll, tonight first.
 * Four counts, a sticky search with a state filter, and every tenant on the roll
 * with their room, how they were marked and when. Tapping one sets the warden's
 * mark: Present, Absent, Away, or clears it.
 */
export default function OwnerRollCallScreen() {
  const { colors, fonts, type } = useTheme();
  const router = useGuardedRouter();
  const toast = useToast();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const viewerId = useAppSelector((state) => state.auth.user?.id) ?? null;
  const propertiesQuery = useListMyPropertiesQuery();
  const properties = propertiesQuery.data ?? [];
  const property = properties.find((candidate) => candidate.id === selectedPropertyId) ?? (properties.length === 1 ? properties[0] : null);
  const propertyId = property?.id ?? "";
  const [night, setNight] = useState<string | null>(null);
  const [pickingNight, setPickingNight] = useState(false);
  const query = useGetPropertyRollCallQuery({ night, propertyId }, { skip: !propertyId });
  const roll = query.currentData;
  const [setMark, markState] = useSetRollCallMarkMutation();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [chosen, setChosen] = useState<RollCallEntry | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const filterMenu = useInPageDropdown();
  const gear = useMemo(() => (
    <AnimatedPressable
      accessibilityLabel="Attendance settings"
      accessibilityRole="button"
      onPress={() => router.push("/owner-roll-call-settings")}
      hitSlop={10}
      // The Enquiries and Account screens' own gear, no border (user, 2026-11-15).
      style={{ alignItems: "center", height: 44, justifyContent: "center", width: 44 }}
    >
      <Ionicons color={colors.ink} name="settings" size={22} />
    </AnimatedPressable>
  ), [colors.ink, router]);

  const rows = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (roll?.entries ?? []).filter((entry) => {
      const state = entry.state === "AWAY_DECLARED" ? "AWAY" : entry.state;
      if (filter !== "ALL" && state !== filter) return false;
      if (!words) return true;
      return [entry.tenantName, entry.roomNumber, entry.tenancyCode].some((part) => part?.toLowerCase().includes(words));
    });
  }, [filter, roll, search]);

  const failure = loadFailure(propertiesQuery, query);
  if (failure) return <LoadFailedScreen failure={failure} />;

  const shownNight = roll?.night ?? null;
  const isTonight = Boolean(roll && roll.night === roll.tonight);
  const chosenFilter = FILTERS.find((option) => option.value === filter) ?? FILTERS[0];

  async function mark(entry: RollCallEntry, status: WardenStatus) {
    if (!shownNight) return;
    try {
      await setMark({ night: shownNight, propertyId, status, tenancyId: entry.tenancyId }).unwrap();
      setChosen(null);
      toast.success(status === null ? "Warden's mark cleared" : `Marked ${status.toLowerCase()}`);
    } catch (caught) {
      setChosen(null);
      setRefusal(errorMessage(caught));
    }
  }

  return (
    <View collapsable={false} ref={filterMenu.host} style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView
        onRefresh={() => void query.refetch()}
        // Not sticky (user, 2026-11-22): the search row is not at the screen's top here.
        safeAreaEdges={["top", "bottom"]}
      >
        <ScreenHeader italicTail="attendance." subtitle={property ? `Tonight's head count at ${property.name}.` : undefined} title="Tenant" trailing={gear} />

        {/* The night: tonight by default, a step back to look at earlier ones. The window's
            times under it in a grey pill (user, 2026-11-15). One child, so the sticky index holds. */}
        {/* Billing's month switcher, for a night (user, 2026-11-15): a card with grey discs either
            side and the coloured calendar. The window's times in a grey pill under it, at the left. */}
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              alignItems: "center",
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              borderCurve: "continuous",
              borderRadius: radii.card,
              borderWidth: 1,
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs,
              ...cardShadow(colors.shadow),
            }}
          >
            <RoundIconButton disabled={!shownNight} icon={ChevronLeft} label="Earlier night" onPress={() => shownNight && setNight(shiftDay(shownNight, -1))} />
            {/* The date opens the date picker, up to tonight (user, 2026-11-23). */}
            <AnimatedPressable
              accessibilityLabel="Pick a night"
              accessibilityRole="button"
              disabled={!shownNight}
              hitSlop={6}
              onPress={() => setPickingNight(true)}
              style={{ alignItems: "center", flexDirection: "row", flexShrink: 1, gap: spacing.xs }}
            >
              <ColorCalendarIcon size={20} />
              <Text numberOfLines={1} style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.display, fontSize: 15 }}>
                {shownNight ? `${nightLabel(shownNight)}${isTonight ? ", Tonight" : ""}` : " "}
              </Text>
              <ChevronDown color={colors.muted} size={15} strokeWidth={2.4} />
            </AnimatedPressable>
            <RoundIconButton disabled={isTonight || !shownNight} icon={ChevronRight} label="Later night" onPress={() => shownNight && setNight(shiftDay(shownNight, 1))} />
          </View>
          {roll?.enabled && roll.windowStartMinute != null && roll.windowEndMinute != null ? (
            <View style={{ alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.neutralSoft, borderRadius: 999, flexDirection: "row", gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
              <Clock color={colors.inkSoft} size={13} strokeWidth={2.4} />
              <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12 }}>
                {`${minutesLabel(roll.windowStartMinute)} - ${minutesLabel(roll.windowEndMinute)}`}
              </Text>
            </View>
          ) : null}
        </View>

        {roll?.enabled ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <MetricTile icon={ActiveTenancyArt} iconPlacement="side" iconTone="ink" label="Present" value={String(roll.counts.present)} />
              <MetricTile icon={OnNoticeTenancyArt} iconPlacement="side" iconTone="ink" label="Staying out" value={String(roll.counts.away)} />
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <MetricTile icon={NotMarkedArt} iconPlacement="side" iconTone="ink" label="Not marked" value={String(roll.counts.notMarked)} />
              <MetricTile icon={AbsentArt} iconPlacement="side" iconTone="ink" label="Absent" value={String(roll.counts.absent)} />
            </View>
          </View>
        ) : <View />}

        {roll?.enabled ? (
          <View style={{ paddingBottom: spacing.xs, paddingTop: spacing.xs }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <SearchField onChangeText={setSearch} placeholder="Search name or room" value={search} />
              </View>
              <View collapsable={false} ref={filterMenu.ref}>
                <AnimatedPressable
                  accessibilityLabel={`Show: ${chosenFilter.label}`}
                  accessibilityRole="button"
                  onPress={filterMenu.open}
                  style={{ alignItems: "center", backgroundColor: colors.surface, borderColor: `${colors.ink}40`, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 4, height: 36, paddingLeft: spacing.md, paddingRight: spacing.sm }}
                >
                  <Text numberOfLines={1} style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 12.5, maxWidth: PILL_CHOICE_MAX_WIDTH }}>
                    {pillChoice(chosenFilter.label)}
                  </Text>
                  <ChevronDown color={colors.ink} size={15} strokeWidth={2.4} />
                </AnimatedPressable>
              </View>
            </View>
          </View>
        ) : <View />}

        {!roll ? (
          <RollCallSkeleton />
        ) : !roll.enabled ? (
          <EmptyState
            action={
              // As wide as its words, white with a blue edge and label (user, 2026-11-15). The shared
              // ActionButton is flex 1 and stretched to the screen's width on a phone.
              <AnimatedPressable
                accessibilityRole="button"
                onPress={() => router.push("/owner-roll-call-settings")}
                style={{ alignItems: "center", alignSelf: "center", backgroundColor: colors.surface, borderColor: colors.primary, borderCurve: "continuous", borderRadius: radii.md, borderWidth: 1, height: 38, justifyContent: "center", paddingHorizontal: spacing.lg }}
              >
                <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 13.5 }}>Set up attendance</Text>
              </AnimatedPressable>
            }
            artworkNode={<RollCallArt size={96} />}
            description="Pick a window and switch it on in attendance settings."
            title="Attendance is off"
          />
        ) : rows.length === 0 ? (
          <EmptyState
            artworkNode={<RollCallArt size={96} />}
            description={search || filter !== "ALL" ? "Try another name, room or filter." : "Tenants of current monthly stays appear here."}
            title={search || filter !== "ALL" ? "No matching tenants" : "Nobody on the roll"}
          />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {rows.map((entry) => (
              <RollCallCard entry={entry} key={entry.tenancyId} onPress={() => setChosen(entry)} viewerId={viewerId} />
            ))}
          </View>
        )}
      </ScreenScrollView>

      {filterMenu.trigger ? (
        // The list opens in place under the pill (user, 2026-11-22): the row no longer pins here.
        <InPageDropdown onClose={filterMenu.close} trigger={filterMenu.trigger} width={180}>
          {FILTERS.map((option) => (
            <AnimatedPressable
              accessibilityRole="button"
              accessibilityState={{ selected: option.value === filter }}
              key={option.value}
              onPress={() => {
                setFilter(option.value);
                filterMenu.close();
              }}
              style={{ backgroundColor: option.value === filter ? colors.surfaceSunken : colors.surface, padding: spacing.md }}
            >
              <Text style={{ color: colors.ink, fontFamily: option.value === filter ? fonts.sansBold : fonts.sansMedium, fontSize: 14 }}>{option.label}</Text>
            </AnimatedPressable>
          ))}
        </InPageDropdown>
      ) : null}

      {chosen ? (
        <SheetShell
          animated
          // The date at the right of the title row, with a calendar (user, 2026-11-23).
          headerRight={shownNight ? (
            <View style={{ alignItems: "center", flexDirection: "row", flexShrink: 0, gap: 4, marginLeft: spacing.xs }}>
              <CalendarDays color={colors.muted} size={15} strokeWidth={2.3} />
              <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 14 }}>{nightLabel(shownNight)}</Text>
            </View>
          ) : null}
          onClose={() => setChosen(null)}
          size="content"
          title={cardName(chosen.tenantName)}
        >
          {/* The tenant's night in one card (user, 2026-11-23): room and who marked, each with its
              mark, split by a hairline, the status as its chip in the header row. */}
          <View style={{ borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, overflow: "hidden" }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 10 }}>
              <Text style={{ color: colors.muted, flex: 1, fontFamily: fonts.sansMedium, fontSize: 13 }}>{isTonight ? "Tonight's status" : "Status"}</Text>
              {/* The status in caps in its own colour, no chip; "Not marked" in sentence case (user, 2026-11-23). */}
              <Text style={{ color: STATE_COLOR(colors)[chosen.state], fontFamily: fonts.sansBold, fontSize: 14, letterSpacing: chosen.state === "NOT_MARKED" ? 0 : 0.6 }}>
                {chosen.state === "NOT_MARKED" ? STATE[chosen.state].label : STATE[chosen.state].label.toUpperCase()}
              </Text>
            </View>
            <View style={{ borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row" }}>
              <MarkFact icon={DoorOpen} label="Room" value={chosen.roomNumber ?? "Not set"} />
              <View style={{ backgroundColor: colors.border, width: 1 }} />
              <MarkFact
                icon={Clock}
                label="Marked at"
                value={chosen.markedAt && chosen.state !== "AWAY_DECLARED" ? rollCallTime(chosen.markedAt) : "-"}
              />
            </View>
            {/* Who marked and how, in a row of its own (user, 2026-11-23): the way's mark, the
                person in bold, how it was done under it. */}
            <MarkedByRow entry={chosen} viewerId={viewerId} />
          </View>

          {/* Gradient buttons in their own colours, the current state greyed out. A night that has
              passed is the record: every button greyed out and nothing changes (user, 2026-11-23). */}
          <View style={{ gap: spacing.sm }}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
              <Info color={colors.muted} size={14} strokeWidth={2.3} />
              <Text style={{ color: colors.muted, flex: 1, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>
                {isTonight ? "Your mark replaces the tenant's own mark." : "A past night's attendance can't be changed."}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <MarkTile current={chosen.state === "PRESENT"} disabled={markState.isLoading} locked={!isTonight} icon={Check} label="Present" onPress={() => void mark(chosen, "PRESENT")} tone="success" />
              <MarkTile current={chosen.state === "ABSENT"} disabled={markState.isLoading} locked={!isTonight} icon={X} label="Absent" onPress={() => void mark(chosen, "ABSENT")} tone="danger" />
            </View>
            {/* Present and Absent side by side, Away on its own row under them (user, 2026-11-23). */}
            <View style={{ flexDirection: "row" }}>
              <MarkTile current={chosen.state === "AWAY"} disabled={markState.isLoading} locked={!isTonight} icon={Moon} label="Away" onPress={() => void mark(chosen, "AWAY")} tone="warning" />
            </View>
            {isTonight && chosen.method === "WARDEN" ? (
              <AnimatedPressable
                accessibilityRole="button"
                disabled={markState.isLoading}
                onPress={() => void mark(chosen, null)}
                style={{ alignItems: "center", alignSelf: "center", flexDirection: "row", gap: 6, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}
              >
                <RotateCcw color={markState.isLoading ? colors.muted : colors.ink} size={15} strokeWidth={2.4} />
                <Text style={{ color: markState.isLoading ? colors.muted : colors.ink, fontFamily: fonts.sansBold, fontSize: 14, textDecorationLine: "underline" }}>Clear warden's mark</Text>
              </AnimatedPressable>
            ) : null}
          </View>
        </SheetShell>
      ) : null}
      {pickingNight && shownNight && roll ? (
        <CalendarPicker
          fitRows
          maximum={roll.tonight}
          onClose={() => setPickingNight(false)}
          onPick={(iso) => setNight(iso)}
          value={shownNight}
        />
      ) : null}
      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
    </View>
  );
}

/** The night loading: the four counts, the search row and tenant cards, as grey shapes of their own size. */
function RollCallSkeleton() {
  const { colors } = useTheme();
  const tile = { backgroundColor: colors.surface, borderColor: colors.border, borderCurve: "continuous" as const, borderRadius: radii.card, borderWidth: 1, flex: 1, flexDirection: "row" as const, gap: spacing.sm, padding: spacing.md };
  return (
    <View accessibilityLabel="Loading attendance" style={{ gap: spacing.md }}>
      {[0, 1].map((row) => (
        <View key={row} style={{ flexDirection: "row", gap: spacing.sm }}>
          {[0, 1].map((cell) => (
            <View key={cell} style={tile}>
              <Skeleton height={36} radius={999} width={36} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton height={11} width="60%" />
                <Skeleton height={20} width="30%" />
              </View>
            </View>
          ))}
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}><Skeleton height={38} radius={999} /></View>
        <Skeleton height={36} radius={999} width={64} />
      </View>
      {[0, 1, 2, 3].map((index) => (
        <View key={index} style={{ ...tile, alignItems: "center", flex: undefined }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton height={15} width="45%" />
            <Skeleton height={11} width="65%" />
          </View>
          <Skeleton height={22} radius={999} width={72} />
        </View>
      ))}
    </View>
  );
}

/** How a night was marked, in one line, with its drawing (user, 2026-11-23). */
function markSource(entry: RollCallEntry, viewerId: string | null): { art: typeof RollCallArt; line: string } {
  if (entry.state === "AWAY_DECLARED") return { art: StayOutArt, line: "Tenant declared a stay out" };
  // Every kind of present shows the phone with the green present button (user, 2026-11-23).
  const presentArt = entry.state === "PRESENT" ? SelfMarkArt : null;
  switch (entry.method) {
    case "WARDEN": {
      const who = markedBy(entry, viewerId) ?? "Property staff";
      return { art: presentArt ?? StaffMarkArt, line: `Marked by ${who === "You" || who === "Property staff" ? who.toLowerCase() : who}` };
    }
    case "WIFI":
      return { art: presentArt ?? WifiMarkArt, line: "Checked in on the property WiFi" };
    case "LOCATION":
      return { art: presentArt ?? LocationPinArt, line: "Checked in by location" };
    case "SELF":
      return { art: presentArt ?? SelfMarkArt, line: "Tenant marked themselves present" };
    default:
      return { art: NotMarkedArt, line: "Not marked yet" };
  }
}

/** Who marked and how: one line under a hairline, its colour drawing first, no label. */
function MarkedByRow({ entry, viewerId }: { entry: RollCallEntry; viewerId: string | null }) {
  const { colors, fonts } = useTheme();
  const { art: Art, line } = markSource(entry, viewerId);
  return (
    <View style={{ alignItems: "center", borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 10 }}>
      <Art size={28} />
      <Text numberOfLines={1} style={{ color: entry.method || entry.state === "AWAY_DECLARED" ? colors.ink : colors.muted, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>
        {line}
      </Text>
    </View>
  );
}

/**
 * A tenant on the roll (user, 2026-11-23): the drawing for how they were marked on the left,
 * the name in bold and the room under it, no status word: the drawing says it (user, 2026-11-23).
 */
function RollCallCard({ entry, onPress, viewerId }: { entry: RollCallEntry; onPress: () => void; viewerId: string | null }) {
  const { colors, fonts } = useTheme();
  const { art: Art } = markSource(entry, viewerId);
  const line = { alignItems: "center" as const, flexDirection: "row" as const, gap: 5 };
  const small = { color: colors.muted, flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 12.5 };
  return (
    <AnimatedPressable
      accessibilityLabel={`${entry.tenantName ?? "Tenant"}, ${STATE[entry.state].label}`}
      accessibilityRole="button"
      onPress={onPress}
      style={{ alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, flexDirection: "row", gap: spacing.sm, paddingLeft: spacing.sm, paddingRight: spacing.xs, paddingVertical: 12, ...cardShadow(colors.shadow) }}
    >
      <Art size={40} />
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
          <Text numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 15 }}>{cardName(entry.tenantName)}</Text>
        </View>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={line}>
            <DoorOpen color={colors.kicker} size={13} strokeWidth={2.2} />
            <Text numberOfLines={1} style={small}>{entry.roomNumber ? `Room ${entry.roomNumber}` : "No room"}</Text>
          </View>
          {/* No time or how on the card (user, 2026-11-23): the sheet holds them. */}
          {entry.state === "AWAY_DECLARED" ? (
            <View style={line}>
              <Moon color={colors.kicker} size={13} strokeWidth={2.2} />
              <Text numberOfLines={1} style={small}>Stay out</Text>
            </View>
          ) : null}
        </View>
      </View>
      <ChevronRight color={colors.muted} size={18} strokeWidth={2.4} />
    </AnimatedPressable>
  );
}

/** One fact in the mark sheet: its mark and label over the value, a time under it when there is one. */
function MarkFact({ icon: Icon, label, sub, value }: { icon: typeof Check; label: string; sub?: string; value: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ flex: 1, gap: 3, minWidth: 0, paddingHorizontal: spacing.md, paddingVertical: 10 }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
        <Icon color={colors.kicker} size={13} strokeWidth={2.2} />
        <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{label}</Text>
      </View>
      <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>{value}</Text>
      {sub ? <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{sub}</Text> : null}
    </View>
  );
}

/**
 * A warden's choice (user, 2026-11-23): a compact one-line button on a gradient in its own
 * colour, white mark and word. The current state, and every button on a past night, fades (user, 2026-11-23).
 */
const MARK_GRADIENT: Record<"danger" | "success" | "warning", [string, string]> = {
  danger: ["#F26B6B", "#D23434"],
  success: ["#2BB673", "#10845A"],
  warning: ["#F6AE3C", "#D97706"],
};

function MarkTile({ current, disabled, icon: Icon, label, locked, onPress, tone }: {
  current: boolean;
  disabled: boolean;
  locked: boolean;
  icon: typeof Check;
  label: string;
  onPress: () => void;
  tone: "danger" | "success" | "warning";
}) {
  const { colors, fonts } = useTheme();
  const off = disabled || current || locked;
  return (
    <AnimatedPressable
      accessibilityLabel={`Mark ${label.toLowerCase()}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, selected: current }}
      disabled={off}
      onPress={onPress}
      style={{ borderCurve: "continuous", borderRadius: 12, flex: 1, opacity: off ? 0.45 : 1, overflow: "hidden" }}
    >
      <LinearGradient
        colors={MARK_GRADIENT[tone]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ alignItems: "center", flexDirection: "row", gap: 6, height: 42, justifyContent: "center", paddingHorizontal: spacing.sm }}
      >
        <Icon color="#FFFFFF" size={16} strokeWidth={2.8} />
        <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 14 }}>{label}</Text>
      </LinearGradient>
    </AnimatedPressable>
  );
}

/** "Sat 15 Nov". */
function nightLabel(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC", weekday: "short" })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(",", "");
}

function shiftDay(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
