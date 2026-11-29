import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { BedSingle, ChevronDown, ImageOff } from "lucide-react-native";
import { BedColorIcon } from "@/components/bed-color-icon";
import { AcIcon, FanIcon } from "@/components/climate-icons";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Lightbox } from "@/components/image-carousel";
import { PickerOptionRow } from "@/components/picker-option-row";
import { SheetShell } from "@/components/sheet-shell";
import { RoomAmenityStrip } from "@/features/property/room-amenity-strip";
import { ROOM_TYPES, type RoomMold, type RoomType } from "@/store/services/property-api";
import { cardShadow, softShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { formatMoneyPaise, humanizeToken } from "../discovery-format";

export function RoomTypeShowcase({ roomTypes }: { roomTypes: RoomMold[] }) {
  const { colors, fonts, type } = useTheme();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<RoomType | null>(null);
  const occupancies = ROOM_TYPES.filter((option) => roomTypes.some((room) => room.sharingType === option));

  if (occupancies.length === 0) {
    return (
      <View
        style={{
          alignItems: "center",
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderCurve: "continuous",
          borderRadius: radii.card,
          borderWidth: 1,
          gap: spacing.xs,
          padding: spacing.xl,
          ...cardShadow(colors.shadow),
        }}
      >
        <ImageOff color={colors.kicker} size={28} strokeWidth={1.7} />
        <Text style={{ color: colors.text, fontFamily: fonts.sansBold, fontSize: 16 }}>
          Room types not listed yet
        </Text>
        <Text style={[type.description, { color: colors.muted, textAlign: "center" }]}>
          Ask the property about available rooms using the enquiry above.
        </Text>
      </View>
    );
  }

  const shown = chosen && occupancies.includes(chosen) ? chosen : occupancies[0];
  const variants = roomTypes
    .filter((room) => room.sharingType === shown)
    .sort((left, right) =>
      left.conditioning === right.conditioning
        ? left.bedCount - right.bedCount
        : left.conditioning === "AC"
          ? -1
          : 1,
    );

  // The dropdown and the cards under it are one card, so only this one lifts (user, 2026-11-03).
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      {/* The sharing type, picked from a bottom-up list (user, 2026-11-28: redesigned card). */}
      <AnimatedPressable
        accessibilityLabel={`Room type: ${humanizeToken(shown)} sharing. Choose another`}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{
          alignItems: "center",
          backgroundColor: colors.surface,
          borderColor: colors.borderStrong,
          borderCurve: "continuous",
          borderRadius: 14,
          borderWidth: 1.5,
          flexDirection: "row",
          gap: spacing.sm + 2,
          minHeight: 60,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: spacing.sm,
        }}
      >
        {/* The app's coloured bed, not an outlined glyph (user, 2026-11-28). */}
        <BedColorIcon size={38} />
        <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontFamily: fonts.display, fontSize: 16 }}>
            {humanizeToken(shown)} sharing
          </Text>
          <Text numberOfLines={1} style={[type.caption, { color: colors.muted }]}>
            {variants.length} {variants.length === 1 ? "option" : "options"} · from {formatMoneyPaise(Math.min(...variants.map((room) => room.baseRentPaise)))}
          </Text>
        </View>
        <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderRadius: 999, height: 30, justifyContent: "center", width: 30 }}>
          <ChevronDown color={colors.ink} size={16} strokeWidth={2.2} />
        </View>
      </AnimatedPressable>

      {variants.map((room, index) => (
        <View key={room.id} style={{ gap: spacing.md }}>
          {index > 0 ? <View style={{ backgroundColor: colors.border, height: 1 }} /> : null}
          <RoomVariantCard room={room} />
        </View>
      ))}

      {(["AC", "NON_AC"] as const).map((conditioning) =>
        variants.some((room) => room.conditioning === conditioning) ? null : (
          <MissingVariant conditioning={conditioning} key={conditioning} occupancy={shown} />
        ),
      )}

      {open ? (
        <SheetShell onClose={() => setOpen(false)} size="content" title="Room type">
          <View>
            {occupancies.map((occupancy, index) => {
              const matching = roomTypes.filter((room) => room.sharingType === occupancy);
              const cheapest = Math.min(...matching.map((room) => room.baseRentPaise));
              return (
                <PickerOptionRow
                  first={index === 0}
                  key={occupancy}
                  label={humanizeToken(occupancy)}
                  onPress={() => {
                    setChosen(occupancy);
                    setOpen(false);
                  }}
                  selected={occupancy === shown}
                  subtitle={`${matching.length} ${matching.length === 1 ? "option" : "options"} · from ${formatMoneyPaise(cheapest)}`}
                />
              );
            })}
          </View>
        </SheetShell>
      ) : null}
    </View>
  );
}

function RoomVariantCard({ room }: { room: RoomMold }) {
  const { colors, fonts, type } = useTheme();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const images = room.images.map((image) => image.url).filter(Boolean);
  const ac = room.conditioning === "AC";
  const ConditioningIcon = ac ? AcIcon : FanIcon;
  const roomLabel = `${humanizeToken(room.sharingType)} ${ac ? "AC" : "Non AC"}`;

  return (
    <View style={{ gap: spacing.sm + 2 }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
        {images.length > 0 ? (
          <Pressable
            accessibilityLabel={`Open photos for ${roomLabel}`}
            accessibilityRole="button"
            onPress={() => setLightboxOpen(true)}
            style={{ borderCurve: "continuous", borderRadius: 12, height: 96, overflow: "hidden", width: 96 }}
          >
            <Image resizeMode="cover" source={{ uri: images[0] }} style={{ height: "100%", width: "100%" }} />
            {images.length > 1 ? (
              <View style={{ backgroundColor: "rgba(15,23,42,0.65)", borderRadius: 999, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, position: "absolute", right: 6 }}>
                <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 10 }}>1 / {images.length}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : (
          <View style={{ alignItems: "center", backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: 12, height: 96, justifyContent: "center", width: 96 }}>
            <ImageOff color={colors.kicker} size={24} strokeWidth={1.7} />
            <Text style={[type.caption, { color: colors.muted, fontSize: 11, marginTop: 4, textAlign: "center" }]}>No photo</Text>
          </View>
        )}

        <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
          {/* AC or not, as an outlined pill with its mark. */}
          <View style={{ alignItems: "center", alignSelf: "flex-start", borderColor: colors.borderStrong, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, paddingHorizontal: 9, paddingVertical: 3 }}>
            <ConditioningIcon color={colors.ink} size={14} strokeWidth={2} />
            <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 11.5, letterSpacing: 0.3 }}>{ac ? "AC" : "NON-AC"}</Text>
          </View>
          <View style={{ alignItems: "baseline", flexDirection: "row", flexWrap: "wrap", gap: 3 }}>
            <Text style={{ color: colors.primary, fontFamily: fonts.display, fontSize: 21 }}>{formatMoneyPaise(room.baseRentPaise)}</Text>
            <Text style={[type.caption, { color: colors.muted }]}>/month</Text>
          </View>
          <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
            <BedSingle color={colors.muted} size={15} strokeWidth={2} />
            <Text style={[type.caption, { color: colors.muted, fontFamily: fonts.sansSemiBold }]}>
              {room.bedCount} {room.bedCount === 1 ? "bed" : "beds"} in the room
            </Text>
          </View>
        </View>
      </View>

      {/* The strip the room cards in Rooms & beds use: icons, then +n for the rest (user, 2026-11-03). */}
      <RoomAmenityStrip amenities={room.amenities} custom={room.customAmenities} small tiles />

      {lightboxOpen ? <Lightbox images={images} initialIndex={0} onClose={() => setLightboxOpen(false)} /> : null}
    </View>
  );
}

function MissingVariant({ conditioning }: { conditioning: "AC" | "NON_AC"; occupancy: RoomType }) {
  const { colors, fonts } = useTheme();
  const Variant = conditioning === "AC" ? AcIcon : FanIcon;
  const label = conditioning === "AC" ? "AC" : "Non-AC";

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.kicker,
        borderRadius: radii.card,
        borderStyle: "dotted",
        borderWidth: 1.5,
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
      }}
    >
      <Variant color={colors.kicker} size={30} strokeWidth={1.7} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: colors.text, fontFamily: fonts.sansBold, fontSize: 15 }}>
          No {label} option
        </Text>
      </View>
    </View>
  );
}
