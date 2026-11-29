import type { LucideProps } from "lucide-react-native";
import Svg, { Circle, Path } from "react-native-svg";

/**
 * A person walking towards an open door (user, 2026-11-22), for a walk-in visit,
 * drawn in the line-icon style beside it. Takes a fill for the coloured
 * quick-action icons: the door and the head take it.
 */
export function WalkInIcon({ color = "currentColor", fill = "none", size = 24, strokeWidth = 2 }: LucideProps) {
  return <Svg width={Number(size)} height={Number(size)} viewBox="0 0 24 24" fill="none"
    stroke={color} strokeWidth={Number(strokeWidth)} strokeLinecap="round" strokeLinejoin="round">
    {/* The door, open, on its floor line. */}
    <Path d="M14 21V4.5A1.5 1.5 0 0 1 15.5 3h4A1.5 1.5 0 0 1 21 4.5V21" fill={fill} />
    <Path d="M12.5 21H22" />
    <Path d="M17.5 12.5h.01" />
    {/* The walker, mid-stride towards it. */}
    <Circle cx={7} cy={4.5} r={1.75} fill={fill} />
    <Path d="M7.5 8.5 6 13.5l2.5 2.5.5 5" />
    <Path d="M6 13.5 4.5 17.5 2.5 21" />
    <Path d="M7.5 8.5l3 2.5M7.5 8.5 4.5 10.5" />
  </Svg>;
}
