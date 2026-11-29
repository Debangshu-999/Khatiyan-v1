import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { CalendarDays, Gauge, IndianRupee, Lock, Moon, PieChart, Receipt, UsersRound, Zap } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { HorizontalCardCarousel } from "@/components/horizontal-card-carousel";
import { InfoGrid } from "@/components/info-grid";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { SheetShell } from "@/components/sheet-shell";
import { GhostBlock, GhostPill, GhostText, SkeletonBoundary, useIsSkeleton } from "@/components/skeletons/boundary";
import { Skeleton } from "@/components/skeletons/primitives";
import { SectionWithDropdown, type FilterOption } from "@/components/filtered-queue";
import { useToast } from "@/components/toast";
import { Lightbox } from "@/components/image-carousel";
import { ElectricityHowItWorks } from "@/features/billing/electricity-how-it-works";
import { money, rupees, SheetPoints, shortDate, trimUnits, UnitsSheet } from "@/features/billing/electricity-units-sheet";
import { istToday } from "@/features/analytics/period";
import { BookingDateField } from "@/features/booking/booking-date-field";
import { errorMessage } from "@/features/forms/server-error";
import { ElectricityArt, FixedElectricityArt } from "@/features/owner/home-tool-art";
import { NoticeArt } from "@/features/owner/workspace-module-icons";
import { ActionButton, ConfirmDialog, FormInput } from "@/features/owner/owner-ui";
import { cardName } from "@/lib/person-name";
import { useAppSelector } from "@/store/hooks";
import {
  useDiscardElectricityDraftMutation,
  useGetElectricityQuery,
  useGetFixedElectricityChargesQuery,
  useGetRoomElectricityHistoryQuery,
  useUpdateElectricitySettingsMutation,
  type ElectricityEntry,
  type ElectricityMode,
  type ElectricityRoom,
  type ElectricitySettings,
  type ElectricityShare,
} from "@/store/services/electricity-api";
import { cardShadow } from "@/theme/shadows";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Electricity (P1.6.d, user 2026-11-22; spec 2026-11-22-electricity-billing-design.md).
 * A property bills by each room's units or by a fixed charge, never both. Off,
 * the screen shows how it works as an animated diagram, and says to use it only
 * without a private prepaid meter service. Per room, each room is a card: ready
 * to bill, a draft going live in 24 hours, or billed until its next date.
 */
export default function OwnerElectricityScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const propertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId) ?? "";
  const query = useGetElectricityQuery(propertyId, { skip: !propertyId });
  const [updateSettings, settingsState] = useUpdateElectricitySettingsMutation();
  const [discard] = useDiscardElectricityDraftMutation();
  const [switching, setSwitching] = useState<ElectricityMode | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [fixedOpen, setFixedOpen] = useState(false);
  const [entering, setEntering] = useState<ElectricityRoom | null>(null);
  const [historyRoom, setHistoryRoom] = useState<ElectricityRoom | null>(null);
  const [discarding, setDiscarding] = useState<ElectricityRoom | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const loadFailed = loadFailure(query);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  const overview = query.data;
  const settings = overview?.settings;
  const mode = settings?.mode ?? "OFF";

  async function turnTo(next: ElectricityMode) {
    try {
      await updateSettings({ mode: next, propertyId }).unwrap();
      toast.success("Electricity billing is off");
      setSwitching(null);
    } catch (caught) {
      setSwitching(null);
      setRefusal(errorMessage(caught));
    }
  }

  function choose(next: ElectricityMode) {
    if (next === mode) return;
    if (next === "FIXED") {
      setFixedOpen(true);
      return;
    }
    // Per room asks for the day billing starts from (user, 2026-11-23).
    if (next === "UNITS") {
      setStartOpen(true);
      return;
    }
    setSwitching(next);
  }

  return (
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      <ScreenScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl, paddingTop: spacing.xxs }} safeAreaEdges={["top", "bottom"]}>
        <ScreenHeader italicTail="billing." subtitle="Bill each room's units, or a fixed charge." title="Electricity" />

        {query.isLoading || !settings ? (
          <SkeletonBoundary>
            <View style={{ gap: spacing.md }}>
              <ModeCard mode="UNITS" onChoose={() => undefined} />
              <RoomCard now={now} onDiscard={() => undefined} onEdit={() => undefined} onHistory={() => undefined} room={GHOST_ROOM} />
            </View>
          </SkeletonBoundary>
        ) : (
          <>
            <ModeCard
              mode={mode}
              onChangeStart={() => setStartOpen(true)}
              onChoose={choose}
              startLocked={settings.startLocked}
              startsOn={mode === "UNITS" ? settings.enabledOn : null}
            />
            {mode === "OFF" ? (
              <>
                <PrivateMeterNote />
                <ElectricityHowItWorks />
              </>
            ) : mode === "FIXED" ? (
              <FixedSection onEdit={() => setFixedOpen(true)} propertyId={propertyId} settings={settings} />
            ) : (
              <UnitsSection
                now={now}
                onDiscard={setDiscarding}
                onEnter={setEntering}
                onHistory={setHistoryRoom}
                rooms={overview?.rooms ?? []}
              />
            )}
          </>
        )}
      </ScreenScrollView>

      {switching === "OFF" ? (
        <ConfirmDialog
          confirmLabel="Turn off"
          destructive
          message="Bills already sent stay as they are. No new electricity bills are made."
          onCancel={() => setSwitching(null)}
          onConfirm={() => void turnTo("OFF")}
          title="Turn electricity billing off?"
        />
      ) : null}
      {startOpen && settings ? (
        <BillingStartSheet
          changing={mode === "UNITS"}
          initial={mode === "UNITS" ? settings.enabledOn : null}
          onClose={() => setStartOpen(false)}
          onSave={async (startsOn) => {
            try {
              await updateSettings({ mode: "UNITS", propertyId, startsOn }).unwrap();
              toast.success(mode === "UNITS" ? "Start date changed" : `Per room billing starts from ${shortDate(startsOn)}`);
              setStartOpen(false);
            } catch (caught) {
              setRefusal(errorMessage(caught));
            }
          }}
          saving={settingsState.isLoading}
        />
      ) : null}
      {fixedOpen && settings ? (
        <FixedSheet
          onClose={() => setFixedOpen(false)}
          onSave={async (amountPaise, billDay) => {
            try {
              await updateSettings({ fixedAmountPaise: amountPaise, fixedBillDay: billDay, mode: "FIXED", propertyId }).unwrap();
              toast.success("Fixed charge saved");
              setFixedOpen(false);
            } catch (caught) {
              setRefusal(errorMessage(caught));
            }
          }}
          saving={settingsState.isLoading}
          settings={settings}
        />
      ) : null}
      {entering ? <UnitsSheet onClose={() => setEntering(null)} propertyId={propertyId} room={entering} /> : null}
      {historyRoom ? <HistorySheet onClose={() => setHistoryRoom(null)} propertyId={propertyId} room={historyRoom} /> : null}
      {discarding?.draft ? (
        <ConfirmDialog
          confirmLabel="Discard"
          destructive
          message="The units and photos are removed. You can enter them again."
          onCancel={() => setDiscarding(null)}
          onConfirm={async () => {
            const entry = discarding.draft;
            setDiscarding(null);
            if (!entry) return;
            try {
              await discard({ entryId: entry.id, propertyId }).unwrap();
              toast.success(`Room ${discarding.roomNumber} draft discarded`);
            } catch (caught) {
              setRefusal(errorMessage(caught));
            }
          }}
          title={`Discard Room ${discarding.roomNumber} draft?`}
        />
      ) : null}
      {refusal ? <AlertModal message={refusal} onClose={() => setRefusal(null)} /> : null}
    </View>
  );
}

// ---------- Mode ----------

const MODES: { line: string; mode: ElectricityMode; title: string }[] = [
  { line: "Not billed", mode: "OFF", title: "Off" },
  { line: "Units × rate", mode: "UNITS", title: "Per room" },
  { line: "Set amount", mode: "FIXED", title: "Fixed" },
];

/** How the property bills electricity: three choices, one at a time. */
function ModeCard({ mode, onChangeStart, onChoose, startLocked = false, startsOn = null }: {
  mode: ElectricityMode;
  onChangeStart?: () => void;
  onChoose: (mode: ElectricityMode) => void;
  /** Once the first bill goes out the start day is fixed: no Change (user, 2026-11-26). */
  startLocked?: boolean;
  /** Per room's start day, shown under the choices with a Change (user, 2026-11-23). */
  startsOn?: string | null;
}) {
  const { colors, fonts } = useTheme();
  const skeleton = useIsSkeleton();
  // Compact, on a solid warm fill (user, 2026-11-22): the art and title on one short row, the choices under it.
  const body = (
    <View style={{ gap: 10, paddingHorizontal: spacing.md, paddingVertical: 12 }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: 10 }}>
        {skeleton ? <Skeleton height={30} radius={8} width={30} /> : <ElectricityArt size={30} />}
        <GhostText ghostWidth="40%" style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 15 }}>How you bill</GhostText>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        {MODES.map((choice) => (
          <ModeChoice chosen={choice.mode === mode} key={choice.mode} line={choice.line} onPress={() => onChoose(choice.mode)} title={choice.title} />
        ))}
      </View>
      {startsOn ? (
        <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
          <CalendarDays color={colors.inkSoft} size={14} strokeWidth={2.3} />
          <Text style={{ color: colors.inkSoft, flex: 1, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>
            {`Billing ${startsOn > istToday() ? "starts" : "started"} from `}
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold }}>{shortDate(startsOn)}</Text>
          </Text>
          {startLocked ? (
            <View accessibilityLabel="Start date locked" style={{ alignItems: "center", flexDirection: "row", gap: 4 }}>
              <Lock color={colors.muted} size={13} strokeWidth={2.4} />
              <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 12.5 }}>Locked</Text>
            </View>
          ) : (
            <AnimatedPressable accessibilityRole="button" hitSlop={8} onPress={onChangeStart}>
              <Text style={{ color: colors.primary, fontFamily: fonts.sansBold, fontSize: 12.5 }}>Change</Text>
            </AnimatedPressable>
          )}
        </View>
      ) : null}
    </View>
  );
  return (
    <Card style={{ backgroundColor: skeleton ? colors.surface : "#FFF3C9", gap: 0, overflow: "hidden", padding: 0 }}>
      {body}
    </Card>
  );
}

function ModeChoice({ chosen, line, onPress, title }: { chosen: boolean; line: string; onPress: () => void; title: string }) {
  const { colors, fonts } = useTheme();
  const skeleton = useIsSkeleton();
  if (skeleton) {
    return <View style={{ flex: 1 }}><Skeleton height={46} radius={10} width="100%" /></View>;
  }
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      style={{
        backgroundColor: chosen ? colors.primarySoft : colors.surface,
        borderColor: chosen ? colors.primary : colors.border,
        borderCurve: "continuous",
        borderRadius: 10,
        borderWidth: chosen ? 1.5 : 1,
        flex: 1,
        paddingHorizontal: 10,
        paddingVertical: 6,
      }}
    >
      <Text numberOfLines={1} style={{ color: chosen ? colors.primary : colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>{title}</Text>
      <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 11 }}>{line}</Text>
    </AnimatedPressable>
  );
}

/** "YYYY-MM-DD" moved by whole days. */
function shiftIso(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Per room's start day (user, 2026-11-23): asked when Per room is picked, and again from
 * Change. Up to 60 days back or 90 ahead. A room cannot be billed before it.
 */
function BillingStartSheet({ changing, initial, onClose, onSave, saving }: {
  changing: boolean;
  initial: string | null;
  onClose: () => void;
  onSave: (startsOn: string) => void;
  saving: boolean;
}) {
  const today = istToday();
  const [startsOn, setStartsOn] = useState(initial ?? today);
  return (
    <SheetShell
      footer={<ActionButton disabled={saving} label={saving ? "Saving…" : changing ? "Save start date" : "Turn on per room"} onPress={() => onSave(startsOn)} variant="gradient" />}
      onClose={onClose}
      size="content"
      title="Billing start"
    >
      <BookingDateField hideLabel label="Billing starts from" maximum={shiftIso(today, 90)} minimum={shiftIso(today, -60)} onChange={setStartsOn} value={startsOn} />
      <SheetPoints
        points={[
          "Each room's first bill covers the days from this date.",
          "A date ahead blocks billing until it arrives.",
          "You can change it until the first bill goes out. Then it is locked.",
          // Moved here from the units sheet (user, 2026-11-23).
          "Bills go out 24 hours after you save. Until then you can edit or discard.",
          "Each bill is due in 5 days, with no late fee.",
        ]}
      />
    </SheetShell>
  );
}

/** Only for PGs without private meters (user, 2026-11-22): those bill through their own app. */
function PrivateMeterNote() {
  const { colors, fonts, type } = useTheme();
  return (
    <Card style={{ gap: 0, overflow: "hidden", padding: 0 }}>
      <LinearGradient colors={["#FFF6DD", "#FFFFFF"]} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, padding: spacing.md }}>
        <NoticeArt size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14.5 }}>Only without private meters</Text>
          <Text style={[type.description, { color: colors.inkSoft, fontSize: 12.5, lineHeight: 17 }]}>
            Use only if your property has no prepaid meter service such as Urjavi or Qube. Those bill your tenants in their own app.
          </Text>
        </View>
      </LinearGradient>
    </Card>
  );
}

// ---------- Per room ----------

function UnitsSection({ now, onDiscard, onEnter, onHistory, rooms }: {
  now: number;
  onDiscard: (room: ElectricityRoom) => void;
  onEnter: (room: ElectricityRoom) => void;
  onHistory: (room: ElectricityRoom) => void;
  rooms: ElectricityRoom[];
}) {
  const { colors, fonts } = useTheme();
  const ready = rooms.filter((room) => room.canBillNow).length;
  const drafts = rooms.filter((room) => room.draft).length;
  // A floor at a time, from the dropdown beside the heading (user, 2026-11-22). Rooms with no floor sit under "No floor".
  const [floor, setFloor] = useState<string>(ALL_FLOORS);
  const floors = Array.from(new Set(rooms.map((room) => room.floor ?? NO_FLOOR)))
    .sort((a, b) => (a === NO_FLOOR ? 1 : b === NO_FLOOR ? -1 : a.localeCompare(b, undefined, { numeric: true })));
  const floorOptions: FilterOption<string>[] = [
    { count: rooms.length, label: "All floors", value: ALL_FLOORS },
    ...floors.map((value) => ({
      count: rooms.filter((room) => (room.floor ?? NO_FLOOR) === value).length,
      label: value === NO_FLOOR ? "No floor" : `Floor ${value}`,
      value,
    })),
  ];
  const chosenFloor = floorOptions.some((option) => option.value === floor) ? floor : ALL_FLOORS;
  const shown = chosenFloor === ALL_FLOORS ? rooms : rooms.filter((room) => (room.floor ?? NO_FLOOR) === chosenFloor);
  return (
    <>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <CountTile label="Ready to bill" tone={ready > 0 ? colors.jade : colors.ink} value={ready} />
        <CountTile label="Drafts" tone={drafts > 0 ? colors.primary : colors.ink} value={drafts} />
        <CountTile label="Rooms" tone={colors.ink} value={rooms.length} />
      </View>
      <SectionWithDropdown<string>
        header={(controls) => (
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
            <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.display, fontSize: 20 }}>
              Room<Text style={{ color: colors.accent }}> meters</Text>
            </Text>
            {controls}
          </View>
        )}
        onChange={setFloor}
        options={floorOptions}
        purpose="Floor"
        title="Room meters"
        value={chosenFloor}
      >
        {shown.map((room) => (
          <RoomCard
            key={room.roomId}
            now={now}
            onDiscard={() => onDiscard(room)}
            onEdit={() => onEnter(room)}
            onHistory={() => onHistory(room)}
            room={room}
          />
        ))}
      </SectionWithDropdown>
    </>
  );
}

const ALL_FLOORS = "__all";
const NO_FLOOR = "__none";

type ChipTone = "neutral" | "primary" | "success";

/** A room's state: a tinted chip in sentence case, bold, with an icon when it has one. */
function RoomStateChip({ icon: Icon, label, tone }: { icon?: typeof CalendarDays; label: string; tone: ChipTone }) {
  const { colors, fonts } = useTheme();
  const tones = {
    neutral: { fill: colors.neutralSoft, ink: colors.neutralText },
    primary: { fill: colors.primarySoft, ink: colors.primaryDeep },
    success: { fill: colors.successSoft, ink: colors.successText },
  };
  const { fill, ink } = tones[tone];
  return (
    // Compact (user, 2026-11-26): "Next: 21 Dec" fits beside the room's name.
    <View style={{ alignItems: "center", backgroundColor: fill, borderRadius: 999, flexDirection: "row", gap: 3, paddingHorizontal: 8, paddingVertical: 3 }}>
      {Icon ? <Icon color={ink} size={11} strokeWidth={2.4} /> : null}
      <Text numberOfLines={1} style={{ color: ink, fontFamily: fonts.sansBold, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function CountTile({ label, tone, value }: { label: string; tone: string; value: number }) {
  const { colors, fonts } = useTheme();
  return (
    <Card style={{ flex: 1, gap: 2, paddingVertical: spacing.sm }}>
      <Text style={{ color: tone, fontFamily: fonts.display, fontSize: 22 }}>{value}</Text>
      <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{label}</Text>
    </Card>
  );
}

/** One room's meter: its state chip, the last or drafted figures, and what can be done now. */
function RoomCard({ now, onDiscard, onEdit, onHistory, room }: {
  now: number;
  onDiscard: () => void;
  onEdit: () => void;
  onHistory: () => void;
  room: ElectricityRoom;
}) {
  const { colors, fonts } = useTheme();
  const entry = room.draft ?? room.lastIssued;
  const chip: { icon?: typeof CalendarDays; label: string; tone: ChipTone } = room.draft
    ? { label: liveIn(room.draft.goesLiveAt, now), tone: "primary" }
    : room.canBillNow
      ? { label: "Ready to bill", tone: "success" }
      : room.canBillFrom
        ? { icon: CalendarDays, label: `Next: ${shortDate(room.canBillFrom)}`, tone: "neutral" }
        : { label: "Not billed", tone: "neutral" };
  const subtitle = [room.floor ? `Floor ${room.floor}` : null, `${room.tenants} ${room.tenants === 1 ? "tenant" : "tenants"}`].filter(Boolean).join(" · ");

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <ArtBox><ElectricityArt centred size={34} /></ArtBox>
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <GhostText fit={false} ghostWidth="40%" numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>{`Room ${room.roomNumber}`}</GhostText>
            <GhostText fit={false} ghostWidth="55%" numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{subtitle}</GhostText>
          </View>
          <GhostPill width={96}>
            {/* Sentence case and bold (user, 2026-11-22), the date with a calendar. */}
            <RoomStateChip icon={chip.icon} label={chip.label} tone={chip.tone} />
          </GhostPill>
        </View>
        <View style={{ borderColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
          <InfoGrid
            cells={entry ? [
              { icon: CalendarDays, label: room.draft ? "Period" : "Last bill", value: room.draft ? `${shortDate(entry.periodStart)} to ${shortDate(entry.periodEnd)}` : shortDate(entry.periodEnd) },
              { icon: Gauge, label: "Units", value: `${trimUnits(entry.units)} at ${money(entry.ratePaise)}` },
              { icon: IndianRupee, label: "Total", value: money(entry.totalPaise) },
            ] : [
              { icon: CalendarDays, label: "Period from", value: room.periodStart ? shortDate(room.periodStart) : "-" },
              { icon: Gauge, label: "Units", value: "Not entered" },
              { icon: UsersRound, label: "Tenants", value: String(room.tenants) },
            ]}
            columns={3}
          />
        </View>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {room.draft ? (
            <>
              <CardButton label="Discard" onPress={onDiscard} variant="neutral" />
              <CardButton label="Edit draft" onPress={onEdit} variant="gradient" />
            </>
          ) : (
            <>
              <CardButton disabled={!room.lastIssued} label="History" onPress={onHistory} variant="outline" />
              <CardButton disabled={!room.canBillNow} label="Enter units" onPress={onEdit} variant="gradient" />
            </>
          )}
        </View>
      </View>
    </Card>
  );
}

function CardButton({ disabled, label, onPress, variant }: { disabled?: boolean; label: string; onPress: () => void; variant: "gradient" | "neutral" | "outline" }) {
  return (
    <View style={{ flex: 1 }}>
      <GhostBlock height={44}>
        <View style={{ flexDirection: "row" }}>
          <ActionButton disabled={disabled} label={label} onPress={onPress} variant={variant} />
        </View>
      </GhostBlock>
    </View>
  );
}

/** A colour art in an outlined square, as the other cards carry it. */
function ArtBox({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const skeleton = useIsSkeleton();
  return (
    <View style={{ alignItems: "center", borderColor: colors.border, borderCurve: "continuous", borderRadius: 12, borderWidth: 1, height: 44, justifyContent: "center", width: 44 }}>
      {skeleton ? <Skeleton height={34} radius={8} width={34} /> : children}
    </View>
  );
}

// ---------- History ----------

function HistorySheet({ onClose, propertyId, room }: { onClose: () => void; propertyId: string; room: ElectricityRoom }) {
  const { colors, fonts } = useTheme();
  const query = useGetRoomElectricityHistoryQuery({ propertyId, roomId: room.roomId });
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const [billsOf, setBillsOf] = useState<ElectricityEntry | null>(null);
  const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);
  return (
    <SheetShell closeHidden={billsOf !== null} onClose={onClose} onSheetHeight={setSheetHeight} size={ELECTRICITY_SHEET_SIZE} title={`Room ${room.roomNumber} history`}>
      {(query.data ?? []).map((entry) => (
        <HistoryEntry
          entry={entry}
          key={entry.id}
          onOpenBills={() => setBillsOf(entry)}
          onOpenPhoto={(index) => setLightbox({ images: entry.photoUrls, index })}
        />
      ))}
      {query.data && query.data.length === 0 ? (
        <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 }}>No bills yet.</Text>
      ) : null}
      {lightbox ? <Lightbox images={lightbox.images} initialIndex={lightbox.index} onClose={() => setLightbox(null)} /> : null}
      {billsOf ? <EntryBillsSheet coverHeight={sheetHeight} entry={billsOf} onClose={() => setBillsOf(null)} roomNumber={room.roomNumber} /> : null}
    </SheetShell>
  );
}

// Sized to their content, so neither leaves an empty band at the bottom (user, 2026-11-26).
const ELECTRICITY_SHEET_SIZE = "content" as const;

/** "1 Nov - 23 Nov" (user, 2026-11-26). */
function periodLabel(entry: ElectricityEntry) {
  return `${shortDate(entry.periodStart)} - ${shortDate(entry.periodEnd)}`;
}

/**
 * One billed period: dates, total, units and rate, with the tenants' bills behind
 * View bills (user, 2026-11-26: the rows read as clutter). A Card, so it has the
 * same depth as every other card.
 */
function HistoryEntry({ entry, onOpenBills, onOpenPhoto }: { entry: ElectricityEntry; onOpenBills: () => void; onOpenPhoto: (index: number) => void }) {
  const { colors, fonts } = useTheme();
  const billed = entry.shares.filter((share) => share.billReferenceCode).length;
  const photos = entry.photoUrls.length;
  return (
    <Card style={{ gap: spacing.md, padding: spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <CalendarDays color={colors.muted} size={16} strokeWidth={2.2} />
        <Text numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 14 }}>{periodLabel(entry)}</Text>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{money(entry.totalPaise)}</Text>
      </View>
      <View style={{ borderColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
        <InfoGrid
          cells={[
            { icon: Gauge, label: "Units", value: trimUnits(entry.units) },
            { icon: Zap, label: "Rate", value: money(entry.ratePaise) },
            { icon: Receipt, label: "Bills", value: String(billed) },
          ]}
          columns={3}
        />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {photos > 0 ? (
          <ActionButton label={photos === 1 ? "Meter photo" : `${photos} photos`} onPress={() => onOpenPhoto(0)} variant="outline" />
        ) : null}
        <ActionButton disabled={entry.shares.length === 0} label="View bills" onPress={onOpenBills} variant="gradient" />
      </View>
    </Card>
  );
}

/** A period's tenant bills, one card each, swiped sideways (user, 2026-11-26). */
function EntryBillsSheet({ coverHeight, entry, onClose, roomNumber }: {
  /** The history sheet's height: this one is never shorter, so the history's × never peeks out above it. */
  coverHeight?: number;
  entry: ElectricityEntry;
  onClose: () => void;
  roomNumber: string;
}) {
  const { colors, fonts } = useTheme();
  const allNights = entry.shares.reduce((sum, share) => sum + share.nights, 0);
  return (
    <SheetShell minSheetHeight={coverHeight} onClose={onClose} size={ELECTRICITY_SHEET_SIZE} title={`Room ${roomNumber} bills`}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
        <CalendarDays color={colors.muted} size={15} strokeWidth={2.2} />
        <Text style={{ color: colors.inkSoft, flex: 1, fontFamily: fonts.sansMedium, fontSize: 13 }}>
          {periodLabel(entry)}
        </Text>
      </View>
      <HorizontalCardCarousel
        cards={entry.shares.map((share) => ({
          fill: colors.surface,
          key: share.tenancyId,
          node: <ShareBillCard allNights={allNights} share={share} />,
        }))}
      />
    </SheetShell>
  );
}

function ShareBillCard({ allNights, share }: { allNights: number; share: ElectricityShare }) {
  const { colors, fonts } = useTheme();
  const billed = Boolean(share.billReferenceCode);
  const percent = allNights > 0 ? Math.round((share.nights / allNights) * 100) : 0;
  return (
    // The same depth edges as every card (user, 2026-11-26). The carousel clips each slide, so the edges, not a cast shadow, carry it.
    <View style={{ borderColor: colors.borderStrong, borderCurve: "continuous", borderRadius: 14, borderWidth: 1, flex: 1, gap: spacing.md, padding: spacing.md, ...cardShadow(colors.shadow) }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>{cardName(share.tenantName)}</Text>
          <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>
            {billed ? share.billReferenceCode : "Left before it was billed"}
          </Text>
        </View>
        <RoomStateChip label={billed ? "Billed" : "Not billed"} tone={billed ? "success" : "neutral"} />
      </View>
      <View style={{ borderColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
        <InfoGrid
          cells={[
            { icon: Moon, label: "Nights", value: `${share.nights} of ${allNights}` },
            { icon: PieChart, label: "Share", value: `${percent}%` },
            { icon: IndianRupee, label: "Amount", value: money(share.amountPaise) },
          ]}
          columns={3}
        />
      </View>
    </View>
  );
}

// ---------- Fixed charge ----------

function FixedSection({ onEdit, propertyId, settings }: { onEdit: () => void; propertyId: string; settings: ElectricitySettings }) {
  const { colors, fonts } = useTheme();
  const charges = useGetFixedElectricityChargesQuery(propertyId);
  return (
    <>
      <Card style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <ArtBox><FixedElectricityArt centred size={34} /></ArtBox>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>Fixed charge</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>Each monthly tenant</Text>
          </View>
        </View>
        <View style={{ borderColor: colors.border, borderTopWidth: 1, paddingTop: spacing.sm }}>
          <InfoGrid
            cells={[
              { icon: IndianRupee, label: "Amount", value: settings.fixedAmountPaise ? money(settings.fixedAmountPaise) : "-" },
              { icon: CalendarDays, label: "Bill day", value: settings.fixedBillDay ? ordinal(settings.fixedBillDay) : "-" },
              { icon: Receipt, label: "Next bill", value: settings.nextFixedBillOn ? shortDate(settings.nextFixedBillOn) : "-" },
            ]}
            columns={3}
          />
        </View>
        <View style={{ flexDirection: "row" }}>
          <ActionButton label="Edit fixed charge" onPress={onEdit} variant="outline" />
        </View>
      </Card>
      {(charges.data ?? []).length > 0 ? (
        <>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
            Recent<Text style={{ color: colors.accent }}> bills</Text>
          </Text>
          <Card style={{ gap: spacing.sm }}>
            {(charges.data ?? []).map((charge) => (
              <View key={`${charge.tenancyId}-${charge.periodEnd}`} style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>{cardName(charge.tenantName)}</Text>
                  <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>
                    {`${shortDate(charge.periodStart)} to ${shortDate(charge.periodEnd)} · ${charge.nights} nights`}
                  </Text>
                </View>
                <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13.5 }}>{money(charge.amountPaise)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

function FixedSheet({ onClose, onSave, saving, settings }: {
  onClose: () => void;
  onSave: (amountPaise: number, billDay: number) => void;
  saving: boolean;
  settings: ElectricitySettings;
}) {
  const { colors, fonts, type } = useTheme();
  const [amount, setAmount] = useState(settings.fixedAmountPaise ? rupees(settings.fixedAmountPaise) : "");
  const [day, setDay] = useState(settings.fixedBillDay ? String(settings.fixedBillDay) : "");
  // Field errors under each field (form error rule): shown on save, cleared as that field is edited.
  const [errors, setErrors] = useState<{ amount?: string; day?: string }>({});
  const switchingIn = settings.mode !== "FIXED";
  const blocked = Boolean(errors.amount || errors.day);
  return (
    <SheetShell
      footer={(
        <ActionButton
          disabled={saving || blocked}
          label={saving ? "Saving…" : switchingIn ? "Turn on fixed charge" : "Save"}
          onPress={() => {
            const paise = Math.round(Number(amount) * 100);
            const billDay = Number(day);
            const found = {
              amount: amount.trim() === "" ? "Enter the amount" : paise > 0 ? undefined : "Enter an amount above zero",
              day: day.trim() === "" ? "Enter the bill day" : Number.isInteger(billDay) && billDay >= 1 && billDay <= 28 ? undefined : "Pick a day from 1 to 28",
            };
            setErrors(found);
            if (found.amount || found.day) return;
            onSave(paise, billDay);
          }}
          variant="gradient"
        />
      )}
      onClose={onClose}
      size="content"
      title="Fixed charge"
    >
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <FormInput
            error={errors.amount}
            keyboardType="decimal-pad"
            label="Amount a month"
            onChangeText={(text) => {
              setAmount(text);
              setErrors((current) => ({ ...current, amount: undefined }));
            }}
            placeholder="Enter amount"
            prefix="₹"
            value={amount}
          />
        </View>
        <View style={{ flex: 1 }}>
          <FormInput
            error={errors.day}
            keyboardType="number-pad"
            label="Bill day (1 to 28)"
            maxLength={2}
            onChangeText={(text) => {
              setDay(text);
              setErrors((current) => ({ ...current, day: undefined }));
            }}
            placeholder="Enter day"
            value={day}
          />
        </View>
      </View>
      <SheetPoints
        points={[
          "Every monthly tenant is billed on the bill day.",
          "A tenant who stays part of the month pays only for the nights they spend at the property.",
          "Each bill is due in 5 days, with no late fee.",
        ]}
      />
    </SheetShell>
  );
}

// ---------- Helpers ----------

/** "Live in 23h", minutes in the last hour. */
function liveIn(goesLiveAt: string, now: number) {
  const minutes = Math.floor((new Date(goesLiveAt).getTime() - now) / 60_000);
  if (minutes <= 0) return "Going live";
  if (minutes < 60) return `Live in ${minutes}m`;
  return `Live in ${Math.floor(minutes / 60)}h`;
}


function ordinal(day: number) {
  const tail = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  return `${day}${tail}`;
}

/** Sample data for the ghosted card while the screen loads: never shown as text. */
const GHOST_ROOM: ElectricityRoom = {
  canBillFrom: null,
  canBillNow: true,
  draft: null,
  floor: "1",
  lastIssued: null,
  periodStart: "2026-11-01",
  roomId: "ghost",
  roomNumber: "101",
  tenants: 2,
};

