import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * The three escalation levels as flat colour vectors (user, 2026-11-27), in the
 * style of the settings art: solid shapes on a 48 grid, white details, no tile
 * behind them. They sit on the level's own tint (amber for Attention, soft red
 * for Urgent and Critical), so each has a dark edge that keeps it clear of it.
 * Fixed colours, the same in light and dark.
 */

const WHITE = "#FFFFFF";

export type EscalationArtProps = { size?: number };

function Art({ children, size = 32 }: { children: React.ReactNode; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        {children}
      </Svg>
    </View>
  );
}

/** Attention: an hourglass, white glass with amber sand running down. */
export function AttentionArt({ size }: EscalationArtProps) {
  return (
    <Art size={size}>
      {/* The glass. */}
      <Path
        d="M14 9h20c0 8-4.5 11.5-7.5 15 3 3.5 7.5 7 7.5 15H14c0-8 4.5-11.5 7.5-15C18.5 20.5 14 17 14 9Z"
        fill={WHITE}
        stroke="#B45309"
        strokeLinejoin="round"
        strokeWidth={2.4}
      />
      {/* Sand left at the top, a stream, and the pile below. */}
      <Path d="M18.2 15h11.6c-1 2.6-3 4.6-5.8 7.2-2.8-2.6-4.8-4.6-5.8-7.2Z" fill="#F59E0B" />
      <Rect fill="#F59E0B" height={8} rx={0.8} width={1.6} x={23.2} y={23} />
      <Path d="M17.4 36.5c.8-3.4 3.6-5.3 6.6-5.3s5.8 1.9 6.6 5.3Z" fill="#F59E0B" />
      {/* The frame. */}
      <Rect fill="#92400E" height={5} rx={2.5} width={28} x={10} y={5} />
      <Rect fill="#92400E" height={5} rx={2.5} width={28} x={10} y={38} />
    </Art>
  );
}

/** Urgent: a warning triangle in orange, a white exclamation mark. */
export function UrgentArt({ size }: EscalationArtProps) {
  return (
    <Art size={size}>
      <Path
        d="M21.2 7.6a3.2 3.2 0 0 1 5.6 0l16.4 28.6a3.2 3.2 0 0 1-2.8 4.8H7.6a3.2 3.2 0 0 1-2.8-4.8Z"
        fill="#F97316"
        stroke="#C2410C"
        strokeLinejoin="round"
        strokeWidth={2.2}
      />
      <Rect fill={WHITE} height={13} rx={2} width={4.4} x={21.8} y={16} />
      <Circle cx={24} cy={34.2} fill={WHITE} r={2.6} />
    </Art>
  );
}

/** Critical: a red siren on a dark base, flashing amber. */
export function CriticalArt({ size }: EscalationArtProps) {
  return (
    <Art size={size}>
      {/* The flash. */}
      <Path d="M24 3v5M9.5 9.5l3.5 3.5M38.5 9.5 35 13M4 22h5M39 22h5" stroke="#F59E0B" strokeLinecap="round" strokeWidth={3} />
      {/* The dome, with a white glint. */}
      <Path d="M12 37V27a12 12 0 0 1 24 0v10Z" fill="#DC2626" stroke="#7F1D1D" strokeLinejoin="round" strokeWidth={2.2} />
      <Path d="M18.5 30v-3a5.5 5.5 0 0 1 4-5.3" fill="none" stroke={WHITE} strokeLinecap="round" strokeWidth={3} />
      {/* The base. */}
      <Rect fill="#7F1D1D" height={7} rx={2.5} width={32} x={8} y={36} />
    </Art>
  );
}
