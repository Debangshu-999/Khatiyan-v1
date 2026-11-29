import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

const GOLD = "#F5B83D";

/** Twelve scallops round the rosette's centre, at radius 34 on a 120 grid. */
const SCALLOPS = Array.from({ length: 12 }, (_, index) => {
  const angle = (index * Math.PI) / 6;
  return { cx: 60 + 34 * Math.cos(angle), cy: 60 + 34 * Math.sin(angle) };
});

/**
 * The Verified tenant badge, drawn (user, 2026-11-28): a blue scalloped rosette
 * lit from the top left, a deep blue ring, a bright centre with a bold white
 * tick (the house was dropped, user: it did not read well), two ribbon tails and
 * gold sparkles. Fixed colours in light and dark.
 */
export function VerifiedTenantBadgeArt({ size = 112 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg height={(size * 134) / 120} viewBox="0 0 120 134" width={size}>
        <Defs>
          <LinearGradient id="vtRim" x1="0" x2="1" y1="0" y2="1">
            <Stop offset="0" stopColor="#5B8DF8" />
            <Stop offset="1" stopColor="#2457D6" />
          </LinearGradient>
          <LinearGradient id="vtCentre" x1="0" x2="1" y1="0" y2="1">
            <Stop offset="0" stopColor="#4C82F7" />
            <Stop offset="1" stopColor="#2F6BEA" />
          </LinearGradient>
          <LinearGradient id="vtRibbon" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#1E4FC7" />
            <Stop offset="1" stopColor="#173E9E" />
          </LinearGradient>
        </Defs>
        {/* The ribbon tails, notched at the ends, behind the rosette. */}
        <Path d="M42 90 L31 127 L43 120.5 L51 131 L61 97Z" fill="url(#vtRibbon)" />
        <Path d="M78 90 L89 127 L77 120.5 L69 131 L59 97Z" fill="url(#vtRibbon)" />
        {SCALLOPS.map((scallop, index) => (
          <Circle cx={scallop.cx} cy={scallop.cy} fill="url(#vtRim)" key={index} r={11} />
        ))}
        <Circle cx={60} cy={60} fill="url(#vtRim)" r={36} />
        {/* The ring: deep blue with a fine light edge inside it. */}
        <Circle cx={60} cy={60} fill="#1E4FC7" r={29} />
        <Circle cx={60} cy={60} fill="none" r={25.5} stroke="#9BBBFF" strokeOpacity={0.55} strokeWidth={1.2} />
        <Circle cx={60} cy={60} fill="url(#vtCentre)" r={24} />
        {/* A soft highlight across the top of the centre. */}
        <Path d="M41 54 A20 20 0 0 1 79 54 A28 22 0 0 0 41 54Z" fill="#FFFFFF" fillOpacity={0.16} />
        {/* The tick, bold and white. */}
        <Path d="M48 61 L56.5 69.5 L73 52" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={6.5} />
        {/* Gold sparkles. */}
        <Path d="M104 16 l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={GOLD} />
        <Path d="M14 46 l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8z" fill={GOLD} />
        <Circle cx={18} cy={24} fill={GOLD} r={3.2} />
        <Circle cx={106} cy={92} fill={GOLD} r={2.6} />
      </Svg>
    </View>
  );
}
