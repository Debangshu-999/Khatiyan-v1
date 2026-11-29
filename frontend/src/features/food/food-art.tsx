import type { ReactNode } from "react";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

import type { FoodProfileCategory } from "@/store/services/food-api";

/**
 * The Meals screen's colour drawings (user, 2026-11-22): the four stat cards and
 * the six profile categories, flat colours on a 48 grid, in the style of the app's
 * other vector art.
 */
function Frame({ children, size }: { children: ReactNode; size: number }) {
  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      {children}
    </Svg>
  );
}

// ---------- The four stat cards ----------

/** Food profiles: a silver cloche on its plate. */
export function FoodProfilesArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={24} cy={11} fill="#5E6678" r={3} />
      <Path d="M6 34a18 18 0 0 1 36 0Z" fill="#C3C9D6" />
      <Path d="M12 30a12 12 0 0 1 8-10" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.4} />
      <Rect fill="#8B93A5" height={5} rx={2.5} width={42} x={3} y={34} />
      <Rect fill="#5E6678" height={3} rx={1.5} width={30} x={9} y={40} />
    </Frame>
  );
}

/** Food items: a blue bowl of rice with steam. */
export function FoodItemsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M17 6c-2 3 2 5 0 8M24 4c-2 3 2 5 0 8M31 6c-2 3 2 5 0 8" fill="none" stroke="#9DB6E3" strokeLinecap="round" strokeWidth={2.2} />
      <Ellipse cx={24} cy={21} fill="#F1E9DD" rx={18} ry={5} />
      <Path d="M5 21h38a19 19 0 0 1-38 0Z" fill="#2F6CD9" />
      <Path d="M5 21h38" stroke="#1E4FA8" strokeWidth={2} />
      <Rect fill="#1E4FA8" height={4} rx={2} width={14} x={17} y={39} />
    </Frame>
  );
}

/** Subscriptions: two people and a green tick. */
export function SubscriptionsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={30} cy={14} fill="#F6C9A4" r={6} />
      <Path d="M20 38c0-7 4.5-11 10-11s10 4 10 11Z" fill="#0D9488" />
      <Circle cx={16} cy={16} fill="#F6C9A4" r={6.5} />
      <Path d="M4 42c0-8 5-12 12-12s12 4 12 12Z" fill="#2F6CD9" />
      <Circle cx={38} cy={36} fill="#1F9D63" r={8} stroke="#FFFFFF" strokeWidth={2} />
      <Path d="M34.6 36.2l2.4 2.4 4.4-4.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
    </Frame>
  );
}

/** Not serving: a plate with a red no badge. */
export function NotServingArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={22} cy={24} fill="#DCE6F5" r={17} />
      <Circle cx={22} cy={24} fill="#FFFFFF" r={11} stroke="#C9D8F2" strokeWidth={2} />
      <Circle cx={37} cy={35} fill="#E5484D" r={9} stroke="#FFFFFF" strokeWidth={2} />
      <Path d="M32.6 35h8.8" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.8} />
    </Frame>
  );
}

// ---------- The six categories ----------

/** The Indian vegetarian mark: a green square with a green dot. */
function VegArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#FFFFFF" height={36} rx={6} stroke="#1F9D63" strokeWidth={4} width={36} x={6} y={6} />
      <Circle cx={24} cy={24} fill="#1F9D63" r={9} />
    </Frame>
  );
}

/** The Indian non-vegetarian mark: a brown square with a brown triangle. */
function NonVegArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#FFFFFF" height={36} rx={6} stroke="#A5371B" strokeWidth={4} width={36} x={6} y={6} />
      <Path d="M24 14l10 18H14Z" fill="#A5371B" strokeLinejoin="round" />
    </Frame>
  );
}

/** Jain (user, 2026-11-22): the Jain emblem, a raised saffron palm with a wheel on it. */
function JainArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M14 44V24c0-1.7 1.3-3 3-3s3 1.3 3 3v-12c0-1.7 1.3-3 3-3s3 1.3 3 3v10-13c0-1.7 1.3-3 3-3s3 1.3 3 3v13-9c0-1.7 1.3-3 3-3s3 1.3 3 3v19c0 6-3 11-8 13H14Z" fill="#F08A24" />
      <Path d="M8 30c0-2 1.4-3.4 3-3.4s3 1.4 3 3.4v8" fill="#F08A24" />
      <Circle cx={26} cy={31} fill="#FFFFFF" r={6.4} />
      <Circle cx={26} cy={31} fill="none" r={4.4} stroke="#B4540C" strokeWidth={1.4} />
      <Path d="M26 26.6v8.8M21.6 31h8.8M22.9 27.9l6.2 6.2M29.1 27.9l-6.2 6.2" stroke="#B4540C" strokeLinecap="round" strokeWidth={1.1} />
    </Frame>
  );
}

/** Eggetarian: a fried egg. */
function EggArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M24 6c8 0 10 6 15 9s4 13-2 17-8 10-15 10S9 38 7 31s1-13 5-17 4-8 12-8Z" fill="#FFFFFF" stroke="#E4D7C2" strokeWidth={2} />
      <Circle cx={23} cy={24} fill="#F5A524" r={8} />
      <Circle cx={20.5} cy={21.5} fill="#FFD27A" r={2.4} />
    </Frame>
  );
}

/** Pescatarian: a blue fish. */
function FishArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M6 24c6-9 16-12 26-6l8-7v26l-8-7c-10 6-20 3-26-6Z" fill="#2F6CD9" />
      <Path d="M20 17c3 4 3 10 0 14" fill="none" stroke="#1E4FA8" strokeLinecap="round" strokeWidth={2} />
      <Circle cx={12} cy={22} fill="#FFFFFF" r={2.2} />
    </Frame>
  );
}

/** Other: a plate with a fork and knife. */
function OtherArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={24} cy={24} fill="#DCE6F5" r={15} />
      <Circle cx={24} cy={24} fill="#FFFFFF" r={10} stroke="#C9D8F2" strokeWidth={2} />
      <Path d="M3 9v8M5.5 9v8M8 9v8M3 16c0 2.2 1.1 3.4 2.5 3.4S8 18.2 8 16M5.5 19v22" fill="none" stroke="#5E6678" strokeLinecap="round" strokeWidth={1.8} />
      <Path d="M44.5 9c-2.6 1.2-3.8 5.4-3.8 9.8V22h3.8Z" fill="#9AA6B8" stroke="#5E6678" strokeLinejoin="round" strokeWidth={1.2} />
      <Path d="M42.6 22v19" stroke="#5E6678" strokeLinecap="round" strokeWidth={2.6} />
    </Frame>
  );
}

const CATEGORY_ART: Record<FoodProfileCategory, ({ size }: { size: number }) => ReactNode> = {
  EGGETARIAN: EggArt,
  JAIN: JainArt,
  NON_VEG: NonVegArt,
  OTHER: OtherArt,
  PESCATARIAN: FishArt,
  VEG: VegArt,
};

/** A category's drawing; Other's for a profile without one. */
export function FoodCategoryArt({ category, size }: { category: FoodProfileCategory | null; size: number }) {
  const Art = category ? CATEGORY_ART[category] : OtherArt;
  return <Art size={size} />;
}

/** Manage Meals (user, 2026-11-22): a white chef's hat, its puffs outlined, on an orange band. */
export function ChefHatArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M12 30c-5 0-8-4-8-8.5S7.6 13 12.5 13c1-5.5 5.6-9 11.5-9s10.5 3.5 11.5 9c4.9 0 8.5 3.6 8.5 8.5S41 30 36 30Z" fill="#FFFFFF" stroke="#D9C7AE" strokeLinejoin="round" strokeWidth={2} />
      <Path d="M19 18c0-2.5 1.5-4.5 4-5.4M31 20c1-2.2 3-3.4 5.2-3.2" fill="none" stroke="#EADFCF" strokeLinecap="round" strokeWidth={2} />
      <Rect fill="#FFFFFF" height={9} stroke="#D9C7AE" strokeWidth={2} width={26} x={11} y={29} />
      <Rect fill="#F08A24" height={6} rx={2} width={28} x={10} y={37} />
      <Path d="M18 31v6M24 31v6M30 31v6" stroke="#EADFCF" strokeLinecap="round" strokeWidth={1.6} />
    </Frame>
  );
}
