import type { ComponentType, ReactNode } from "react";
import { Text, View } from "react-native";
import { Building2, ChevronRight, CircleCheck, CircleX, Clock, TimerOff, UserRound, type LucideProps } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { BedColorIcon } from "@/components/bed-color-icon";
import { Card } from "@/components/card";
import { cardText, smallerCardText } from "@/components/card-name-row";
import { TenancyHistoryArt } from "@/components/control-art";
import { DigestMoveOutsColorIcon } from "@/components/digest-color-icons";
import { FitText } from "@/components/fit-text";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The parts of an exit or room change request card, shared by the tenant's
 * cards and the owner's (user, 2026-11-21: the owner's cards are the tenant's).
 */

/** The request's mark, its title (what it is, or whose it is), its code and its state. */
export function RequestCardHeader({
  kind,
  referenceCode,
  status,
  title,
}: {
  kind: "EXIT" | "ROOM_CHANGE";
  referenceCode: string;
  status: string;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
      {kind === "EXIT" ? <DigestMoveOutsColorIcon size={36} /> : <BedColorIcon size={36} />}
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: cardText(18) }}>
          {title}
        </FitText>
        <Text style={[smallerCardText(type.caption), { color: colors.kicker, fontWeight: "800" }]}>{referenceCode}</Text>
      </View>
      <RequestStatusChip status={status} />
    </View>
  );
}

/**
 * A request's state (user, 2026-11-11): thicker, bold, sentence case, with a
 * mark of its own, like the stay out chips.
 */
export function RequestStatusChip({ status }: { status: string }) {
  const { colors, fonts } = useTheme();
  const done = status === "APPROVED" || status === "EXECUTED";
  const refused = status === "REJECTED";
  const closed = status === "CANCELLED" || status === "EXPIRED" || status === "WITHDRAWN";
  const tone = done
    ? { fill: colors.jadeSoft, ink: colors.jade, Icon: CircleCheck }
    : refused
      ? { fill: colors.dangerSoft, ink: colors.danger, Icon: CircleX }
      : closed
        ? { fill: colors.surfaceSunken, ink: colors.inkSoft, Icon: TimerOff }
        : { fill: colors.warningSoft, ink: colors.warningText, Icon: Clock };
  return (
    <View style={{ alignItems: "center", backgroundColor: tone.fill, borderRadius: 999, flexDirection: "row", gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3 }}>
      <tone.Icon color={tone.ink} size={12} strokeWidth={2.5} />
      <Text style={{ color: tone.ink, fontFamily: fonts.sansBold, fontSize: 11 }}>{sentenceCase(status)}</Text>
    </View>
  );
}

/** A request's figures in a ruled, bordered row. */
export function RequestFacts({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderColor: colors.border, borderRadius: radii.card, borderWidth: 1, flexDirection: "row", paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
      {children}
    </View>
  );
}

/** Who decided and when, one line. */
export function DecisionLine({ at, by, rejected }: { at: string | null; by: string | null; rejected: boolean }) {
  const { colors, type } = useTheme();
  if (!by || !at) return null;
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
      <UserRound color={colors.muted} size={13} strokeWidth={2.2} />
      <Text numberOfLines={1} style={[type.caption, { color: colors.muted, flex: 1 }]}>
        {rejected ? "Rejected" : "Approved"}: <Text style={{ color: colors.ink, fontWeight: "800" }}>{by}</Text>, {formatRequestDateTime(at)}
      </Text>
    </View>
  );
}

/** Where the request is, under its figures: the name in bold, then the rest. */
export function PlaceLine({
  icon: Icon = Building2,
  name,
  room,
}: {
  icon?: ComponentType<LucideProps>;
  name: string;
  room: string | null;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
      <Icon color={colors.ink} size={13} strokeWidth={2.2} />
      <Text numberOfLines={1} style={[type.caption, { color: colors.ink, flex: 1 }]}>
        <Text style={{ fontWeight: "800" }}>{name}</Text>
        {room ? ` · ${room}` : ""}
      </Text>
    </View>
  );
}

/**
 * The way into a request queue's history (user, 2026-11-21): one compact card,
 * its own drawing, the count under the title, and the whole card opens it.
 */
export function RequestHistoryLinkCard({ count, onPress, title }: { count: number; onPress: () => void; title: string }) {
  const { colors, fonts, type } = useTheme();
  return (
    <AnimatedPressable accessibilityLabel={`${title}, ${count} past request${count === 1 ? "" : "s"}`} accessibilityRole="button" onPress={onPress}>
      <Card style={{ paddingVertical: spacing.sm }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
          <TenancyHistoryArt size={40} />
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: cardText(17) }}>
              {title}
            </FitText>
            <Text style={[type.caption, { color: colors.muted }]}>
              {count} past request{count === 1 ? "" : "s"}
            </Text>
          </View>
          <View style={{ alignItems: "center", backgroundColor: colors.neutralSoft, borderRadius: 999, height: 30, justifyContent: "center", width: 30 }}>
            <ChevronRight color={colors.ink} size={17} strokeWidth={2.3} />
          </View>
        </View>
      </Card>
    </AnimatedPressable>
  );
}

/** "Property's response" once a request has been carried out, "Property's reason" before. */
export function propertyNoteLabel(status: string) {
  return status === "EXECUTED" ? "Property's response" : "Property's reason";
}

export function sentenceCase(value: string) {
  const words = value.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatRequestDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
  }).format(new Date(value));
}
