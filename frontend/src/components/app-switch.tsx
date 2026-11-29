import { useEffect, useRef, type ReactNode } from "react";
import { Animated, View } from "react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { useTheme } from "@/theme/use-theme";

const TRACK_WIDTH = 44;
const TRACK_HEIGHT = 26;
const KNOB = 20;
const INSET = 3;
const TRAVEL = TRACK_WIDTH - KNOB - INSET * 2;

/**
 * The one switch in the app (user, 2026-11-28: every toggle is Account settings'
 * kind). A grey track a shade darker than Android's own when off, blue when on,
 * and a white knob shadowed evenly all round, which the stock Switch cannot do.
 * Where a toggle carried a picture on its knob, it still does (`renderIcon`).
 */
export function AppSwitch({
  accessibilityLabel,
  disabled = false,
  onChange,
  onFill,
  renderIcon,
  value,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  /** Drawn over the track while on, in place of the blue: the AI's gradient. */
  onFill?: ReactNode;
  /** A picture on the knob, given the colour to draw it in. */
  renderIcon?: (color: string) => ReactNode;
  value: boolean;
}) {
  const { colors } = useTheme();
  const slide = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(slide, { duration: 200, toValue: value ? 1 : 0, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [slide, value]);

  return (
    <AnimatedPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onChange(!value)}
      style={{
        backgroundColor: value && !onFill ? colors.primary : colors.borderStrong,
        borderRadius: TRACK_HEIGHT / 2,
        height: TRACK_HEIGHT,
        justifyContent: "center",
        opacity: disabled ? 0.6 : 1,
        overflow: onFill ? "hidden" : "visible",
        paddingHorizontal: INSET,
        width: TRACK_WIDTH,
      }}
    >
      {value && onFill ? <View pointerEvents="none" style={{ bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }}>{onFill}</View> : null}
      <Animated.View
        style={{
          alignItems: "center",
          backgroundColor: "#FFFFFF",
          borderRadius: KNOB / 2,
          // Even all round: no offset, a soft blur and a hairline spread.
          boxShadow: [{ blurRadius: 4, color: "rgba(15, 23, 42, 0.32)", offsetX: 0, offsetY: 0, spreadDistance: 0.5 }],
          height: KNOB,
          justifyContent: "center",
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] }) }],
          width: KNOB,
        }}
      >
        {renderIcon ? renderIcon(value ? colors.primary : colors.muted) : null}
      </Animated.View>
    </AnimatedPressable>
  );
}

/** The size an icon on the knob is drawn at. */
export const APP_SWITCH_ICON_SIZE = 12;
