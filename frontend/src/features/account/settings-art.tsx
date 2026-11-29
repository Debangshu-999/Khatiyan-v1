import type { LucideProps } from "lucide-react-native";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { GenderPairIcon } from "@/components/gender-pair-icon";

/**
 * Account settings' row icons as flat colour vectors (user, 2026-11-27), in the
 * style of the Home digest art: solid shapes on a 48 grid, white details, no
 * tile behind them. Fixed colours, the same in light and dark. Shaped like
 * lucide icons so the rows take either: `color` and `strokeWidth` are ignored.
 */

const WHITE = "#FFFFFF";

function Art({ children, size = 36 }: { children: React.ReactNode; size?: LucideProps["size"] }) {
  return (
    // Hidden from screen readers on a View: the Svg on web passes those props to the DOM.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg height={size} viewBox="0 0 48 48" width={size}>
        {children}
      </Svg>
    </View>
  );
}

/** An envelope with its flap open over a letter. */
export function EnvelopeArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#DBEAFE" height={22} rx={2} width={26} x={11} y={6} />
      <Rect fill="#93C5FD" height={2.6} rx={1.3} width={14} x={17} y={12} />
      <Rect fill="#93C5FD" height={2.6} rx={1.3} width={10} x={17} y={17} />
      <Path d="M5 20 24 33 43 20v18a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z" fill="#3B82F6" />
      <Path d="M5 40 20 29M43 40 28 29" stroke="#2563EB" strokeLinecap="round" strokeWidth={2} />
      <Path d="M5 20 24 33 43 20" fill="none" stroke="#2563EB" strokeLinejoin="round" strokeWidth={2} />
    </Art>
  );
}

/** A keypad: nine white keys and an amber one. */
export function KeypadArt({ size }: LucideProps) {
  const keys = [
    [14, 12], [24, 12], [34, 12],
    [14, 22], [24, 22], [34, 22],
    [14, 32], [24, 32],
  ];
  return (
    <Art size={size}>
      <Rect fill="#6366F1" height={40} rx={9} width={36} x={6} y={4} />
      {keys.map(([cx, cy]) => (
        <Circle cx={cx} cy={cy} fill={WHITE} key={`${cx}-${cy}`} r={3.4} />
      ))}
      <Circle cx={34} cy={32} fill="#FBBF24" r={3.4} />
    </Art>
  );
}

/** A shield with a white keyhole. */
export function ShieldKeyArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Path d="M24 4 40 10v12c0 10.4-6.7 18.6-16 22-9.3-3.4-16-11.6-16-22V10Z" fill="#10B981" />
      <Path d="M24 4v40c9.3-3.4 16-11.6 16-22V10Z" fill="#059669" />
      <Circle cx={24} cy={20} fill={WHITE} r={4.6} />
      <Path d="M22 22.5h4l1.2 9.5h-6.4Z" fill={WHITE} />
    </Art>
  );
}

/** A phone with a lit screen. */
export function PhoneArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#0EA5E9" height={42} rx={7} width={26} x={11} y={3} />
      <Rect fill="#E0F2FE" height={30} rx={2.5} width={20} x={14} y={8} />
      <Rect fill="#7DD3FC" height={4} rx={2} width={14} x={17} y={12} />
      <Rect fill="#BAE6FD" height={10} rx={2} width={14} x={17} y={19} />
      <Rect fill={WHITE} height={2.4} rx={1.2} width={8} x={20} y={40.2} />
    </Art>
  );
}

/** A globe, for a browser session. */
export function GlobeArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Circle cx={24} cy={24} fill="#3B82F6" r={19} />
      <Path d="M24 5c-6 5-8 12-8 19s2 14 8 19c6-5 8-12 8-19S30 10 24 5Z" fill="#60A5FA" />
      <Path d="M5.5 19h37M5.5 29h37M24 5v38" fill="none" stroke={WHITE} strokeLinecap="round" strokeWidth={2} />
      <Path d="M24 5c-6 5-8 12-8 19s2 14 8 19M24 5c6 5 8 12 8 19s-2 14-8 19" fill="none" stroke={WHITE} strokeWidth={2} />
    </Art>
  );
}

/** A laptop, open. */
export function LaptopArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#475569" height={26} rx={3} width={34} x={7} y={8} />
      <Rect fill="#E2E8F0" height={20} rx={1.5} width={28} x={10} y={11} />
      <Rect fill="#94A3B8" height={4} rx={2} width={16} x={13} y={14} />
      <Path d="M3 36h42l-3 5H6Z" fill="#334155" />
    </Art>
  );
}

/** A tablet. */
export function TabletArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#8B5CF6" height={40} rx={6} width={34} x={7} y={4} />
      <Rect fill="#EDE9FE" height={30} rx={2} width={28} x={10} y={8} />
      <Rect fill="#C4B5FD" height={5} rx={2.5} width={18} x={15} y={13} />
      <Circle cx={24} cy={41} fill={WHITE} r={1.6} />
    </Art>
  );
}

/** A desktop monitor on a stand. */
export function MonitorArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#475569" height={28} rx={3} width={40} x={4} y={5} />
      <Rect fill="#E2E8F0" height={22} rx={1.5} width={34} x={7} y={8} />
      <Path d="M20 33h8l2 7H18Z" fill="#334155" />
      <Rect fill="#334155" height={3} rx={1.5} width={20} x={14} y={40} />
    </Art>
  );
}

/** A bell with a red badge. */
export function BellArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Path d="M24 6c-7.2 0-12 5.6-12 12.6v8.8L7.5 34h33L36 27.4v-8.8C36 11.6 31.2 6 24 6Z" fill="#F59E0B" />
      <Path d="M24 6c7.2 0 12 5.6 12 12.6v8.8l4.5 6.6H24Z" fill="#D97706" />
      <Path d="M18.5 37a5.5 5.5 0 0 0 11 0Z" fill="#B45309" />
      <Path d="M16.5 19c0-4 2.6-7 6-7.6" fill="none" stroke="#FDE68A" strokeLinecap="round" strokeWidth={2.4} />
      <Circle cx={36.5} cy={10.5} fill="#EF4444" r={6} stroke={WHITE} strokeWidth={2} />
    </Art>
  );
}

/**
 * A bug seen from the front, tilted left, in the notification bell's ambers, for
 * Report a problem (user, 2026-11-28: simpler, same colours as the bell).
 */
export function BugArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <G rotation={-20} origin="24, 24">
        <Path d="M12 20l-6-3M11.5 28H5M12 35l-6 4M36 20l6-3M36.5 28H43M36 35l6 4" stroke="#B45309" strokeLinecap="round" strokeWidth={3} />
        <Path d="M20 10l-3-4M28 10l3-4" stroke="#B45309" strokeLinecap="round" strokeWidth={2.6} />
        <Circle cx={24} cy={14} fill="#B45309" r={6} />
        <Path d="M24 17c7 0 12 5.5 12 13s-5 13-12 13-12-5.5-12-13 5-13 12-13Z" fill="#F59E0B" />
        <Path d="M24 17c7 0 12 5.5 12 13s-5 13-12 13Z" fill="#D97706" />
        <Path d="M17.5 25.5c1-2.4 2.8-4 5-4.6" fill="none" stroke="#FDE68A" strokeLinecap="round" strokeWidth={2.4} />
      </G>
    </Art>
  );
}

/** A crescent moon and two stars. */
export function MoonArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Path d="M30 6.5A18.5 18.5 0 1 0 41.5 34 15 15 0 0 1 30 6.5Z" fill="#6366F1" />
      <Path d="M17 14a15 15 0 0 0 4.8 25.6A18.5 18.5 0 0 1 17 14Z" fill="#818CF8" />
      <Path d="M36 8l1.5 3.5L41 13l-3.5 1.5L36 18l-1.5-3.5L31 13l3.5-1.5Z" fill="#FBBF24" />
      <Circle cx={42} cy={24} fill="#FBBF24" r={2} />
    </Art>
  );
}

/** The app's own mark on a navy tile, for the app version row. */
export function AppMarkArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#14315F" height={42} rx={10} width={42} x={3} y={3} />
      <Path d="M11 21l6-3v19h-6Z" fill="#7E9BC2" />
      <Path d="M18.5 15 27 10.5V37h-8.5Z" fill={WHITE} />
      <Path d="M28.5 15.5l5.5 2.8V22l-5.5 0Z" fill="#7E9BC2" />
      <Path d="M24.5 37V28.5L31 22.7l6.5 5.8V37" fill="none" stroke="#14315F" strokeLinejoin="miter" strokeWidth={5} />
      <Path d="M24.5 37V28.5L31 22.7l6.5 5.8V37" fill="none" stroke={WHITE} strokeLinejoin="miter" strokeWidth={2.4} />
      <Rect fill="#F5B544" height={3.6} rx={0.8} width={3.6} x={29.2} y={29} />
    </Art>
  );
}

/** A red map pin over its shadow, for an address. */
export function MapPinArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Path d="M24 40c-6 0-12 1.3-12 3s6 3 12 3 12-1.3 12-3-6-3-12-3Z" fill="#CBD5E1" />
      <Path d="M24 3C16 3 9.5 9.3 9.5 17.2 9.5 28 24 43 24 43s14.5-15 14.5-25.8C38.5 9.3 32 3 24 3Z" fill="#EF4444" />
      <Path d="M24 3c8 0 14.5 6.3 14.5 14.2C38.5 28 24 43 24 43Z" fill="#DC2626" />
      <Circle cx={24} cy={17} fill={WHITE} r={6} />
    </Art>
  );
}

/** A teal tag with a white hash, for a PIN code. */
export function PostcodeArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#14B8A6" height={36} rx={9} width={36} x={6} y={6} />
      <Path d="M6 24h36v9a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9Z" fill="#0D9488" />
      <Path d="M20 14l-3 20M31 14l-3 20M14.5 20.5h21M13 28h21" fill="none" stroke={WHITE} strokeLinecap="round" strokeWidth={3.2} />
    </Art>
  );
}

/** A green phone handset ringing, for a phone number (not the whole device). */
export function HandsetArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <G transform="scale(2)">
        <Path
          d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
          fill="#10B981"
        />
        <Path d="M14.05 2a9 9 0 0 1 8 7.94M14.05 6A5 5 0 0 1 18 10" fill="none" stroke="#34D399" strokeLinecap="round" strokeWidth={1.8} />
      </G>
    </Art>
  );
}

/** One person, blue, for a name (2026-11-28). */
export function PersonArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Circle cx={24} cy={16} fill="#3B82F6" r={9} />
      <Path d="M8 42c0-9 7.2-15 16-15s16 6 16 15Z" fill="#2563EB" />
      <Path d="M24 27c8.8 0 16 6 16 15H24Z" fill="#1D4ED8" />
      <Circle cx={21} cy={13.5} fill="#93C5FD" r={2.6} />
    </Art>
  );
}

/** Two people, teal and amber, for a team of staff. */
export function TeamArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Circle cx={31} cy={15} fill="#F59E0B" r={6.5} />
      <Path d="M20 40c0-7 5-12 11-12s11 5 11 12Z" fill="#F59E0B" />
      <Circle cx={18} cy={17} fill="#0D9488" r={7.5} />
      <Path d="M5 42c0-8 5.8-13.5 13-13.5S31 34 31 42Z" fill="#14B8A6" />
    </Art>
  );
}

/** A stack of payslips with a clock, for pay history. */
export function PayHistoryArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#C7D2FE" height={30} rx={4} width={24} x={14} y={4} />
      <Path d="M8 10a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v28l-3.5-2.5L25 38l-3.5-2.5L18 38l-3.5-2.5L11 38l-3 2Z" fill="#6366F1" />
      <Rect fill={WHITE} height={2.6} rx={1.3} width={14} x={13} y={13} />
      <Rect fill="#C7D2FE" height={2.6} rx={1.3} width={10} x={13} y={19} />
      <Rect fill="#C7D2FE" height={2.6} rx={1.3} width={12} x={13} y={25} />
      <Circle cx={35} cy={34} fill="#F59E0B" r={9} />
      <Circle cx={35} cy={34} fill={WHITE} r={6.4} />
      <Path d="M35 30.5V34l2.4 1.6" fill="none" stroke="#B45309" strokeLinecap="round" strokeWidth={1.9} />
    </Art>
  );
}

/** A green wallet with a gold coin, for pay. */
export function WalletArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#16A34A" height={30} rx={6} width={40} x={4} y={12} />
      <Path d="M8 12 32 5a3 3 0 0 1 3.7 2.1L37 12Z" fill="#4ADE80" />
      <Rect fill="#15803D" height={12} rx={4} width={14} x={30} y={21} />
      <Circle cx={36} cy={27} fill="#FBBF24" r={3.4} />
    </Art>
  );
}

/** A pink gift box with a gold ribbon, for benefits. */
export function GiftArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#EC4899" height={22} rx={3} width={34} x={7} y={22} />
      <Rect fill="#F472B6" height={9} rx={2.5} width={40} x={4} y={14} />
      <Rect fill="#FBBF24" height={30} width={6} x={21} y={14} />
      <Path d="M24 14c-4-7-12-7-12-2 0 3 6 2 12 2Zm0 0c4-7 12-7 12-2 0 3-6 2-12 2Z" fill="#F59E0B" />
    </Art>
  );
}

/** A navy briefcase with a gold clasp, for employment. */
export function BriefcaseArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Path d="M17 12a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3h-4v-3h-6v3h-4Z" fill="#475569" />
      <Rect fill="#1E3A8A" height={28} rx={5} width={40} x={4} y={14} />
      <Rect fill="#2563EB" height={10} rx={3} width={40} x={4} y={14} />
      <Rect fill="#FBBF24" height={7} rx={2} width={8} x={20} y={21} />
    </Art>
  );
}

/** An amber ID card with a face and two lines, for the account reference. */
export function IdCardArt({ size }: LucideProps) {
  return (
    <Art size={size}>
      <Rect fill="#F59E0B" height={32} rx={6} width={42} x={3} y={8} />
      <Rect fill="#D97706" height={8} rx={0} width={42} x={3} y={8} />
      <Path d="M3 14a6 6 0 0 1 6-6h30a6 6 0 0 1 6 6v2H3Z" fill="#D97706" />
      <Circle cx={15} cy={25} fill={WHITE} r={4.4} />
      <Path d="M8.5 35c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6Z" fill={WHITE} />
      <Rect fill={WHITE} height={3} rx={1.5} width={14} x={25} y={22} />
      <Rect fill="#FDE68A" height={3} rx={1.5} width={10} x={25} y={29} />
    </Art>
  );
}

/**
 * The Identity fields' label icons (user, 2026-11-27). A field draws its label
 * icon at 15, too small for colour art, so these draw at their own size and
 * ignore the one passed.
 */
const LABEL_ART = 22;

export function AddressLabelArt() {
  return <MapPinArt size={LABEL_ART} />;
}

export function PostcodeLabelArt() {
  return <PostcodeArt size={LABEL_ART} />;
}

export function BirthdayLabelArt() {
  return <ColorCalendarIcon size={LABEL_ART} />;
}

export function GenderLabelArt() {
  return <GenderPairIcon size={LABEL_ART} />;
}
