import { useEffect, useRef } from "react";
import { Animated, Easing, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useTheme } from "@/theme/use-theme";

const TURN_MS = 900;

/**
 * A thick ring with a filled section running round inside it (user, 2026-11-27).
 * For lists that load in place of a skeleton: notifications, chats and nudges.
 */
export function RingSpinner({ size = 40, stroke = 6 }: { size?: number; stroke?: number }) {
  const { colors } = useTheme();
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, { duration: TURN_MS, easing: Easing.linear, toValue: 1, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);

  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arc = circumference * 0.28;
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar" style={{ height: size, width: size }}>
      <Svg height={size} width={size}>
        <Circle cx={size / 2} cy={size / 2} fill="none" r={radius} stroke={colors.border} strokeWidth={stroke} />
      </Svg>
      <Animated.View style={{ height: size, left: 0, position: "absolute", top: 0, transform: [{ rotate }], width: size }}>
        <Svg height={size} width={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={radius}
            stroke={colors.primary}
            strokeDasharray={`${arc} ${circumference}`}
            strokeLinecap="round"
            strokeWidth={stroke}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** The ring centred in the space a list would fill. */
export function ListLoading({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ alignItems: "center", flex: 1, justifyContent: "center", minHeight: 240 }, style]}>
      <RingSpinner />
    </View>
  );
}
