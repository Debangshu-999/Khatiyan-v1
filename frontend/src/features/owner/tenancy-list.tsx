import { InitialsAvatar } from "@/features/enquiry/enquiry-tags";
import Svg, { Circle } from "react-native-svg";
import { formatIndianPhone } from "@/features/owner/phone-display";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Animated, Image, PanResponder, Text, View } from "react-native";
import { AlertTriangle, BadgeCheck, CalendarDays, CheckCircle2, Clock3, LogOut, Phone, XCircle, type LucideProps } from "lucide-react-native";
import { VerifiedTenantModal } from "@/features/account/verified-tenant-modal";
import { useLazyGetTenantIdentityChecksQuery } from "@/store/services/compliance-api";
import type { VerifiedTenantBadge } from "@/store/services/auth-api";

import { CardNameRow, CardStatus, cardText, smallerCardText } from "@/components/card-name-row";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { ActionButton } from "@/features/owner/owner-ui";
import { tenancyStatusLabel, type TenancySummary } from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

export type OwnerTenancyListTab = "active" | "past";

export function TenancyListTabs({
  activeTab,
  onChange,
}: {
  activeTab: OwnerTenancyListTab;
  onChange: (tab: OwnerTenancyListTab) => void;
}) {
  const { colors, fonts, isDark } = useTheme();
  const tabs: { label: string; value: OwnerTenancyListTab }[] = [
    { label: "Active tenancies", value: "active" },
    { label: "Past tenancies", value: "past" },
  ];

  return (
    <View style={{ backgroundColor: colors.surfaceSunken, borderCurve: "continuous", borderRadius: radii.card, flexDirection: "row", padding: 5 }}>
      {tabs.map((tab) => {
        const selected = activeTab === tab.value;
        return (
          <AnimatedPressable
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            key={tab.value}
            onPress={() => onChange(tab.value)}
            style={{
              alignItems: "center",
              backgroundColor: selected ? colors.surface : "transparent",
              borderColor: selected ? colors.borderStrong : "transparent",
              borderCurve: "continuous",
              borderRadius: 13,
              borderWidth: 1,
              flex: 1,
              justifyContent: "center",
              minHeight: 46,
            }}
          >
            <Text style={{ color: selected ? colors.ink : colors.muted, fontFamily: fonts.sans, fontSize: 14, fontWeight: selected ? "900" : "700" }}>
              {tab.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

/**
 * Who the stay is for: name, the tenancy's code under it (user, 2026-11-01), then
 * the phone. Still opens the profile, for the pending card, which has no View
 * profile button.
 */
function TenantNameButton({
  code,
  name,
  onPress,
  phone,
  tenancyId,
  verified,
}: {
  code: string;
  name: string;
  onPress: () => void;
  phone: string | null;
  tenancyId: string;
  verified: boolean;
}) {
  const { colors, fonts, type } = useTheme();
  const [loadBadge] = useLazyGetTenantIdentityChecksQuery();
  const [badge, setBadge] = useState<VerifiedTenantBadge | null>(null);

  const nameRow = (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 3 }}>
      <FitText
        numberOfLines={1}
        style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: cardText(21), lineHeight: 24 }}
      >
        {cardName(name)}
      </FitText>
      {/* The green badge after a Verified tenant's name (user, 2026-11-28). */}
      {verified ? <BadgeCheck color="#FFFFFF" fill="#4ADE80" size={18} strokeWidth={2.2} /> : null}
    </View>
  );
  const details = (
    <>
      <FitText numberOfLines={1} selectable style={[smallerCardText(type.description), { color: colors.muted }]}>
        {code}
      </FitText>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs }}>
        <Phone color={colors.inkSoft} size={15} strokeWidth={2.1} />
        <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, flexShrink: 1 }]}>
          {phone ? formatIndianPhone(phone) : "Phone unavailable"}
        </FitText>
      </View>
    </>
  );

  if (!verified) {
    return (
      <AnimatedPressable
        accessibilityLabel={`View ${name}'s profile`}
        accessibilityRole="button"
        hitSlop={8}
        onPress={onPress}
        style={{ alignSelf: "flex-start", gap: 2 }}
      >
        {nameRow}
        {details}
      </AnimatedPressable>
    );
  }

  // A Verified tenant: the whole name opens the badge, the lines under it the profile.
  return (
    <View style={{ alignSelf: "flex-start", gap: 2 }}>
      <AnimatedPressable
        accessibilityLabel={`${name}, verified tenant. Open the badge`}
        accessibilityRole="button"
        hitSlop={6}
        onPress={() => {
          void loadBadge(tenancyId, true)
            .unwrap()
            .then((checks) => setBadge(checks.verifiedTenant))
            .catch(() => onPress());
        }}
        style={{ alignSelf: "flex-start" }}
      >
        {nameRow}
      </AnimatedPressable>
      <AnimatedPressable accessibilityLabel={`View ${name}'s profile`} accessibilityRole="button" hitSlop={6} onPress={onPress} style={{ gap: 2 }}>
        {details}
      </AnimatedPressable>
      {badge ? <VerifiedTenantModal badge={badge} maskDob onClose={() => setBadge(null)} /> : null}
    </View>
  );
}

export function ActiveTenancyCard({
  canEndTenancy = true,
  ending = false,
  onEndTenancy,
  onOpen,
  onRemove,
  onProvideAttempts,
  agreementExpiresAt,
  removing = false,
  roomLabel,
  tenancy,
  timingChipOnly = false,
}: {
  ending?: boolean;
  canEndTenancy?: boolean;
  onEndTenancy: () => void;
  onOpen: () => void;
  onRemove?: () => void;
  /**
   * Only for someone who may order checks (TENANCY_CREATE). Absent, the
   * pending card shows no "Provide attempts".
   */
  onProvideAttempts?: () => void;
  /** When the unsigned agreement expires. Shown on a pending card. */
  agreementExpiresAt?: string | null;
  removing?: boolean;
  roomLabel: string | null;
  tenancy: TenancySummary;
  /**
   * One chip saying when the stay ends, in place of the status carousel. For a
   * list that is already about endings, Upcoming exits (user, 2026-10-28).
   */
  timingChipOnly?: boolean;
}) {
  const { colors, type } = useTheme();
  const tenantName = tenancy.tenantName?.trim() || "Unnamed tenant";
  // A booking's stay is not the property's to remove while pending (user, 2026-10-29).
  const removable = canEndTenancy && Boolean(onRemove) && !tenancy.fromBooking;
  const rentAmount = tenancy.billingType === "DAILY"
    ? tenancy.dailyRatePaise ?? tenancy.rentAmountPaise ?? 0
    : tenancy.rentAmountPaise ?? tenancy.dailyRatePaise ?? 0;
  const rentSuffix = tenancy.billingType === "DAILY" ? "/ day" : "/ month";
  const today = todayLocalISO();
  // The server's one checkout date. Picking plannedEndDate only for daily
  // stays left every fixed term with no date here: no End button, no badge.
  const endDate = tenancy.checkoutDate;
  const showEndDate = Boolean(endDate) && !(tenancy.fixedTerm && endDate === tenancy.agreementEndDate);
  // An indefinite stay with an end date shows only that date; with none, the
  // start date (user, 2026-11-27). A fixed term keeps its start date.
  const showStartDate = tenancy.fixedTerm || !showEndDate;
  const canEnd = endDate != null && endDate <= today;
  // A stay past its date shows as Pending exit through its status. Before the
  // nightly sweep reaches it, this badge says the same thing.
  const pastDue = endDate != null && endDate < today && tenancy.status !== "PENDING_EXIT";
  const daysUntilEnd = endDate ? dateOnlyDayNumber(endDate) - dateOnlyDayNumber(today) : null;
  const dueToday = daysUntilEnd === 0;
  const endingSoon = daysUntilEnd != null && daysUntilEnd > 0 && daysUntilEnd <= tenancy.endingSoonLeadDays;
  const awaitingAgreement = tenancy.status === "PENDING_ACCEPTANCE";
  const statusChips: TenancyCardStatusChip[] = [
    ...(pastDue ? [{ key: "past-due", kind: "timing" as const, label: "Past due", tone: "danger" as const }] : []),
    ...(dueToday ? [{ key: "due-today", kind: "timing" as const, label: "Ends today", tone: "warning" as const }] : []),
    ...(endingSoon ? [{ key: "ending-soon", kind: "timing" as const, label: "Ends soon", tone: "warning" as const }] : []),
    { key: `tenancy-${tenancy.status}`, kind: "tenancy" as const, status: tenancy.status },
  ];
  const endsChip: TenancyCardStatusChip | null = daysUntilEnd == null
    ? null
    : daysUntilEnd < 0
      ? { key: "past-due", kind: "timing", label: "Past due", tone: "danger" }
      : {
          key: "ends-in",
          kind: "timing",
          label: daysUntilEnd === 0 ? "Ends today" : `Ends in ${daysUntilEnd} ${daysUntilEnd === 1 ? "day" : "days"}`,
          tone: "warning",
        };
  const shownChips = timingChipOnly && endsChip ? [endsChip] : statusChips;
  // The avatar's broken ring (user, 2026-11-27): red past the checkout date,
  // yellow on notice, blue while active. Nothing for any other state.
  const avatarRing = pastDue || tenancy.status === "PENDING_EXIT"
    ? colors.danger
    : tenancy.status === "ON_NOTICE" || tenancy.status === "ON_PREMATURE_NOTICE"
      ? AMBER_RING
      : tenancy.status === "ACTIVE"
        ? colors.primary
        : null;

  return (
    // The tighter padding the booking cards use, so the top is compact (user, 2026-11-01).
    <Card style={{ borderRadius: radii.card, padding: spacing.md }}>
      <View style={{ gap: spacing.md }}>
        <CardNameRow rowStyle={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm }}>
          <TenantAvatar name={tenancy.tenantName} photoUrl={tenancy.tenantPhotoUrl} ring={avatarRing} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <TenantNameButton
              code={tenancy.referenceCode}
              name={tenantName}
              onPress={onOpen}
              phone={tenancy.tenantPhone}
              tenancyId={tenancy.id}
              verified={tenancy.tenantVerified === true}
            />
          </View>
          <CardStatus><TenancyStatusCarousel chips={shownChips} /></CardStatus>
        </CardNameRow>

        <View style={{ backgroundColor: colors.border, height: 1 }} />

        <View style={{ alignItems: "stretch", flexDirection: "row" }}>
          <TenancyMetric flex={0.75} label="Room" value={roomLabel ?? "Unavailable"} />
          <MetricDivider />
          <TenancyMetric flex={1.3} label="Rent" value={`${formatMoneyPaise(rentAmount)} ${rentSuffix}`} />
          {showStartDate ? (
            <>
              <MetricDivider />
              <TenancyMetric flex={1} label="Start date" value={formatDate(tenancy.startDate)} />
            </>
          ) : null}
          {/* Not a fixed term's own end: the card stays on what changes (user, 2026-11-21).
              A notice or a daily checkout still shows its date. */}
          {showEndDate && endDate ? (
            <>
              <MetricDivider />
              <TenancyMetric flex={1} label="End date" value={formatDate(endDate)} />
            </>
          ) : null}
        </View>
      </View>

      {awaitingAgreement && (removable || onProvideAttempts || agreementExpiresAt) ? (
        <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
          {removable || (onProvideAttempts && !tenancy.idCheckConfirmed) ? (
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {/* A manual ID check settled who they are: nothing to order (user, 2026-11-21). */}
              {onProvideAttempts && !tenancy.idCheckConfirmed ? (
                <ActionButton label="Verification" onPress={onProvideAttempts} variant="soft" />
              ) : null}
              {/* Red fill, white text, for both ways a stay is ended here (user, 2026-10-28). */}
              {removable && onRemove ? (
                <ActionButton
                  disabled={removing}
                  label={removing ? "Removing…" : "Remove"}
                  onPress={onRemove}
                  variant="dangerFilled"
                />
              ) : null}
            </View>
          ) : null}
          {agreementExpiresAt ? (
            // Centred in the space under the buttons (user, 2026-10-28): the row's gap plus this
            // equals the card's own bottom padding, spacing.md.
            <View style={{ alignItems: "center", flexDirection: "row", gap: 5, marginTop: spacing.md - spacing.xs }}>
              <Clock3 color={colors.warningText} size={13} strokeWidth={2.3} />
              <Text style={[smallerCardText(type.caption), { color: colors.warningText }]}>{expiresInLabel(agreementExpiresAt)}</Text>
            </View>
          ) : null}
        </View>
      ) : awaitingAgreement ? null : (
        // View profile alone until the stay can be ended, then End tenancy beside it on the right (user, 2026-11-01).
        <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
          <ActionButton icon={FilledPersonIcon} label="View profile" onPress={onOpen} variant="gradient" />
          {canEndTenancy && canEnd ? (
            <ActionButton
              disabled={ending}
              icon={LogOut}
              label={ending ? "Ending…" : "End tenancy"}
              onPress={onEndTenancy}
              variant="dangerFilled"
            />
          ) : null}
        </View>
      )}
    </Card>
  );
}

export type TenancyCardStatusChip =
  | {
      key: string;
      kind: "tenancy";
      status: TenancySummary["status"];
    }
  | {
      key: string;
      kind: "timing";
      label: string;
      tone: "danger" | "warning";
    };

/**
 * One status at a time, newest first. A horizontal swipe advances through the
 * chips and wraps in both directions, so the last chip always leads back to
 * the first rather than ending at a dead edge.
 */
function TenancyStatusCarousel({ chips }: { chips: TenancyCardStatusChip[] }) {
  const { colors } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const animatingRef = useRef(false);
  const pendingResetRef = useRef(false);
  const signature = chips.map((chip) => chip.key).join("|");
  const slotWidth = 92;
  const slideDistance = slotWidth;

  useEffect(() => {
    setActiveIndex(0);
    translateX.setValue(0);
  }, [signature, translateX]);

  // Reset before the newly selected chip is painted. Doing this in the timing
  // callback left one blank frame between the outgoing and incoming chips.
  useLayoutEffect(() => {
    if (!pendingResetRef.current) {
      return;
    }
    translateX.setValue(0);
    pendingResetRef.current = false;
    animatingRef.current = false;
  }, [activeIndex, translateX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          chips.length > 1 && Math.abs(gesture.dx) > 7 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_, gesture) => {
          if (!animatingRef.current) {
            translateX.setValue(Math.max(-72, Math.min(72, gesture.dx)));
          }
        },
        onPanResponderRelease: (_, gesture) => {
          if (animatingRef.current) {
            return;
          }
          if (Math.abs(gesture.dx) < 24) {
            Animated.spring(translateX, { friction: 8, tension: 90, toValue: 0, useNativeDriver: true }).start();
            return;
          }

          animatingRef.current = true;
          const direction = gesture.dx < 0 ? 1 : -1;
          const exit = direction > 0 ? -slideDistance : slideDistance;
          Animated.timing(translateX, { duration: 150, toValue: exit, useNativeDriver: true }).start(() => {
            pendingResetRef.current = true;
            setActiveIndex((current) => (current + direction + chips.length) % chips.length);
          });
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, { friction: 8, tension: 90, toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [chips.length, slideDistance, translateX],
  );

  const activeChip = chips[activeIndex] ?? chips[0];
  const nextChip = chips[(activeIndex + 1) % chips.length];
  const previousChip = chips[(activeIndex - 1 + chips.length) % chips.length];
  if (!activeChip) {
    return null;
  }
  // Preserve the original chip position and natural width when there is
  // nothing to carousel through.
  if (chips.length === 1) {
    return <TenancyStatusChip chip={activeChip} />;
  }

  return (
    <View
      accessibilityLabel={`Status ${activeIndex + 1} of ${chips.length}`}
      style={{ alignItems: "center", gap: 5, width: slotWidth }}
      {...panResponder.panHandlers}
    >
      <View style={{ height: 28, overflow: "hidden", position: "relative", width: slotWidth }}>
        <Animated.View
          style={{
            alignItems: "center",
            left: 0,
            opacity: translateX.interpolate({
              inputRange: [-slideDistance, 0, slideDistance],
              outputRange: [0, 1, 0],
            }),
            position: "absolute",
            right: 0,
            transform: [{ translateX }],
          }}
        >
          <TenancyStatusChip chip={activeChip} fill />
        </Animated.View>

        {chips.length > 1 ? (
          <>
            <Animated.View
              style={{
                alignItems: "center",
                left: 0,
                opacity: translateX.interpolate({
                  extrapolate: "clamp",
                  inputRange: [-slideDistance, -slideDistance / 2, 0],
                  outputRange: [1, 0.5, 0],
                }),
                position: "absolute",
                right: 0,
                transform: [{ translateX: Animated.add(translateX, slideDistance) }],
              }}
            >
              <TenancyStatusChip chip={nextChip} fill />
            </Animated.View>
            <Animated.View
              style={{
                alignItems: "center",
                left: 0,
                opacity: translateX.interpolate({
                  extrapolate: "clamp",
                  inputRange: [0, slideDistance / 2, slideDistance],
                  outputRange: [0, 0.5, 1],
                }),
                position: "absolute",
                right: 0,
                transform: [{ translateX: Animated.add(translateX, -slideDistance) }],
              }}
            >
              <TenancyStatusChip chip={previousChip} fill />
            </Animated.View>
          </>
        ) : null}
      </View>

      {chips.length > 1 ? (
        <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
          {chips.map((chip, index) => (
            <View
              key={chip.key}
              style={{
                backgroundColor: index === activeIndex ? colors.inkSoft : colors.borderStrong,
                borderRadius: 999,
                height: 6,
                width: 6,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A solid person mark for View profile (user, 2026-11-01): lucide only draws outlines. */
function FilledPersonIcon({ color, size }: LucideProps) {
  return <MaterialCommunityIcons color={color} name="account" size={typeof size === "number" ? size : 18} />;
}

/**
 * The tenant's profile photo, or their initials without one or if it will not
 * load (user, 2026-11-01). With `ring`, a circle in that colour round it, broken
 * into a few arcs with gaps between them (user, 2026-11-27: the tenancy card's
 * state at a glance).
 */
export function TenantAvatar({ name, photoUrl, ring }: { name: string | null; photoUrl: string | null; ring?: string | null }) {
  const [failed, setFailed] = useState(false);
  const face = !photoUrl || failed ? (
    <InitialsAvatar name={name} />
  ) : (
    <Image
      accessibilityIgnoresInvertColors
      onError={() => setFailed(true)}
      resizeMode="cover"
      source={{ uri: photoUrl }}
      style={{ borderRadius: 999, height: 42, width: 42 }}
    />
  );
  if (!ring) {
    return face;
  }
  return (
    <View style={{ alignItems: "center", height: RING_BOX, justifyContent: "center", width: RING_BOX }}>
      {/* In a positioned View: on web an absolute Svg paints over its siblings otherwise. */}
      <View pointerEvents="none" style={{ height: RING_BOX, left: 0, position: "absolute", top: 0, width: RING_BOX }}>
        <Svg height={RING_BOX} width={RING_BOX}>
          <Circle
            cx={RING_BOX / 2}
            cy={RING_BOX / 2}
            fill="none"
            r={RING_RADIUS}
            // One whole circle, not broken arcs (user, 2026-11-28).
            stroke={ring}
            strokeWidth={RING_STROKE}
          />
        </Svg>
      </View>
      {face}
    </View>
  );
}

/** On notice: a clear yellow, bright enough to read as a ring on white. */
const AMBER_RING = "#F5A524";

/** The ring's geometry: 42pt face, a 2pt clear gap, a 2.4pt stroke, one whole circle. */
const RING_STROKE = 2.4;
const RING_RADIUS = 21 + 2 + RING_STROKE / 2;
const RING_BOX = Math.ceil((RING_RADIUS + RING_STROKE / 2) * 2);

export function TenancyStatusChip({ chip, fill = false }: { chip: TenancyCardStatusChip; fill?: boolean }) {
  return chip.kind === "tenancy" ? (
    <TenancyStatusBadge fill={fill} status={chip.status} />
  ) : (
    <TenancyTimingBadge fill={fill} label={chip.label} tone={chip.tone} />
  );
}

/**
 * "Agreement expires in 3 days", counted to the nightly run that removes an
 * unsigned agreement. Days, then hours, then minutes as it gets close. Words,
 * not "3d", and it names what expires (user, 2026-11-21).
 */
function expiresInLabel(expiresAt: string) {
  const remainingMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(remainingMs) || remainingMs <= 60_000) {
    return "Agreement expires soon";
  }
  const unit = (count: number, word: string) => `Agreement expires in ${count} ${word}${count === 1 ? "" : "s"}`;
  const minutes = Math.floor(remainingMs / 60_000);
  if (minutes < 60) {
    return unit(minutes, "minute");
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return unit(hours, "hour");
  }
  return unit(Math.floor(hours / 24), "day");
}

function TenancyStatusBadge({ fill = false, status }: { fill?: boolean; status: TenancySummary["status"] }) {
  const { colors, fonts } = useTheme();
  const display =
    status === "ACTIVE"
      ? { background: colors.primarySoft, color: colors.primaryDeep, icon: CheckCircle2 }
      : status === "PENDING_EXIT"
        ? { background: colors.dangerSoft, color: colors.danger, icon: AlertTriangle }
      : status === "ON_NOTICE" || status === "ON_PREMATURE_NOTICE" || status === "PENDING_ACCEPTANCE" || status === "SCHEDULED"
        ? { background: colors.warningSoft, color: colors.warningText, icon: Clock3 }
        : status === "EVICTED"
          ? { background: colors.dangerSoft, color: colors.danger, icon: AlertTriangle }
          : { background: colors.surfaceSunken, color: colors.muted, icon: XCircle };
  const Icon = display.icon;

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: display.background,
        borderRadius: 999,
        flexDirection: "row",
        gap: 4,
        justifyContent: fill ? "center" : undefined,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        width: fill ? "100%" : undefined,
      }}
    >
      <Icon color={display.color} size={13} strokeWidth={2.3} />
      {/* Just "Pending" on the card chip (user, 2026-11-21). */}
      <Text style={{ color: display.color, fontFamily: fonts.sansBold, fontSize: cardText(11) }}>
        {status === "PENDING_ACCEPTANCE" ? "Pending" : tenancyStatusLabel(status)}
      </Text>
    </View>
  );
}

export function TenancyTimingBadge({ fill = false, label, tone }: { fill?: boolean; label: string; tone: "danger" | "warning" }) {
  const { colors, fonts } = useTheme();
  const backgroundColor = tone === "danger" ? colors.dangerSoft : colors.warningSoft;
  const color = tone === "danger" ? colors.danger : colors.warningText;

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor,
        borderRadius: 999,
        flexDirection: "row",
        gap: 4,
        justifyContent: fill ? "center" : undefined,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        width: fill ? "100%" : undefined,
      }}
    >
      <Clock3 color={color} size={13} strokeWidth={2.3} />
      <Text style={{ color, fontFamily: fonts.sansBold, fontSize: cardText(11) }}>{label}</Text>
    </View>
  );
}

function TenancyMetric({ flex, label, value }: { flex: number; label: string; value: string }) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ flex, gap: 3, minWidth: 0, paddingHorizontal: spacing.xs }}>
      <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, fontSize: 10 }]}>
        {label}
      </FitText>
      <FitText
        numberOfLines={2}
        style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 12, lineHeight: 16 }}
      >
        {value}
      </FitText>
    </View>
  );
}

function MetricDivider() {
  const { colors } = useTheme();
  return <View style={{ backgroundColor: colors.border, marginHorizontal: spacing.xxs, width: 1 }} />;
}

export function PastTenancyCard({ roomLabel, tenancy }: { roomLabel: string | null; tenancy: TenancySummary }) {
  const { colors, fonts, type } = useTheme();
  const tenantName = tenancy.tenantName?.trim() || "Unnamed tenant";

  return (
    <Card>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <IconBox icon={CalendarDays} muted />
        <View style={{ flex: 1, gap: spacing.sm }}>
          <View style={{ alignItems: "flex-start", flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.eyebrow, { color: colors.kicker }]}>
                {tenancy.referenceCode}
              </Text>
              <FitText style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20, }} numberOfLines={1}>
                {cardName(tenantName)}
              </FitText>
              <Text style={[type.caption, { color: colors.muted }]}>
                {roomLabel ? `Room ${roomLabel}` : "Room unavailable"}
              </Text>
            </View>
            <Text style={[type.caption, { color: colors.muted, fontWeight: "900" }]}>
              {tenancyStatusLabel(tenancy.status)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <TenancyDetail compact label="Start date" value={formatDate(tenancy.startDate)} />
            <TenancyDetail compact label="Ended" value={tenancy.endDate ? formatDate(tenancy.endDate) : "No end date"} />
          </View>
        </View>
      </View>
    </Card>
  );
}

function IconBox({ icon: Icon, muted = false }: { icon: typeof CalendarDays; muted?: boolean }) {
  const { colors } = useTheme();
  return (
    // No tile. The pale blue fill was the last one of its kind in the app, and
    // with the border gone the glyph can take the space the box was holding.
    <View style={{ alignItems: "center", height: 42, justifyContent: "center", width: 42 }}>
      <Icon color={muted ? colors.muted : colors.ink} size={30} strokeWidth={1.8} />
    </View>
  );
}

function TenancyDetail({ compact = false, label, value }: { compact?: boolean; label: string; value: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flex: compact ? 1 : undefined, gap: 1 }}>
      <Text style={[type.caption, { color: colors.muted }]}>
        {label}
      </Text>
      <FitText style={[type.caption, { color: colors.ink, fontWeight: "800" }]} numberOfLines={1}>
        {value}
      </FitText>
    </View>
  );
}

function dateOnlyDayNumber(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

// Local calendar date as YYYY-MM-DD so it compares directly against the backend's
// ISO LocalDate strings (lexicographic order matches chronological order).
function todayLocalISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatMoneyPaise(value: number) {
  return new Intl.NumberFormat("en-IN", { currency: "INR", maximumFractionDigits: 0, style: "currency" }).format(value / 100);
}

function humanizeToken(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
