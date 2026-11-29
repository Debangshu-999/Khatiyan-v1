import type { LucideProps } from "lucide-react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

/**
 * The app's AC and fan marks (user, 2026-11-28): an AC unit with air coming out
 * of it, and a pedestal fan, in place of lucide's AirVent and Fan everywhere.
 * Shaped like lucide icons (color, size, strokeWidth) so they drop in where those
 * were.
 */

export function AcIcon({ color = "currentColor", size = 24, strokeWidth = 2, style }: LucideProps) {
  return (
    <Svg fill="none" height={size} stroke={color as string} strokeLinecap="round" strokeLinejoin="round" strokeWidth={strokeWidth} style={style} viewBox="0 0 24 24" width={size}>
      {/* The unit on the wall, its vent, and its light. */}
      <Rect height={9} rx={2.2} width={20} x={2} y={3} />
      <Path d="M5.5 9h10" />
      <Path d="M18.5 6.5h.01" />
      {/* The cool air, in three gentle waves. */}
      <Path d="M7 15c-.9 1.3.9 2.2 0 3.5s.9 2.2 0 3.5" />
      <Path d="M12 15c-.9 1.3.9 2.2 0 3.5s.9 2.2 0 3.5" />
      <Path d="M17 15c-.9 1.3.9 2.2 0 3.5s.9 2.2 0 3.5" />
    </Svg>
  );
}

export function FanIcon({ color = "currentColor", size = 24, strokeWidth = 2, style }: LucideProps) {
  return (
    <Svg fill="none" height={size} stroke={color as string} strokeLinecap="round" strokeLinejoin="round" strokeWidth={strokeWidth} style={style} viewBox="0 0 24 24" width={size}>
      {/* The guard, three blades round the hub, then the stand and its base. */}
      <Circle cx={12} cy={9.5} r={7.5} />
      {[0, 120, 240].map((angle) => (
        <G key={angle} origin="12, 9.5" rotation={angle}>
          <Path d="M12 8.2c-.6-1.8.1-3.6 1.6-3.9 1.2-.2 2 .9 1.6 2.1-.4 1.1-1.6 1.6-3.2 1.8Z" />
        </G>
      ))}
      <Circle cx={12} cy={9.5} r={1} />
      <Path d="M12 17v3.5" />
      <Path d="M8 21.5h8" />
    </Svg>
  );
}
