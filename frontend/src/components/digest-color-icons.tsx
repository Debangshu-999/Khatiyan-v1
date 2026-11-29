import type { LucideProps } from "lucide-react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * Home's four Live digest tiles as flat colour vectors (user, 2026-11-22), in
 * the style of the Home tool art and the control cards: solid shapes on a 48
 * grid, one shade, a round badge with a white mark at the bottom right. Each
 * has an all-blue twin of the same shapes for its screen's empty state (user,
 * 2026-11-09). Fixed colours, the same in light and dark. Shaped like lucide
 * icons: `color` and `strokeWidth` are accepted and ignored.
 */

const WHITE = "#FFFFFF";

/** The empty states' blues: every part of a drawing in one of these (user, 2026-11-09). */
const PALE_BLUE = "#DBEAFE";
const DEEP_BLUE = "#2563EB";
const BLUE = "#3B82F6";

function Art({ children, size = 24 }: { children: React.ReactNode; size?: number | string }) {
  return (
    <Svg accessibilityElementsHidden height={size} importantForAccessibility="no" viewBox="0 0 48 48" width={size}>
      {children}
    </Svg>
  );
}

/** A badge at the bottom right, its colour and the white mark on it. */
function Badge({ fill, mark }: { fill: string; mark: string }) {
  return (
    <>
      <Circle cx={36} cy={35} fill={fill} r={10} stroke={WHITE} strokeWidth={2} />
      <Path d={mark} fill="none" stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
    </>
  );
}

type ReceiptPalette = { badge: string; coin: string; edge: string; fold: string; paper: string };

/** A receipt with a rupee coin and a line, and a tick badge. */
function Receipt({ palette, size }: { palette: ReceiptPalette; size?: number | string }) {
  return (
    <Art size={size}>
      <Path d="M7 4h22l7 7v31l-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2L7 42Z" fill={palette.paper} stroke={palette.edge} strokeLinejoin="round" strokeWidth={1.2} />
      <Path d="M29 4v7h7Z" fill={palette.fold} />
      <Circle cx={20} cy={17} fill={palette.coin} r={7} />
      <Path d="M17.2 13.8h5.6M17.2 16h5.6M18.1 13.8c3.4 0 3.4 4.4-.1 4.4l3.8 3.4" fill="none" stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} />
      <Rect fill={palette.coin} height={3} opacity={0.6} rx={1.5} width={14} x={12} y={28} />
      <Badge fill={palette.badge} mark="M31.4 35.2l3 3 5.4-5.6" />
    </Art>
  );
}

type BubblePalette = { band: string; body: string };

/** A speech bubble with a white exclamation mark. */
function Bubble({ palette, size }: { palette: BubblePalette; size?: number | string }) {
  return (
    <Art size={size}>
      <Path d="M10 5h28a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H21l-9 8v-8h-2a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z" fill={palette.body} />
      <Path d="M5 10a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v3H5Z" fill={palette.band} />
      <Path d="M24 11v10" stroke={WHITE} strokeLinecap="round" strokeWidth={3.6} />
      <Circle cx={24} cy={27} fill={WHITE} r={2.2} />
    </Art>
  );
}

type DoorPalette = { badge: string; floor: string; frame: string; panel: string };

const DOOR_IN = "M40.5 35h-9M35 31l-4 4 4 4";
const DOOR_OUT = "M31.5 35h9M37 31l4 4-4 4";

/** A door ajar in its frame on the floor line, its badge saying which way. */
function Door({ inward, palette, size }: { inward: boolean; palette: DoorPalette; size?: number | string }) {
  return (
    <Art size={size}>
      <Path d="M8 6h22v34H8Z" fill={palette.frame} />
      <Path d="M10 40V8.5l14 3.4V40Z" fill={palette.panel} />
      <Circle cx={21} cy={25} fill={WHITE} r={1.5} />
      <Path d="M5.3 41h27.4" stroke={palette.floor} strokeLinecap="round" strokeWidth={2.6} />
      <Badge fill={palette.badge} mark={inward ? DOOR_IN : DOOR_OUT} />
    </Art>
  );
}

const DOOR = { floor: "#9AA6B8", frame: "#DCE6F5", panel: "#2F6CD9" };

/** Money in: a receipt with a green rupee coin, and a tick. */
export function DigestPaymentsColorIcon({ size = 24 }: LucideProps) {
  return <Receipt palette={{ badge: "#1F9D63", coin: "#1F9D63", edge: "#9DB6E3", fold: "#C9D8F2", paper: "#E8F0FE" }} size={size} />;
}

/** Raised today: an amber speech bubble with a white exclamation mark. */
export function DigestConcernsColorIcon({ size = 24 }: LucideProps) {
  return <Bubble palette={{ band: "#E08E0B", body: "#F5A524" }} size={size} />;
}

/** Started today: a door, a green badge with the arrow going in. */
export function DigestMoveInsColorIcon({ size = 24 }: LucideProps) {
  return <Door inward palette={{ ...DOOR, badge: "#1F9D63" }} size={size} />;
}

/** Ending today: a door, a red badge with the arrow going out. */
export function DigestMoveOutsColorIcon({ size = 24 }: LucideProps) {
  return <Door inward={false} palette={{ ...DOOR, badge: "#E5484D" }} size={size} />;
}

/** The empty states' twins: the same shapes, all blue. */
export function DigestPaymentsBlueIcon({ size = 64 }: LucideProps) {
  return <Receipt palette={{ badge: BLUE, coin: BLUE, edge: DEEP_BLUE, fold: PALE_BLUE, paper: PALE_BLUE }} size={size} />;
}

export function DigestConcernsBlueIcon({ size = 64 }: LucideProps) {
  return <Bubble palette={{ band: DEEP_BLUE, body: BLUE }} size={size} />;
}

export function DigestMoveInsBlueIcon({ size = 64 }: LucideProps) {
  return <Door inward palette={{ badge: BLUE, floor: DEEP_BLUE, frame: PALE_BLUE, panel: DEEP_BLUE }} size={size} />;
}

export function DigestMoveOutsBlueIcon({ size = 64 }: LucideProps) {
  return <Door inward={false} palette={{ badge: BLUE, floor: DEEP_BLUE, frame: PALE_BLUE, panel: DEEP_BLUE }} size={size} />;
}
