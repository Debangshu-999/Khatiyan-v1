import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { LucideProps } from "lucide-react-native";
import Svg, { Path } from "react-native-svg";

/**
 * The tab switchers' icons in pairs (user, 2026-11-27): a selected tab shows
 * its icon filled, the others show THE SAME icon as an outline. They used to
 * pair a filled Material glyph with an unrelated lucide drawing, so a tab
 * changed shape, not just weight, when it was picked.
 */
function material(name: keyof typeof MaterialCommunityIcons.glyphMap, displayName: string) {
  function MaterialTabIcon({ color = "currentColor", size = 18 }: LucideProps) {
    // A touch larger: a glyph at the same size reads smaller than a lucide outline.
    return <MaterialCommunityIcons color={color} name={name} size={Number(size) + 1} />;
  }
  MaterialTabIcon.displayName = displayName;
  return MaterialTabIcon;
}

export const FilledPropertyTabIcon = material("home-city", "FilledPropertyTabIcon");
export const OutlinePropertyTabIcon = material("home-city-outline", "OutlinePropertyTabIcon");
export const FilledPersonTabIcon = material("account", "FilledPersonTabIcon");
export const OutlinePersonTabIcon = material("account-outline", "OutlinePersonTabIcon");
export const FilledPeopleTabIcon = material("account-group", "FilledPeopleTabIcon");
export const OutlinePeopleTabIcon = material("account-group-outline", "OutlinePeopleTabIcon");
export const FilledMapPinTabIcon = material("map-marker", "FilledMapPinTabIcon");
export const OutlineMapPinTabIcon = material("map-marker-outline", "OutlineMapPinTabIcon");

// Material has no outline train or cash, so these two are drawn here, the
// filled one from the outline's own shapes with the details cut out.

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
}

function circle(cx: number, cy: number, r: number) {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`;
}

const TRAIN_BODY = roundedRect(5, 2.5, 14, 15, 3.2);
const TRAIN_WINDOW = roundedRect(8, 5.5, 8, 5.5, 1.2);
const TRAIN_LIGHTS = `${circle(9, 14.2, 1.1)}${circle(15, 14.2, 1.1)}`;
const TRAIN_LEGS = "M8.5 18 6.5 21.5M15.5 18l2 3.5";

export function FilledTrainTabIcon({ color = "currentColor", size = 18 }: LucideProps) {
  return (
    <Svg height={Number(size) + 1} viewBox="0 0 24 24" width={Number(size) + 1}>
      <Path d={`${TRAIN_BODY}${TRAIN_WINDOW}${TRAIN_LIGHTS}`} fill={color} fillRule="evenodd" />
      <Path d={TRAIN_LEGS} fill="none" stroke={color} strokeLinecap="round" strokeWidth={2.2} />
    </Svg>
  );
}

export function OutlineTrainTabIcon({ color = "currentColor", size = 18 }: LucideProps) {
  return (
    <Svg height={Number(size) + 1} viewBox="0 0 24 24" width={Number(size) + 1}>
      <Path d={`${TRAIN_BODY}${TRAIN_WINDOW}`} fill="none" stroke={color} strokeLinejoin="round" strokeWidth={2} />
      <Path d={TRAIN_LIGHTS} fill={color} />
      <Path d={TRAIN_LEGS} fill="none" stroke={color} strokeLinecap="round" strokeWidth={2} />
    </Svg>
  );
}

const CASH_NOTE = roundedRect(2, 6, 20, 12, 2.2);
const CASH_COIN = circle(12, 12, 3);
const CASH_CORNERS = `${circle(6, 12, 0.9)}${circle(18, 12, 0.9)}`;

export function FilledCashTabIcon({ color = "currentColor", size = 18 }: LucideProps) {
  return (
    <Svg height={Number(size) + 1} viewBox="0 0 24 24" width={Number(size) + 1}>
      <Path d={`${CASH_NOTE}${CASH_COIN}${CASH_CORNERS}`} fill={color} fillRule="evenodd" />
    </Svg>
  );
}

export function OutlineCashTabIcon({ color = "currentColor", size = 18 }: LucideProps) {
  return (
    <Svg height={Number(size) + 1} viewBox="0 0 24 24" width={Number(size) + 1}>
      <Path d={`${CASH_NOTE}${CASH_COIN}`} fill="none" stroke={color} strokeLinejoin="round" strokeWidth={2} />
      <Path d={CASH_CORNERS} fill={color} />
    </Svg>
  );
}
