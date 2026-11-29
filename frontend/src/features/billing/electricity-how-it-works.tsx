import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { Card } from "@/components/card";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * The Off state of Electricity (user, 2026-11-22): not an empty state, an
 * animated diagram of how billing works. A highlight walks down the four steps
 * once, each one acting out its part as it lights: the meter counts up, the
 * units become an amount, the amount splits by nights, and each tenant gets a
 * bill. It plays once each time the screen opens, then every step stays lit.
 */

const STEP_MS = 2400;
const STEPS = 4;

/** Three tenants in a room, by nights in a 28-night period: the split the diagram shows. */
const SAMPLE = [
  { name: "Asha", nights: 28, rupees: 455 },
  { name: "Ravi", nights: 28, rupees: 454 },
  { name: "Meera", nights: 14, rupees: 227 },
];

export function ElectricityHowItWorks() {
  const { colors, fonts } = useTheme();
  // The step being acted out, and STEPS once the play is over.
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= STEPS) return;
    const timer = setTimeout(() => setStep((current) => current + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [step]);
  const played = step >= STEPS;
  const lit = (index: number) => played || step === index;

  return (
    <Card style={{ gap: spacing.md }}>
      <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
        How it<Text style={{ color: colors.accent }}> works</Text>
      </Text>
      <View>
        <Step art={<MeterArt />} current={step === 0} index={0} last={false} lit={lit(0)} title="Read the room's meter">
          <MeterCounter running={step === 0} />
        </Step>
        <Step art={<RateArt />} current={step === 1} index={1} last={false} lit={lit(1)} title="Units × rate per unit = room's total">
          {/* Each part of the sum in its own colour (user, 2026-11-22): units blue, rate amber, total green. */}
          <Text style={{ color: colors.muted, fontFamily: fonts.sansBold, fontSize: 13 }}>
            <Text style={{ color: colors.primary }}>142 units</Text>
            {"  ×  "}
            <Text style={{ color: colors.warningText }}>₹8 a unit</Text>
            {"  =  "}
            <Text style={{ color: colors.jade }}>₹1,136</Text>
          </Text>
        </Step>
        <Step art={<SplitArt />} current={step === 2} index={2} last={false} lit={lit(2)} title="Split by each tenant's nights">
          <SplitBars started={step >= 2} />
        </Step>
        <Step art={<BillsArt />} current={step === 3} index={3} last lit={lit(3)} title="Each share is its own bill">
          <BillChips started={step >= 3} />
        </Step>
      </View>
    </Card>
  );
}

/**
 * One step: its art in a circle on a rail, the title, and what it acts out.
 * Faded while another step plays, lit for good once the play is over.
 */
function Step({ art, children, current, index, last, lit, title }: {
  art: React.ReactNode;
  children: React.ReactNode;
  /** Being acted out now: the ring is black. */
  current: boolean;
  index: number;
  last: boolean;
  lit: boolean;
  title: string;
}) {
  const { colors, fonts } = useTheme();
  const glow = useRef(new Animated.Value(lit ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(glow, { duration: 380, easing: Easing.out(Easing.quad), toValue: lit ? 1 : 0, useNativeDriver: true }).start();
  }, [lit, glow]);
  const opacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const scale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      <View style={{ alignItems: "center", width: 48 }}>
        <Animated.View
          style={{
            alignItems: "center",
            backgroundColor: colors.surface,
            // Black while the step plays (user, 2026-11-22).
            borderColor: current ? colors.ink : colors.border,
            borderRadius: 999,
            borderWidth: current ? 2 : 1,
            height: 48,
            justifyContent: "center",
            opacity,
            transform: [{ scale }],
            width: 48,
          }}
        >
          {art}
        </Animated.View>
        {last ? null : <View style={{ backgroundColor: index < 3 ? colors.border : "transparent", flex: 1, minHeight: 14, width: 2 }} />}
      </View>
      {/* A wide gap between steps, the rail running through it (user, 2026-11-22). */}
      <Animated.View style={{ flex: 1, gap: 4, opacity, paddingBottom: last ? 0 : spacing.xl, paddingTop: 4 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{title}</Text>
        {children}
      </Animated.View>
    </View>
  );
}

const READING_FROM = 4210;
const READING_TO = 4352;

/** The meter's reading ticking up during its turn, then left at the final reading. */
function MeterCounter({ running }: { running: boolean }) {
  const { colors, fonts } = useTheme();
  const [reading, setReading] = useState(READING_FROM);
  useEffect(() => {
    if (!running) {
      setReading((value) => (value > READING_FROM ? READING_TO : value));
      return;
    }
    const timer = setInterval(() => setReading((value) => Math.min(READING_TO, value + 6)), 60);
    return () => clearInterval(timer);
  }, [running]);
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
      <View style={{ backgroundColor: "#1F2A3D", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
        <Text style={{ color: "#7FE0A8", fontFamily: fonts.mono, fontSize: 13, letterSpacing: 1.5 }}>{String(reading).padStart(5, "0")}</Text>
      </View>
      <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12.5 }}>{`${reading - READING_FROM} units used`}</Text>
    </View>
  );
}

/** Each tenant's nights as a bar that grows to its share when its turn comes, and stays. */
function SplitBars({ started }: { started: boolean }) {
  const { colors, fonts } = useTheme();
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (started) {
      Animated.timing(grow, { duration: 900, easing: Easing.out(Easing.cubic), toValue: 1, useNativeDriver: true }).start();
    }
  }, [started, grow]);
  return (
    <View style={{ gap: 5 }}>
      {SAMPLE.map((tenant) => (
        <View key={tenant.name} style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
          <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansMedium, fontSize: 12, width: 44 }}>{tenant.name}</Text>
          <View style={{ backgroundColor: colors.neutralSoft, borderRadius: 999, flex: 1, height: 8, overflow: "hidden" }}>
            <Animated.View
              style={{
                backgroundColor: colors.primary,
                borderRadius: 999,
                height: 8,
                transform: [{ scaleX: grow }],
                transformOrigin: "left",
                width: `${(tenant.nights / 28) * 100}%`,
              }}
            />
          </View>
          <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12, textAlign: "right", width: 52 }}>{`${tenant.nights} nights`}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * A bill per tenant, dropping in one after another when its turn comes. Three
 * equal boxes on one row, the name over the amount, so none wraps to a second
 * line (user, 2026-11-22).
 */
function BillChips({ started }: { started: boolean }) {
  const { colors, fonts } = useTheme();
  const values = useRef(SAMPLE.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (started) {
      Animated.stagger(220, values.map((value) => Animated.spring(value, { friction: 6, toValue: 1, useNativeDriver: true }))).start();
    }
  }, [started, values]);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {SAMPLE.map((tenant, index) => (
          <Animated.View
            key={tenant.name}
            style={{
              alignItems: "center",
              borderColor: colors.border,
              borderRadius: 10,
              borderWidth: 1,
              flex: 1,
              minWidth: 0,
              opacity: values[index],
              paddingHorizontal: 4,
              paddingVertical: 5,
              transform: [{ translateY: values[index].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            }}
          >
            <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>{tenant.name}</Text>
            <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 13 }}>{`₹${tenant.rupees}`}</Text>
          </Animated.View>
        ))}
      </View>
      <Text style={{ color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 12 }}>Due in 5 days, no late fee</Text>
    </View>
  );
}

// ---------- Step art, on a 32 grid ----------

function MeterArt() {
  return (
    <Svg height={30} viewBox="0 0 32 32" width={30}>
      <Rect fill="#5E6678" height={26} rx={4} width={22} x={5} y={3} />
      <Rect fill="#1F2A3D" height={7} rx={1.5} width={14} x={9} y={7} />
      <Rect fill="#7FE0A8" height={2} rx={0.6} width={8} x={12} y={9.5} />
      <Circle cx={16} cy={21} fill="#C3C9D6" r={4.5} />
      <Path d="M16 21l2.6-2.2" stroke="#3B4252" strokeLinecap="round" strokeWidth={1.6} />
    </Svg>
  );
}

function RateArt() {
  return (
    <Svg height={30} viewBox="0 0 32 32" width={30}>
      <Path d="M18 2 8 18h7l-3 12 12-17h-7l4-11Z" fill="#F5C64A" stroke="#C98B12" strokeLinejoin="round" strokeWidth={1.2} />
    </Svg>
  );
}

function SplitArt() {
  return (
    <Svg height={30} viewBox="0 0 32 32" width={30}>
      <Circle cx={9} cy={10} fill="#F6C9A4" r={4} />
      <Path d="M3 24c0-5 2.7-8 6-8s6 3 6 8Z" fill="#2F6CD9" />
      <Circle cx={23} cy={10} fill="#F6C9A4" r={4} />
      <Path d="M17 24c0-5 2.7-8 6-8s6 3 6 8Z" fill="#0D9488" />
      <Rect fill="#9AA6B8" height={2.4} rx={1.2} width={26} x={3} y={26.5} />
    </Svg>
  );
}

function BillsArt() {
  return (
    <Svg height={30} viewBox="0 0 32 32" width={30}>
      <Path d="M7 3h14l5 5v21l-2.2-1.5-2.2 1.5-2.2-1.5-2.2 1.5-2.2-1.5-2.2 1.5-2.2-1.5L7 29Z" fill="#E8F0FE" stroke="#9DB6E3" strokeLinejoin="round" strokeWidth={1} />
      <Rect fill="#2F6CD9" height={2.4} rx={1.2} width={11} x={10} y={11} />
      <Rect fill="#2F6CD9" height={2.4} opacity={0.6} rx={1.2} width={8} x={10} y={16} />
      <Circle cx={23} cy={23} fill="#1F9D63" r={6} />
      <Path d="M20.4 23.1l1.8 1.8 3.4-3.5" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} />
    </Svg>
  );
}
