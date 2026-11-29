import { useState } from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/** One wavy rule, as wide as it is given: a gentle zigzag rather than a flat line. */
function WaveLine({ color }: { color: string }) {
  const [width, setWidth] = useState(0);
  const step = 8;
  let d = "M0 4";
  for (let x = 0; x < width; x += step) d += ` q ${step / 4} -4 ${step / 2} 0 t ${step / 2} 0`;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flex: 1, height: 8, overflow: "hidden" }}>
      {width > 0 ? (
        <Svg height={8} width={width}>
          <Path d={d} fill="none" stroke={color} strokeLinecap="round" strokeWidth={1.4} />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * A section's title centred between two wavy rules (user, 2026-11-28: the new
 * chat sheet's Manager and Tenant headings).
 */
export function WaveDivider({ label }: { label: string }) {
  const { colors, fonts } = useTheme();
  return (
    <View accessibilityRole="header" style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.xs }}>
      <WaveLine color={colors.borderStrong} />
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>{label}</Text>
      <WaveLine color={colors.borderStrong} />
    </View>
  );
}
