import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * The Concern monitor and Concern history tiles as flat colour vectors (user,
 * 2026-11-27), replacing the old raster drawings. Settings-art style: solid
 * shapes on a 48 grid, white details, no tile behind them, fixed colours.
 */

const WHITE = "#FFFFFF";

function Art({ children, size = 48 }: { children: React.ReactNode; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        {children}
      </Svg>
    </View>
  );
}

/** A screen with a live pulse line and three status rows: concerns being watched. */
export function ConcernMonitorArt({ size }: { size?: number }) {
  return (
    <Art size={size}>
      {/* Stand. */}
      <Path d="M20 36h8l1.5 6h-11Z" fill="#1E40AF" />
      <Rect fill="#1E40AF" height={3.2} rx={1.6} width={20} x={14} y={41} />
      {/* Screen. */}
      <Rect fill="#3B82F6" height={30} rx={4.5} width={42} x={3} y={7} />
      <Rect fill="#EFF6FF" height={22} rx={2} width={34} x={7} y={11} />
      {/* Pulse. */}
      <Path d="M9.5 21h6l2.5-5 4 10 3-6.5 1.8 1.5h4" fill="none" stroke="#10B981" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} />
      {/* Status rows: amber, green, red. */}
      <Circle cx={34} cy={15.5} fill="#F59E0B" r={1.8} />
      <Rect fill="#93C5FD" height={2.2} rx={1.1} width={2.6} x={36.4} y={14.4} />
      <Circle cx={34} cy={21.5} fill="#10B981" r={1.8} />
      <Rect fill="#93C5FD" height={2.2} rx={1.1} width={2.6} x={36.4} y={20.4} />
      <Circle cx={34} cy={27.5} fill="#EF4444" r={1.8} />
      <Rect fill="#93C5FD" height={2.2} rx={1.1} width={2.6} x={36.4} y={26.4} />
    </Art>
  );
}

/** A clipboard of ticked-off concerns with a turn-back arrow: what was handled before. */
export function ConcernHistoryArt({ size }: { size?: number }) {
  return (
    <Art size={size}>
      {/* Board and paper. */}
      <Rect fill="#14B8A6" height={38} rx={4.5} width={30} x={5} y={6} />
      <Rect fill={WHITE} height={30} rx={2} width={22} x={9} y={11} />
      {/* Clip. */}
      <Rect fill="#0F766E" height={7} rx={2.5} width={14} x={13} y={3.5} />
      {/* Ticked rows. */}
      <Path d="M12 17.5l1.8 1.8 3.2-3.4M12 25l1.8 1.8 3.2-3.4M12 32.5l1.8 1.8 3.2-3.4" fill="none" stroke="#10B981" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
      <Rect fill="#99F6E4" height={2.4} rx={1.2} width={9} x={19} y={16.6} />
      <Rect fill="#99F6E4" height={2.4} rx={1.2} width={9} x={19} y={24.1} />
      <Rect fill="#99F6E4" height={2.4} rx={1.2} width={6} x={19} y={31.6} />
      {/* Turn-back badge. */}
      <Circle cx={35} cy={35} fill="#6366F1" r={10} stroke={WHITE} strokeWidth={2} />
      <Path d="M30.4 35a4.6 4.6 0 1 0 1.4-3.3" fill="none" stroke={WHITE} strokeLinecap="round" strokeWidth={2.2} />
      <Path d="M30.6 29.4v3.6h3.6" fill="none" stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
      <Path d="M35 32.6V35.4l1.9 1.2" fill="none" stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} />
    </Art>
  );
}
