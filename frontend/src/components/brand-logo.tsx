import { useEffect, useRef } from "react";
import { Animated, Easing, Image, View, type ImageStyle, type StyleProp } from "react-native";

import { useTheme } from "@/theme/use-theme";

// The mark only, no wordmark (user, 2026-11-26): Android 12+ crops the splash
// image to a circle, which cut the "khatiyan" text off. Same files as app.json.
const LOGO_LIGHT = require("../../assets/icons/brand/splash-mark-light.png");
const LOGO_DARK = require("../../assets/icons/brand/splash-mark-dark.png");
// The same marks with the window cut out: the loading screen draws the window
// itself and spins it (user, 2026-11-27).
const LOGO_LIGHT_NO_WINDOW = require("../../assets/icons/brand/splash-mark-light-no-window.png");
const LOGO_DARK_NO_WINDOW = require("../../assets/icons/brand/splash-mark-dark-no-window.png");

/**
 * Where the amber window sits in the 1024px mark files, measured from them:
 * a 68px square of four 29px panes with a 10px cross between them.
 */
const MARK_FILE_SIZE = 1024;
const WINDOW = { left: 566, top: 615, size: 68, pane: 29, radius: 4.5 } as const;
const WINDOW_AMBER = "#F5B544";
const WINDOW_TURN_MS = 1400;

/**
 * The logo artwork's own background colours, sampled from the files.
 *
 * <p>The logo is a flat image with its background baked in, so anything that
 * frames it (the loading screen, the tile on the auth banner) paints exactly
 * this colour or the edge of the image shows. The native splash in `app.json`
 * uses the same two values, which is what makes the hand-off from the splash to
 * the loading screen invisible.
 */
export const BRAND_LOGO_BACKGROUND = { dark: "#0A0E14", light: "#FEFEFE" } as const;

/**
 * Sized so the mark lands where the native splash drew it: the splash draws the
 * same file, margin included, at 200dp, so the hand-off does not jump.
 */
const LOADING_LOGO_SIZE = 200;

/** The Khatiyan mark, light or dark to match the app's theme. */
export function BrandLogo({ size, style }: { size: number; style?: StyleProp<ImageStyle> }) {
  const { isDark } = useTheme();

  return (
    <Image
      accessibilityLabel="Khatiyan"
      accessibilityRole="image"
      resizeMode="contain"
      source={isDark ? LOGO_DARK : LOGO_LIGHT}
      style={[{ height: size, width: size }, style]}
    />
  );
}

/**
 * The one screen the app shows while it is waiting to know where to go: on
 * launch, and between signing in and the home screen.
 *
 * <p>Every wait uses this, not a bare spinner. Launch, account select and the
 * tabs layout each wait in turn, and when each drew its own blank background
 * with a spinner, signing in went through a run of empty white screens. With
 * the same logo in the same place they read as one continuous screen.
 */
export function BrandLoadingScreen() {
  const { isDark } = useTheme();

  return (
    <View
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
      style={{
        alignItems: "center",
        backgroundColor: isDark ? BRAND_LOGO_BACKGROUND.dark : BRAND_LOGO_BACKGROUND.light,
        flex: 1,
        justifyContent: "center",
      }}
    >
      {/* No spinner under it (user, 2026-11-27): the mark's own window turns. */}
      <SpinningWindowMark size={LOADING_LOGO_SIZE} />
    </View>
  );
}

/** The mark with its amber window turning on the spot, as the loading indicator. */
function SpinningWindowMark({ size }: { size: number }) {
  const { isDark } = useTheme();
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, { duration: WINDOW_TURN_MS, easing: Easing.inOut(Easing.cubic), toValue: 1, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);

  const k = size / MARK_FILE_SIZE;
  const box = WINDOW.size * k;
  const pane = WINDOW.pane * k;
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View style={{ height: size, width: size }}>
      <Image
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        source={isDark ? LOGO_DARK_NO_WINDOW : LOGO_LIGHT_NO_WINDOW}
        style={{ height: size, width: size }}
      />
      <Animated.View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          height: box,
          justifyContent: "space-between",
          alignContent: "space-between",
          left: WINDOW.left * k,
          position: "absolute",
          top: WINDOW.top * k,
          transform: [{ rotate }],
          width: box,
        }}
      >
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={{ backgroundColor: WINDOW_AMBER, borderRadius: WINDOW.radius * k, height: pane, width: pane }} />
        ))}
      </Animated.View>
    </View>
  );
}
