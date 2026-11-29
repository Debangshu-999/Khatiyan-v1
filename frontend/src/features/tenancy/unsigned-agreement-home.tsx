import type { ReactNode } from "react";
import { Image, Platform, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";
import { ArrowRight } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { NoticeIcon } from "@/components/artwork-icon";
import { Card } from "@/components/card";
import { DamageRecordIcon } from "@/components/damage-record-icon";
import { RequestDeskIcon } from "@/components/request-desk-icon";
import { PlateIcon } from "@/components/tool-art-icons";
import { formatFullDate } from "@/features/owner/bill-views";
import { DepositSafeArt } from "@/features/owner/home-tool-art";
import { BillingArt } from "@/features/owner/workspace-module-icons";
import { PropertyBoardIcon } from "@/features/property/property-control-icons";
import { AgreementDrawing } from "@/features/tenancy/stay-overview-cards";
import { CONCERNS_ARTWORK } from "@/features/tenancy/tenant-tool-cards";
import { formatMoneyPaise } from "@/features/owner/owner-ui";
import type { TenantActiveTenancy } from "@/store/services/tenancy-api";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

const GRADIENT = ["#3D6BEA", "#5A5CE6", "#7A52DC"] as const;

type Locked = { art: (size: number) => ReactNode; key: string; title: string };

/**
 * The tenant's Home while their agreement is unsigned (user, 2026-11-21): nothing
 * of the stay yet, only the agreement to sign on the app's gradient, with its own
 * drawing, and what opens once it is signed, in the tools' own drawings.
 */
export function UnsignedAgreementHome({
  activeTenancy,
  foodAvailable,
  onSign,
}: {
  activeTenancy: TenantActiveTenancy;
  /** Only a property that serves food shows meals among the unlocks. */
  foodAvailable: boolean;
  onSign: () => void;
}) {
  const { colors, fonts } = useTheme();
  const { property, room, tenancy } = activeTenancy;
  const rent = tenancy.billingType === "DAILY" ? null : tenancy.rentAmountPaise;

  const unlocks: Locked[] = [
    { art: (size) => <BillingArt size={size + 6} />, key: "bills", title: "Bills" },
    ...(foodAvailable ? [{ art: (size: number) => <PlateIcon size={size + 4} />, key: "meals", title: "Meals and plan" }] : []),
    { art: (size) => <NoticeIcon size={size + 4} />, key: "notices", title: "Notice board" },
    { art: (size) => <PropertyBoardIcon size={size} />, key: "board", title: "Property board" },
    {
      art: (size) => <Image accessibilityIgnoresInvertColors resizeMode="contain" source={CONCERNS_ARTWORK} style={{ height: size + 6, width: size + 10 }} />,
      key: "concerns",
      title: "Concerns",
    },
    { art: (size) => <DepositSafeArt size={size + 6} />, key: "deposit", title: "Deposit manager" },
    { art: (size) => <DamageRecordIcon size={size + 4} />, key: "damages", title: "Damage records" },
    { art: (size) => <RequestDeskIcon size={size + 6} />, key: "requests", title: "Request desk" },
  ];

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
        <LinearGradient colors={GRADIENT} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={{ gap: spacing.md, padding: spacing.lg }}>
          <LinearGradient
            colors={["rgba(255, 255, 255, 0.2)", "rgba(255, 255, 255, 0)"]}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            start={{ x: 0.5, y: 0 }}
            style={{ height: "50%", left: 0, position: "absolute", right: 0, top: 0 }}
          />
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
              <Text style={{ color: "#FFFFFF", fontFamily: fonts.display, fontSize: 21, lineHeight: 26 }}>Sign your agreement</Text>
              <Text style={{ color: "rgba(255, 255, 255, 0.88)", fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18 }}>
                {`${property.name} · Room ${room.roomNumber}`}
              </Text>
              <Text style={{ color: "rgba(255, 255, 255, 0.88)", fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18 }}>
                {`From ${formatFullDate(tenancy.startDate)}`}
              </Text>
              {rent != null ? (
                <View style={{ alignSelf: "flex-start", backgroundColor: "rgba(255, 255, 255, 0.18)", borderColor: "rgba(255, 255, 255, 0.3)", borderRadius: 999, borderWidth: 1, marginTop: 4, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 12 }}>{`${formatMoneyPaise(rent)} / month`}</Text>
                </View>
              ) : null}
            </View>
            {/* The signed page and its seal, the agreement's own drawing. */}
            <AgreementDrawing size={96} />
          </View>
          <AnimatedPressable
            accessibilityLabel="Review and sign your agreement"
            accessibilityRole="button"
            onPress={onSign}
            style={{ alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 12, flexDirection: "row", gap: spacing.xs, justifyContent: "center", minHeight: 46 }}
          >
            <Text style={{ color: "#4A55D9", fontFamily: fonts.sansBold, fontSize: 14.5 }}>Review and sign</Text>
            <ArrowRight color="#4A55D9" size={17} strokeWidth={2.4} />
          </AnimatedPressable>
        </LinearGradient>
      </View>

      {/* What Home holds once signed, blurred, with the lock over it (user, 2026-11-28).
          It replaced the "Unlocks after you sign" card. */}
      <LockedHomePreview foodAvailable={foodAvailable} rent={rent} tools={unlocks.slice(0, 6)} />
    </View>
  );
}

/**
 * A drawn likeness of the signed Home, blurred under "Unlocks after signing"
 * (user, 2026-11-28). Drawn, not the real cards: those would ask the server for
 * a stay that is not signed yet. Nothing in it can be pressed.
 */
function LockedHomePreview({ foodAvailable, rent, tools }: { foodAvailable: boolean; rent: number | null; tools: Locked[] }) {
  const { colors, fonts } = useTheme();
  // A real blur on the web and on Android 12 and later; a frosted wash on top
  // either way, so an older phone still reads it as closed.
  const blur = Platform.OS === "web" ? ({ filter: "blur(5px)" } as object) : ({ filter: [{ blur: 6 }] } as object);
  const rows: Locked[][] = [tools.slice(0, 3), tools.slice(3, 6)];
  return (
    <View style={{ borderCurve: "continuous", borderRadius: radii.card, overflow: "hidden" }}>
      <View pointerEvents="none" style={[{ gap: spacing.md }, blur]}>
        <Card>
          <View style={{ gap: spacing.md }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Your stay</Text>
            {rows.map((row) => (
              <View key={row[0].key} style={{ flexDirection: "row", gap: spacing.sm }}>
                {row.map((item) => (
                  <View key={item.key} style={{ alignItems: "center", flex: 1, gap: 6, minWidth: 0 }}>
                    <View style={{ alignItems: "center", alignSelf: "stretch", borderColor: colors.border, borderRadius: 14, borderWidth: 1, height: 64, justifyContent: "center" }}>
                      {item.art(34)}
                    </View>
                    <Text numberOfLines={1} style={{ color: colors.inkSoft, fontFamily: fonts.sansSemiBold, fontSize: 11.5 }}>{item.title}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </Card>
        <Card>
          {foodAvailable ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Today's meals</Text>
              {[["Breakfast", "8:00 am"], ["Lunch", "1:00 pm"], ["Dinner", "8:30 pm"]].map(([meal, time]) => (
                <View key={meal} style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                  <View style={{ backgroundColor: colors.surfaceSunken, borderRadius: 10, height: 36, width: 36 }} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13 }}>{meal}</Text>
                    <View style={{ backgroundColor: colors.surfaceSunken, borderRadius: 4, height: 8, width: "70%" }} />
                  </View>
                  <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>{time}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>Next rent</Text>
              <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 22 }}>{rent != null ? formatMoneyPaise(rent) : "Your bills"}</Text>
              <View style={{ backgroundColor: colors.surfaceSunken, borderRadius: 4, height: 8, width: "55%" }} />
            </View>
          )}
        </Card>
      </View>
      {/* The frost and the lock over it. */}
      <View
        style={{
          alignItems: "center",
          backgroundColor: colors.background + "B3",
          bottom: 0,
          gap: spacing.sm,
          justifyContent: "center",
          left: 0,
          position: "absolute",
          right: 0,
          top: 0,
        }}
      >
        <LockArt size={52} />
        {/* The whole line in blue (user, 2026-11-28). */}
        <Text style={{ color: colors.primary, fontFamily: fonts.display, fontSize: 18 }}>Unlocks after signing</Text>
      </View>
    </View>
  );
}

/** A shut padlock in the app's drawing style (user, 2026-11-28): the steel shackle down in a gold body. */
function LockArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      <Defs>
        <SvgGradient id="lockBody" x1="0" x2="1" y1="0" y2="1">
          <Stop offset="0" stopColor="#FFD36B" />
          <Stop offset="1" stopColor="#F59E0B" />
        </SvgGradient>
      </Defs>
      <Path d="M15 21v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#8A94A8" strokeLinecap="round" strokeWidth={4.5} />
      <Path d="M15 21v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#C4CBD8" strokeLinecap="round" strokeWidth={1.6} />
      <Rect fill="url(#lockBody)" height={22} rx={5} width={30} x={9} y={20} />
      <Rect fill="#FFFFFF" fillOpacity={0.28} height={4} rx={2} width={22} x={13} y={23} />
      <Circle cx={24} cy={30} fill="#7A4A06" r={3.2} />
      <Path d="M24 31v5" stroke="#7A4A06" strokeLinecap="round" strokeWidth={2.6} />
    </Svg>
  );
}
