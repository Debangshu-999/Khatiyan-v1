import { useMemo, useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { CalendarCheck, CalendarDays, Check, ChevronDown, Info, Lock, MapPin, Moon } from "lucide-react-native";
import { AcIcon, FanIcon } from "@/components/climate-icons";

import { AnimatedPressable } from "@/components/animated-pressable";
import { AppTextInput } from "@/components/app-text-input";
import { Card } from "@/components/card";
import { FitText } from "@/components/fit-text";
import { PropertyIcon } from "@/components/property-icon";
import { FactColumn } from "@/features/tenancy/request-form-cards";
import { formatFloor } from "@/features/property/floor";
import type { OwnerProperty, OwnerRoom, RoomConditioning } from "@/store/services/property-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The onboarding wizard's room step, redrawn (user, 2026-11-21): the property as
 * a gradient card, the rooms as tiles under floor chips, and a booking's agreed
 * room and terms as one locked card.
 */

const GRADIENT = ["#3D6BEA", "#5A5CE6", "#7A52DC"] as const;

function rupees(paise: number) {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

/** The property being onboarded into: name, place and its standard deposit, on the app's blue-violet. */
export function OnboardPropertyHero({ property }: { property: OwnerProperty }) {
  const { fonts } = useTheme();
  const location = [property.city, property.state, property.pincode].filter(Boolean).join(", ");
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <LinearGradient colors={GRADIENT} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ gap: spacing.md, padding: spacing.lg }}>
        {/* A light sheen across the top, and the property mark large and faint behind the words. */}
        <LinearGradient
          colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          start={{ x: 0.5, y: 0 }}
          style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
        />
        <View pointerEvents="none" style={{ opacity: 0.16, position: "absolute", right: -6, top: -4 }}>
          <PropertyIcon color="#FFFFFF" size={104} />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={{ color: "rgba(255, 255, 255, 0.75)", fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1 }}>ONBOARDING INTO</Text>
          <FitText numberOfLines={1} style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 21 }}>
            {property.name}
          </FitText>
          {location ? (
            <View style={{ alignItems: "center", flexDirection: "row", gap: 4 }}>
              <MapPin color="rgba(255, 255, 255, 0.85)" size={12} strokeWidth={2.3} />
              <FitText numberOfLines={1} style={{ color: "rgba(255, 255, 255, 0.85)", flex: 1, fontFamily: fonts.sansMedium, fontSize: 12 }}>
                {location}
              </FitText>
            </View>
          ) : null}
        </View>
        <View
          style={{
            alignItems: "center",
            backgroundColor: "rgba(255, 255, 255, 0.16)",
            borderColor: "rgba(255, 255, 255, 0.3)",
            borderRadius: 12,
            borderWidth: 1,
            flexDirection: "row",
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          }}
        >
          {/* A bag of money (user, 2026-11-21). */}
          <MaterialCommunityIcons color="#FFFFFF" name="sack" size={18} />
          <Text style={{ color: "rgba(255, 255, 255, 0.9)", flex: 1, fontFamily: fonts.sansMedium, fontSize: 13 }}>Standard deposit</Text>
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 15 }}>{rupees(property.standardDepositPaise)}</Text>
        </View>
      </LinearGradient>
    </View>
  );
}

/** AC or not, as a small grey tag with its own mark. */
function ConditioningTag({ conditioning }: { conditioning: RoomConditioning | null }) {
  const { colors, fonts } = useTheme();
  if (!conditioning) return null;
  const ac = conditioning === "AC";
  const Icon = ac ? AcIcon : FanIcon;
  return (
    <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderRadius: 999, flexDirection: "row", gap: 3, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Icon color={ac ? "#2F6CD9" : colors.inkSoft} size={11} strokeWidth={2.4} />
      <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 10.5 }}>{ac ? "AC" : "Non-AC"}</Text>
    </View>
  );
}

/**
 * A floor to look at (user, 2026-11-21): a round pill, not the filter bubbles' box,
 * the name alone with no count. Ink when chosen, outlined otherwise. Never shrinks,
 * so the row slides sideways instead of squeezing or wrapping.
 */
function FloorPill({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: active ? colors.ink : colors.surface,
        borderColor: active ? colors.ink : colors.borderStrong,
        borderRadius: 999,
        borderWidth: 1,
        flexShrink: 0,
        justifyContent: "center",
        minHeight: 34,
        paddingHorizontal: spacing.md,
      }}
      tapLockMs={0}
    >
      <Text numberOfLines={1} style={{ color: active ? colors.surface : colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 13 }}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/** One bed icon a bed (user, 2026-11-21): green while free, amber while reserved, grey once taken. */
function BedDots({ capacity, free, reserved }: { capacity: number; free: number; reserved: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}>
      {Array.from({ length: Math.max(0, capacity) }, (_, index) => (
        <MaterialCommunityIcons
          color={index < free ? colors.jade : index < free + reserved ? colors.warning : colors.borderStrong}
          key={index}
          name="bed"
          size={16}
        />
      ))}
    </View>
  );
}

/**
 * Floors as chips with their free counts, the chosen floor's rooms as tiles two
 * across. A tile shows the room, AC or not, its price and a dot a bed; the chosen
 * one wears a blue edge and a tick. Tapping it again lets it go.
 */
export function OnboardRoomGrid({
  availableFrom,
  formatDate,
  onClear,
  onSelect,
  priceOf,
  reservedOf,
  rooms,
  selectedRoomId,
  unavailable,
}: {
  /** Beds held for someone not yet living there: bookings, room changes and unsigned agreements. */
  reservedOf: (room: OwnerRoom) => number;
  availableFrom: (room: OwnerRoom) => string | null;
  formatDate: (iso: string) => string;
  onClear: () => void;
  onSelect: (room: OwnerRoom) => void;
  priceOf: (room: OwnerRoom) => string;
  rooms: OwnerRoom[];
  selectedRoomId: string | null;
  unavailable: (room: OwnerRoom) => boolean;
}) {
  const { colors, fonts } = useTheme();
  const floors = useMemo(() => {
    const grouped = new Map<string, OwnerRoom[]>();
    for (const room of rooms) {
      const key = room.floor?.trim() || "Unassigned";
      grouped.set(key, [...(grouped.get(key) ?? []), room]);
    }
    return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true }));
  }, [rooms]);
  const freeOn = (floorRooms: OwnerRoom[]) => floorRooms.filter((room) => !unavailable(room)).length;
  const selected = rooms.find((room) => room.id === selectedRoomId) ?? null;
  // Opens on the chosen room's floor, else the first floor with something free.
  const [floorChoice, setFloorChoice] = useState<string | null>(null);
  const openFloor = floorChoice
    ?? (selected ? selected.floor?.trim() || "Unassigned" : null)
    ?? floors.find(([, floorRooms]) => freeOn(floorRooms) > 0)?.[0]
    ?? floors[0]?.[0]
    ?? null;
  const floorRooms = floors.find(([floor]) => floor === openFloor)?.[1] ?? [];
  const pairs: OwnerRoom[][] = [];
  for (let at = 0; at < floorRooms.length; at += 2) pairs.push(floorRooms.slice(at, at + 2));

  return (
    <View style={{ gap: spacing.md }}>
      {floors.length > 1 ? (
        <ScrollView
          // One sliding row, never wrapped onto a second line.
          contentContainerStyle={{ alignItems: "center", flexDirection: "row", flexWrap: "nowrap", gap: spacing.sm, paddingRight: spacing.md }}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
        >
          {floors.map(([floor]) => (
            <FloorPill
              active={floor === openFloor}
              key={floor}
              label={floor === "Unassigned" ? floor : formatFloor(floor)}
              onPress={() => setFloorChoice(floor)}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {pairs.map((pair) => (
          <View key={pair[0].id} style={{ flexDirection: "row", gap: spacing.sm }}>
            {pair.map((room) => {
              const chosen = room.id === selectedRoomId;
              const blocked = unavailable(room);
              const from = availableFrom(room);
              const reserved = Math.min(Math.max(reservedOf(room), 0), Math.max(room.capacity - Math.max(room.availableVacancies, 0), 0));
              // With beds reserved, the free count stands alone above "n reserved" (user, 2026-11-21).
              const status = room.availableVacancies > 0
                ? reserved > 0 ? `${room.availableVacancies} free` : `${room.availableVacancies} of ${room.capacity} free`
                : from ? `From ${formatDate(from)}` : "Full";
              return (
                <AnimatedPressable
                  accessibilityLabel={`Room ${room.roomNumber}, ${priceOf(room)}, ${status}${reserved > 0 ? `, ${reserved} reserved` : ""}`}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: blocked, selected: chosen }}
                  disabled={blocked}
                  key={room.id}
                  onPress={() => (chosen ? onClear() : onSelect(room))}
                  style={{
                    backgroundColor: blocked ? colors.surfaceSunken : colors.surface,
                    // Green when chosen (user, 2026-11-21).
                    borderColor: chosen ? colors.jade : colors.borderStrong,
                    borderCurve: "continuous",
                    borderRadius: 14,
                    borderWidth: chosen ? 2 : 1,
                    flex: 1,
                    gap: 6,
                    opacity: blocked ? 0.55 : 1,
                    padding: chosen ? spacing.md - 1 : spacing.md,
                  }}
                >
                  <View style={{ alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" }}>
                    <View>
                      <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 0.8 }}>ROOM</Text>
                      <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
                        {room.roomNumber}
                      </FitText>
                    </View>
                    {/* The AC tag stays when chosen: the green edge alone says it is the one (user, 2026-11-21). */}
                    <ConditioningTag conditioning={room.conditioning} />
                  </View>
                  <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13 }}>
                    {priceOf(room)}
                  </FitText>
                  <BedDots capacity={room.capacity} free={Math.max(room.availableVacancies, 0)} reserved={reserved} />
                  {/* Reserved beds in amber, beside the free count or "Full" (user, 2026-11-21). */}
                  <Text numberOfLines={1} style={{ color: room.availableVacancies > 0 ? colors.jade : from ? colors.primary : colors.kicker, fontFamily: fonts.sansBold, fontSize: 11 }}>
                    {status}
                    {reserved > 0 ? (
                      // "Full · 1 reserved": a dot between when no bed is free (user, 2026-11-21).
                      <Text style={{ color: colors.warningText }}>{`${room.availableVacancies > 0 ? "  " : " · "}${reserved} reserved`}</Text>
                    ) : null}
                  </Text>
                </AnimatedPressable>
              );
            })}
            {/* An odd room out keeps its tile half wide. */}
            {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A booking's room and terms, agreed already and not changed here (user,
 * 2026-11-21): the booked room as a tile, the money and the day on one ruled
 * row, a lock that says why none of it opens.
 */
export function BookingTermsCard({
  capacity,
  conditioning,
  depositPaise,
  floor,
  referenceCode,
  rentPaise,
  roomNumber,
  startDate,
}: {
  capacity: number | null;
  conditioning: RoomConditioning | null;
  depositPaise: number | null;
  floor: string | null;
  referenceCode: string | null;
  rentPaise: number | null;
  roomNumber: string | null;
  startDate: string;
}) {
  const { colors, fonts } = useTheme();
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <View style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, height: 34, justifyContent: "center", width: 34 }}>
            <Lock color={colors.inkSoft} size={16} strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Agreed in the booking</Text>
            {referenceCode ? (
              <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 11.5 }}>{referenceCode}</Text>
            ) : null}
          </View>
        </View>

        {/* The booked room, a tile like the picker's, greyed: it is fixed. */}
        <View
          style={{
            alignItems: "center",
            backgroundColor: colors.surfaceSunken,
            borderColor: colors.border,
            borderCurve: "continuous",
            borderRadius: 14,
            borderWidth: 1,
            flexDirection: "row",
            gap: spacing.md,
            padding: spacing.md,
          }}
        >
          <View>
            <Text style={{ color: colors.kicker, fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 0.8 }}>ROOM</Text>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 22 }}>{roomNumber ?? "-"}</Text>
          </View>
          <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
            <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {floor ? <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12 }}>{formatFloor(floor)}</Text> : null}
              <ConditioningTag conditioning={conditioning} />
            </View>
            {capacity ? (
              <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>
                {capacity} {capacity === 1 ? "bed" : "beds"} in the room
              </Text>
            ) : null}
          </View>
          <Lock color={colors.kicker} size={15} strokeWidth={2.3} />
        </View>

        <View style={{ borderColor: colors.border, borderRadius: radii.card, borderWidth: 1, flexDirection: "row", paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <FactColumn label="Rent / month" value={rentPaise != null ? rupees(rentPaise) : "-"} />
          <FactColumn divided label="Deposit" value={depositPaise != null ? rupees(depositPaise) : "-"} />
          <FactColumn divided label="Starts" value={startDate} />
        </View>

        <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.xs }}>
          <Info color={colors.kicker} size={14} strokeWidth={2.2} style={{ marginTop: 1 }} />
          <Text style={{ color: colors.muted, flex: 1, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17 }}>
            The stay starts today, the day they move in. The room changes only from the booking&apos;s card, when the booked bed is not free.
          </Text>
        </View>
      </View>
    </Card>
  );
}

// ---------- The terms under a chosen room (user, 2026-11-21) ----------

/** A dotted rule across the page: drawn as dots, since Android draws a one-sided dotted border solid. */
export function DottedRule() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 5, height: 3, overflow: "hidden" }}>
      {Array.from({ length: 90 }, (_, index) => (
        <View key={index} style={{ backgroundColor: colors.borderStrong, borderRadius: 999, height: 3, width: 3 }} />
      ))}
    </View>
  );
}

/** The chosen room's terms on a soft blue-to-violet ground, under a dotted rule. */
export function TermsPanel({ children }: { children: ReactNode }) {
  const { isDark } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <DottedRule />
      <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
        <LinearGradient
          colors={isDark ? ["#1A2244", "#241B3F"] : ["#EAF0FF", "#F4ECFF"]}
          end={{ x: 1, y: 1 }}
          start={{ x: 0, y: 0 }}
          style={{ borderColor: isDark ? "#2E3763" : "#DCE3FA", borderCurve: "continuous", borderRadius: radii.card, borderWidth: 1, gap: spacing.sm, padding: spacing.md }}
        >
          {/* No heading over the fields (user, 2026-11-21): they name themselves. */}
          {children}
        </LinearGradient>
      </View>
    </View>
  );
}

/** A term's own field: its mark in a tinted disc, its label, then what it takes. */
function TermShell({ children, error, label, mark, onPress, required, tint }: {
  children: ReactNode;
  error?: string;
  label: string;
  mark: ReactNode;
  /** A field that opens something (a calendar) rather than taking typing. */
  onPress?: () => void;
  required?: boolean;
  tint: string;
}) {
  const { colors, fonts } = useTheme();
  // A real input box under the label (user, 2026-11-21: the values sat loose in the card
  // and did not read as fields): bordered, raised, the field's mark leading inside it.
  const well = {
    alignItems: "center" as const,
    backgroundColor: colors.surfaceRaised,
    borderColor: error ? colors.danger : colors.borderStrong,
    borderCurve: "continuous" as const,
    borderRadius: 12,
    borderWidth: error ? 1.5 : 1,
    flexDirection: "row" as const,
    gap: spacing.sm,
    minHeight: 50,
    paddingLeft: 6,
    paddingRight: spacing.md,
  };
  const inner = (
    <>
      <View style={{ alignItems: "center", backgroundColor: `${tint}1A`, borderRadius: 9, height: 36, justifyContent: "center", width: 36 }}>
        {mark}
      </View>
      {children}
    </>
  );
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: error ? colors.danger : colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 12.5 }}>
        {label}
        {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
      </Text>
      {onPress ? (
        <AnimatedPressable accessibilityLabel={label} accessibilityRole="button" onPress={onPress} style={well}>{inner}</AnimatedPressable>
      ) : (
        <View style={well}>{inner}</View>
      )}
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.sansMedium, fontSize: 12, paddingLeft: 4 }}>{error}</Text> : null}
    </View>
  );
}

const TINTS = { deposit: "#7C3AED", rent: "#2F6CD9", start: "#EA580C", end: "#0D9488", rate: "#7C3AED" } as const;

/** Money: a large amount after its rupee sign, and what it is per. */
export function MoneyTermField({ error, kind, label, onChangeText, placeholder, required, suffix, value }: {
  error?: string;
  kind: "rent" | "deposit";
  label: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  required?: boolean;
  suffix?: string;
  value: string;
}) {
  const { colors, fonts } = useTheme();
  const tint = TINTS[kind];
  return (
    <TermShell
      error={error}
      label={label}
      mark={kind === "rent"
        ? <MaterialCommunityIcons color={tint} name="cash-sync" size={23} />
        : <MaterialCommunityIcons color={tint} name="sack" size={22} />}
      required={required}
      tint={tint}
    >
      <View style={{ alignItems: "center", flex: 1, flexDirection: "row", gap: 3 }}>
        <Text style={{ color: value ? colors.ink : colors.kicker, fontFamily: fonts.sansBold, fontSize: 17 }}>₹</Text>
        <AppTextInput
          keyboardType="number-pad"
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.kicker}
          style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: value ? 17 : 14, minHeight: 44, padding: 0 }}
          value={value}
        />
        {suffix ? <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{suffix}</Text> : null}
      </View>
    </TermShell>
  );
}

/** A day: its mark, the date in full, and a chevron that opens the calendar. */
export function DateTermField({ kind = "start", label, onPress, required, value }: {
  kind?: "start" | "end";
  label: string;
  onPress: () => void;
  required?: boolean;
  value: string;
}) {
  const { colors, fonts } = useTheme();
  const tint = TINTS[kind];
  const Icon = kind === "end" ? CalendarCheck : CalendarDays;
  return (
    <TermShell label={label} mark={<Icon color={tint} size={19} strokeWidth={2.2} />} onPress={onPress} required={required} tint={tint}>
      <FitText numberOfLines={1} style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 15.5 }}>{value}</FitText>
      <ChevronDown color={colors.kicker} size={17} strokeWidth={2.4} />
    </TermShell>
  );
}

/** A figure fixed elsewhere (a daily rate), shown in the same shape but not typed into. */
export function FixedTermField({ label, missing, value }: { label: string; missing?: boolean; value: string }) {
  const { colors, fonts } = useTheme();
  const tint = TINTS.rate;
  return (
    <TermShell label={label} mark={<Moon color={tint} size={19} strokeWidth={2.3} />} tint={tint}>
      <Text style={{ color: missing ? colors.danger : colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: missing ? 13 : 16 }}>{value}</Text>
    </TermShell>
  );
}
