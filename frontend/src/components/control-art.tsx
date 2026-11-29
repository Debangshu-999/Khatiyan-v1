import { forwardRef, type ReactNode } from "react";
import type { LucideProps } from "lucide-react-native";
import Svg, { Ellipse, Circle, G, Path, Rect } from "react-native-svg";

/**
 * Tenancy control, Billing control and Concern queues as coloured vector icons
 * (user, 2026-11-14), in the style of the Manage tab and Home tools: flat
 * colours, one shade, no plain white parts so they stand on a white card. Each
 * takes a Lucide icon's props so the cards that drew outlines can draw these:
 * the size is used, the colour and stroke are the drawing's own. A 48 grid.
 */
function art(name: string, draw: ReactNode) {
  const Icon = forwardRef<SVGSVGElement, LucideProps>(function ControlArt({ size = 40 }, _ref) {
    const box = typeof size === "number" ? size : Number(size) || 40;
    return (
      <Svg height={box} viewBox="0 0 48 48" width={box}>
        {draw}
      </Svg>
    );
  });
  Icon.displayName = name;
  return Icon;
}

const SKIN = "#F6C9A4";
const HAIR = "#2B2F45";
const PAPER = "#E8F0FE";
const PAPER_EDGE = "#9DB6E3";
const GREEN = "#1F9D63";
const RED = "#E5484D";
const AMBER = "#F5A524";
const BLUE = "#2F6CD9";
const VIOLET = "#7C3AED";
const TEAL = "#0D9488";
const ORANGE = "#EA580C";

/** A person, head and shoulders, on the left of the box. */
const person = (shirt: string) => (
  <>
    <Path d="M4 42c0-8.8 6-14.4 13.5-14.4S31 33.2 31 42Z" fill={shirt} />
    <Circle cx={17.5} cy={16} fill={SKIN} r={7.6} />
    <Path d="M9.9 15.4c-.3-5.6 3.3-8.9 7.6-8.9s8 3.3 7.6 8.4c-1.5-2.6-4.3-3.7-7.6-3.7s-5.9 1.2-7.6 4.2Z" fill={HAIR} />
  </>
);

/** A round badge at the bottom right, its colour and what is drawn on it. */
const badge = (fill: string, glyph: ReactNode, cx = 36, cy = 34) => (
  <>
    <Circle cx={cx} cy={cy} fill={fill} r={9.5} />
    <G transform={`translate(${cx} ${cy})`}>{glyph}</G>
  </>
);
const tick = <Path d="M-4.4 0.2l2.9 2.9 5.6-5.8" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />;
const plus = <Path d="M0-4.6v9.2M-4.6 0h9.2" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.6} />;
const cross = <Path d="M-3.6-3.6l7.2 7.2M3.6-3.6l-7.2 7.2" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.6} />;
const clockFace = (hand: string) => (
  <>
    <Circle fill="#FFF4E0" r={6.4} />
    <Path d="M0-4v4.2l2.8 1.8" fill="none" stroke={hand} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
  </>
);

/** A door ajar in its frame, on the floor line. */
const door = (panel: string) => (
  <>
    <Rect fill="#DCE6F5" height={34} rx={2} width={20} x={14} y={7} />
    <Path d="M16 41V9.5l13 3.2V41Z" fill={panel} />
    <Circle cx={26} cy={26} fill="#FFFFFF" opacity={0.85} r={1.4} />
    <Rect fill="#9AA6B8" height={2.6} rx={1.3} width={36} x={6} y={40.6} />
  </>
);

/** A receipt with a torn foot and its lines. */
const receipt = (lines: string) => (
  <>
    <Path d="M7 5h24l7 7v31l-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2-3.1-2.2-3.1 2.2L7 43Z" fill={PAPER} stroke={PAPER_EDGE} strokeLinejoin="round" strokeWidth={1.2} />
    <Path d="M31 5v7h7Z" fill="#C9D8F2" />
    <Rect fill={lines} height={3} rx={1.5} width={16} x={12} y={16} />
    <Rect fill={lines} height={3} rx={1.5} opacity={0.7} width={12} x={12} y={23} />
    <Rect fill={lines} height={3} rx={1.5} opacity={0.5} width={14} x={12} y={30} />
  </>
);

/** A page with lines, for documents and concerns. */
const page = (edge: string, lines: string) => (
  <>
    <Path d="M9 4h20l9 9v29a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" fill={PAPER} stroke={edge} strokeLinejoin="round" strokeWidth={1.2} />
    <Path d="M29 4v9h9Z" fill="#C9D8F2" />
    <Rect fill={lines} height={3} rx={1.5} width={18} x={12} y={18} />
    <Rect fill={lines} height={3} rx={1.5} opacity={0.7} width={14} x={12} y={25} />
    <Rect fill={lines} height={3} rx={1.5} opacity={0.5} width={10} x={12} y={32} />
  </>
);

// ---------- Tenancy control ----------

export const ActiveTenancyArt = art("ActiveTenancyArt", <>{person(BLUE)}{badge(GREEN, tick)}</>);
export const OnNoticeTenancyArt = art("OnNoticeTenancyArt", <>{person(TEAL)}{badge(AMBER, clockFace("#9A5B07"))}</>);
export const StartedTenancyArt = art("StartedTenancyArt", (
  <>
    {door(BLUE)}
    <Path d="M2 26h13" stroke={GREEN} strokeLinecap="round" strokeWidth={3.4} />
    <Path d="M11 20.5l6.5 5.5-6.5 5.5Z" fill={GREEN} />
  </>
));
export const EndedTenancyArt = art("EndedTenancyArt", (
  <>
    {door("#64748B")}
    <Path d="M28 26h13" stroke={RED} strokeLinecap="round" strokeWidth={3.4} />
    <Path d="M38 20.5l6.5 5.5-6.5 5.5Z" fill={RED} />
  </>
));
export const CreateTenancyArt = art("CreateTenancyArt", <>{person(BLUE)}{badge(GREEN, plus)}</>);
export const ExitRequestArt = art("ExitRequestArt", (
  <>
    {door(AMBER)}
    <Path d="M28 26h13" stroke={ORANGE} strokeLinecap="round" strokeWidth={3.4} />
    <Path d="M38 20.5l6.5 5.5-6.5 5.5Z" fill={ORANGE} />
  </>
));
export const RoomChangeArt = art("RoomChangeArt", (
  <>
    {/* Two beds, one above the other, with the swap between them. */}
    <Rect fill={VIOLET} height={10} rx={1.5} width={3} x={4} y={6} />
    <Rect fill="#C4B5FD" height={4.4} rx={2} width={20} x={7} y={9.6} />
    <Rect fill={VIOLET} height={4} rx={1.5} width={24} x={4} y={13.6} />
    <Rect fill={TEAL} height={10} rx={1.5} width={3} x={20} y={30} />
    <Rect fill="#99F6E4" height={4.4} rx={2} width={20} x={23} y={33.6} />
    <Rect fill={TEAL} height={4} rx={1.5} width={24} x={20} y={37.6} />
    <Path d="M33 8h7v12" fill="none" stroke={ORANGE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
    <Path d="M35.5 18h9l-4.5 6Z" fill={ORANGE} />
    <Path d="M15 40H8V28" fill="none" stroke={ORANGE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
    <Path d="M12.5 30h-9L8 24Z" fill={ORANGE} />
  </>
));
/**
 * Requests passed round in turn (user, 2026-11-22): Room change's drawing, the two
 * beds swapped for two people, with the same orange arrows between them.
 */
export const AssignTurnsArt = art("AssignTurnsArt", (
  <>
    <G transform="translate(1 1) scale(0.58)">{person(VIOLET)}</G>
    <G transform="translate(19.5 21) scale(0.58)">{person(TEAL)}</G>
    {/* One arrow, a little low, headed at both ends (user, 2026-11-22). */}
    <G transform="translate(0 3)">
      <Path d="M14 40H8V28" fill="none" stroke={ORANGE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
      <Path d="M12.5 30h-9L8 24Z" fill={ORANGE} />
      <Path d="M13 35.5v9l6-4.5Z" fill={ORANGE} />
    </G>
  </>
));
export const TenancyHistoryArt = art("TenancyHistoryArt", <>{page(PAPER_EDGE, BLUE)}{badge(VIOLET, clockFace("#4C1D95"), 37, 36)}</>);
export const UpcomingExitsArt = art("UpcomingExitsArt", (
  <>
    <Rect fill="#FDE2E2" height={34} rx={5} width={34} x={4} y={8} />
    <Path d="M4 13a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v4H4Z" fill={RED} />
    {[12, 21, 30].map((x) => <Rect fill="#9AA6B8" height={8} key={x} rx={1.5} width={3} x={x - 1.5} y={4} />)}
    {[[10, 23], [18, 23], [26, 23], [10, 31], [18, 31]].map(([x, y]) => <Rect fill="#F8B4B4" height={5} key={`${x}${y}`} rx={1} width={5} x={x} y={y} />)}
    <Circle cx={37} cy={36} fill={ORANGE} r={9.5} />
    <Path d="M32.4 36h8" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.6} />
    <Path d="M38.2 32.4l3.6 3.6-3.6 3.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
  </>
));

// ---------- Billing control ----------

export const BillingCyclesArt = art("BillingCyclesArt", (
  <>
    {receipt(BLUE)}
    {badge(GREEN, (
      <>
        <Path d="M-4.6-1A4.8 4.8 0 0 1 3.6-3.2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.2} />
        <Path d="M4.6 1A4.8 4.8 0 0 1-3.6 3.2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.2} />
        <Path d="M2.2-5.8l2.6 2.2-3 1.6Z" fill="#FFFFFF" />
        <Path d="M-2.2 5.8l-2.6-2.2 3-1.6Z" fill="#FFFFFF" />
      </>
    ), 37, 36)}
  </>
));
export const OverdueBillArt = art("OverdueBillArt", <>{receipt(RED)}{badge(RED, clockFace("#9B1C1C"), 37, 36)}</>);
export const OtherBillsArt = art("OtherBillsArt", (
  <>
    <Path d="M13 2h22l6 6v26H13Z" fill="#FDE9C4" stroke="#E2A646" strokeLinejoin="round" strokeWidth={1.2} />
    {receipt(AMBER)}
  </>
));
export const PaidBillArt = art("PaidBillArt", <>{receipt(GREEN)}{badge(GREEN, tick, 37, 36)}</>);
export const UnpaidBillArt = art("UnpaidBillArt", <>{receipt(AMBER)}{badge(RED, cross, 37, 36)}</>);

/** A badge with a coloured ring round it (user, 2026-11-27: the bill tickets' states). */
const ringedBadge = (fill: string, ring: string, glyph: ReactNode, cx = 37, cy = 36) => (
  <>
    <Circle cx={cx} cy={cy} fill={fill} r={9} stroke={ring} strokeWidth={2.4} />
    <G transform={`translate(${cx} ${cy})`}>{glyph}</G>
  </>
);

// The bill tickets' own states (user, 2026-11-27). The summary tiles keep the arts above.
/** Not due yet: a clock blue through and through, on a blue-lined bill (user, 2026-11-28). */
export const UpcomingBillArt = art("UpcomingBillArt", (
  <>
    {receipt(BLUE)}
    <Circle cx={37} cy={36} fill={BLUE} r={9.5} />
    <G transform="translate(37 36)">
      <Circle fill="#DBEAFE" r={6.4} />
      <Path d="M0-4v4.2l2.8 1.8" fill="none" stroke={BLUE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
    </G>
  </>
));
/** Unpaid, not yet overdue: a yellow clock, no cross (user, 2026-11-28). */
export const UnpaidBillTicketArt = art("UnpaidBillTicketArt", <>{receipt(AMBER)}{badge(AMBER, clockFace("#9A5B07"), 37, 36)}</>);
/** Overdue: a yellow clock with a red ring. */
export const OverdueBillTicketArt = art("OverdueBillTicketArt", <>{receipt(RED)}{ringedBadge(AMBER, RED, clockFace("#9A5B07"))}</>);
/** Paid, but after the due date: a green tick with a yellow ring. */
export const LatePaidBillArt = art("LatePaidBillArt", <>{receipt(GREEN)}{ringedBadge(GREEN, AMBER, tick)}</>);
export const DiscountArt = art("DiscountArt", (
  <>
    {/* A scalloped tag with the per cent sign. */}
    {Array.from({ length: 12 }, (_, i) => {
      const angle = (i * Math.PI) / 6;
      return <Circle cx={24 + Math.cos(angle) * 15} cy={24 + Math.sin(angle) * 15} fill={VIOLET} key={i} r={5} />;
    })}
    <Circle cx={24} cy={24} fill={VIOLET} r={16} />
    <Circle cx={18.5} cy={18.5} fill="#FFFFFF" r={3} />
    <Circle cx={29.5} cy={29.5} fill="#FFFFFF" r={3} />
    <Path d="M30 17.5 18 30.5" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={3} />
  </>
));

// ---------- Concern queues ----------

export const OpenConcernArt = art("OpenConcernArt", <>{page(PAPER_EDGE, BLUE)}{badge(AMBER, <Path d="M0-4.6v5M0 3.6v.4" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.8} />, 37, 36)}</>);
export const InReviewConcernArt = art("InReviewConcernArt", (
  <>
    {page(PAPER_EDGE, VIOLET)}
    <Circle cx={31} cy={31} fill="#EDE4FF" r={8} stroke={VIOLET} strokeWidth={3.4} />
    <Path d="M37 37l7 7" stroke={VIOLET} strokeLinecap="round" strokeWidth={4} />
  </>
));
export const InProgressConcernArt = art("InProgressConcernArt", (
  <>
    {Array.from({ length: 8 }, (_, i) => (
      <Rect fill={ORANGE} height={10} key={i} rx={2} transform={`rotate(${i * 45} 24 24)`} width={8} x={20} y={4} />
    ))}
    <Circle cx={24} cy={24} fill={ORANGE} r={14} />
    <Circle cx={24} cy={24} fill="#FFE7D6" r={6} />
  </>
));
export const EscalatedConcernArt = art("EscalatedConcernArt", (
  <>
    <Circle cx={24} cy={24} fill="#FDE2E2" r={20} />
    <Path d="M24 36V14" stroke={RED} strokeLinecap="round" strokeWidth={4.4} />
    <Path d="M13.5 22 24 10.5 34.5 22Z" fill={RED} />
  </>
));
export const ResolvedConcernArt = art("ResolvedConcernArt", (
  <>
    <Circle cx={24} cy={24} fill={GREEN} r={20} />
    <Path d="M14.5 24.5l6.5 6.5 12.5-13" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4.2} />
  </>
));
export const ReopenedConcernArt = art("ReopenedConcernArt", (
  <>
    <Path d="M8.5 20A16 16 0 0 1 37 13" fill="none" stroke={TEAL} strokeLinecap="round" strokeWidth={4.4} />
    <Path d="M33 5.5l7.5 9.5-11 2.5Z" fill={TEAL} />
    <Path d="M39.5 28A16 16 0 0 1 11 35" fill="none" stroke={AMBER} strokeLinecap="round" strokeWidth={4.4} />
    <Path d="M15 42.5 7.5 33l11-2.5Z" fill={AMBER} />
  </>
));

// ---------- Staff ----------

/** Past employees (user, 2026-11-14; was a picture): two of the team, one gone grey, and a violet clock. */
export const PastEmployeesArt = art("PastEmployeesArt", (
  <>
    <G transform="translate(12 -2)">
      <Path d="M4 42c0-8.8 6-14.4 13.5-14.4S31 33.2 31 42Z" fill="#94A3B8" />
      <Circle cx={17.5} cy={16} fill="#E2D3C4" r={7.6} />
      <Path d="M9.9 15.4c-.3-5.6 3.3-8.9 7.6-8.9s8 3.3 7.6 8.4c-1.5-2.6-4.3-3.7-7.6-3.7s-5.9 1.2-7.6 4.2Z" fill="#64748B" />
    </G>
    <G transform="translate(-4 4)">{person(BLUE)}</G>
    {badge(VIOLET, clockFace("#4C1D95"), 38, 37)}
  </>
));

// ---------- Profit and loss ----------

/** Income (user, 2026-11-14): a green wallet with a gold rupee coin going in. */
export const IncomeArt = art("IncomeArt", (
  <>
    <Rect fill="#15803D" height={26} rx={5} width={38} x={4} y={16} />
    <Path d="M8 16 30 7.5a3 3 0 0 1 3.8 1.8L36 16Z" fill="#86EFAC" />
    <Rect fill={GREEN} height={24} rx={4.5} width={38} x={4} y={18} />
    <Rect fill="#15803D" height={10} rx={3} width={13} x={31} y={25} />
    <Circle cx={36.5} cy={30} fill="#BBF7D0" r={2} />
    <Circle cx={15} cy={13} fill={AMBER} r={8} />
    <Path d="M11.8 9.8h6.4M11.8 12.3h6.4M12.8 9.8c3.9 0 3.9 5.2-.2 5.2l4.2 3.8" fill="none" stroke="#7A4A06" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} />
  </>
));

/** Expense (user, 2026-11-14): a red-lined receipt with the rupee on it. */
export const ExpenseArt = art("ExpenseArt", (
  <>
    <Path d="M7 5h34v38l-4.25-3-4.25 3-4.25-3-4.25 3-4.25-3-4.25 3-4.25-3L7 43Z" fill="#FDE2E2" stroke={RED} strokeLinejoin="round" strokeWidth={1.4} />
    <Circle cx={24} cy={19} fill={RED} r={8.5} />
    <Path d="M20.4 15.2h7.2M20.4 18h7.2M21.6 15.2c4.4 0 4.4 5.8-.2 5.8l4.8 4.4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} />
    <Rect fill="#F8B4B4" height={3} rx={1.5} width={20} x={14} y={31} />
  </>
));

/** Net (user, 2026-11-14): blue bars with a violet trend line over them. */
export const NetArt = art("NetArt", (
  <>
    <Rect fill="#9AA6B8" height={2.6} rx={1.3} width={40} x={4} y={41} />
    <Rect fill="#BCD3F7" height={14} rx={2} width={7} x={7} y={27} />
    <Rect fill="#5B8FE8" height={20} rx={2} width={7} x={17} y={21} />
    <Rect fill={BLUE} height={13} rx={2} width={7} x={27} y={28} />
    <Rect fill="#1F4FBF" height={26} rx={2} width={7} x={37} y={15} />
    <Path d="M6 22 16 13l9 6 15-13" fill="none" stroke={VIOLET} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
    <Path d="M35.5 4.6 42.5 4l-.6 7Z" fill={VIOLET} />
  </>
));

/**
 * The profit and loss hero's picture (user, 2026-11-14; was a 3D image): pale bars
 * on the card's dark blue, a green arrow climbing them for a profit or a red one
 * falling for a loss, and a gold rupee coin. 132 by 96.
 */
export function PnlHeroArt({ profit, width = 132 }: { profit: boolean; width?: number }) {
  const bars = profit ? [26, 38, 50, 64] : [64, 50, 38, 26];
  const arrow = profit ? "#34D399" : "#F87171";
  return (
    <Svg height={(width * 96) / 132} viewBox="0 0 132 96" width={width}>
      <Rect fill="#FFFFFF" height={3} opacity={0.35} rx={1.5} width={104} x={20} y={86} />
      {bars.map((height, index) => (
        <G key={index}>
          <Rect fill="#DCE8FF" height={height} rx={4} width={16} x={34 + index * 22} y={86 - height} />
          <Rect fill="#A9C4F5" height={height} rx={4} width={5} x={45 + index * 22} y={86 - height} />
        </G>
      ))}
      {profit ? (
        <>
          <Path d="M30 62 56 44l20 10 40-34" fill="none" stroke={arrow} strokeLinecap="round" strokeLinejoin="round" strokeWidth={5} />
          <Path d="M104 14.5 122 12l-3.4 17.6Z" fill={arrow} />
        </>
      ) : (
        <>
          <Path d="M30 16 56 34l20-8 40 32" fill="none" stroke={arrow} strokeLinecap="round" strokeLinejoin="round" strokeWidth={5} />
          <Path d="M104 64.5 122 66l-5.4-17.2Z" fill={arrow} />
        </>
      )}
      <Circle cx={24} cy={74} fill="#F5A524" r={15} />
      <Circle cx={24} cy={74} fill="#FBBF24" r={11.5} />
      <Path d="M18.8 67.8h10.4M18.8 71.6h10.4M20.6 67.8c6.2 0 6.2 8-.3 8l6.8 6.2" fill="none" stroke="#7A4A06" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
    </Svg>
  );
}

// ---------- Roll call ----------

/** Roll call (user, 2026-11-15): a clipboard of names with green ticks and a moon for the night. */
export const RollCallArt = art("RollCallArt", (
  <>
    <Rect fill={BLUE} height={38} rx={5} width={30} x={5} y={7} />
    <Rect fill={PAPER} height={30} rx={3} width={24} x={8} y={12} />
    <Rect fill="#1F4FBF" height={7} rx={2.5} width={14} x={13} y={4} />
    {[18, 26, 34].map((y) => (
      <G key={y}>
        <Path d={`M11 ${y}l2 2 3.6-3.8`} fill="none" stroke={GREEN} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
        <Rect fill="#9DB6E3" height={2.8} rx={1.4} width={10} x={19} y={y - 0.6} />
      </G>
    ))}
    <Circle cx={38} cy={34} fill="#312E81" r={9.5} />
    <Path d="M41.5 29.5a6 6 0 1 0 0 9 5 5 0 1 1 0-9Z" fill="#FDE68A" />
  </>
));

/** Roll call's Not marked (user, 2026-11-15): the person with an amber "!". */
export const NotMarkedArt = art("NotMarkedArt", <>{person(BLUE)}{badge(AMBER, <Path d="M0-4.8v5.2M0 3.8v.4" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.8} />)}</>);

/** Roll call's Absent (user, 2026-11-15): the person with a red cross. */
export const AbsentArt = art("AbsentArt", <>{person(BLUE)}{badge(RED, cross)}</>);

// ---------- Rooms and beds (user, 2026-11-15) ----------

/** A room's door, shut, with its number plate and a brass knob. */
const roomDoor = (panel: string) => (
  <>
    <Rect fill="#DCE6F5" height={34} rx={2} width={22} x={13} y={7} />
    <Rect fill={panel} height={31} rx={1.5} width={18} x={15} y={9.5} />
    <Rect fill="#E8F0FE" height={4.5} rx={1} width={8} x={20} y={13} />
    <Circle cx={29.5} cy={26} fill="#F5B83D" r={1.9} />
    <Rect fill="#9AA6B8" height={2.6} rx={1.3} width={36} x={6} y={40.6} />
  </>
);

/** A bed side on: wooden ends, mattress, pillow and blanket, and who is in it if anyone. */
const bed = (blanket: string, sleeper = false) => (
  <>
    <Rect fill="#8E5A3A" height={24} rx={2} width={5} x={4} y={14} />
    <Rect fill="#8E5A3A" height={15} rx={2} width={4.5} x={39.5} y={23} />
    <Rect fill="#6E4329" height={5} rx={1} width={3} x={5} y={37} />
    <Rect fill="#6E4329" height={5} rx={1} width={3} x={40.5} y={37} />
    <Rect fill="#DCE6F5" height={7} rx={2} width={32} x={8} y={29} />
    <Rect fill="#E8F0FE" height={6.5} rx={3} stroke="#9DB6E3" strokeWidth={1} width={10} x={9.5} y={22.5} />
    {sleeper ? (
      <>
        <Circle cx={15} cy={21.5} fill={SKIN} r={4.6} />
        <Path d="M10.6 21c-.2-3.4 2-5.4 4.4-5.4s4.8 2 4.6 5c-.9-1.6-2.6-2.3-4.6-2.3s-3.5.8-4.4 2.7Z" fill={HAIR} />
      </>
    ) : null}
    <Rect fill={blanket} height={9.5} rx={3} width={sleeper ? 22 : 20} x={sleeper ? 18 : 20} y={24} />
    <Rect fill="#FFFFFF" height={1.6} opacity={0.35} rx={0.8} width={sleeper ? 18 : 16} x={sleeper ? 20 : 22} y={27} />
  </>
);

export const RoomsArt = art("RoomsArt", roomDoor(BLUE));
export const BedsArt = art("BedsArt", bed(BLUE));
export const InServiceRoomArt = art("InServiceRoomArt", <>{roomDoor(BLUE)}{badge(GREEN, tick)}</>);
export const OccupiedBedArt = art("OccupiedBedArt", bed(VIOLET, true));

/** The floor picker's mark: a building, one floor lit. */
export const FloorsArt = art("FloorsArt", (
  <>
    <Rect fill="#DCE6F5" height={38} rx={2.5} stroke="#9DB6E3" strokeWidth={1.2} width={30} x={9} y={5} />
    <Rect fill="#9DB6E3" height={3} rx={1.5} width={34} x={7} y={3.5} />
    {[10, 31].map((y) => [13, 21.5, 30].map((x) => <Rect fill="#9DB6E3" height={4} key={`${x}-${y}`} rx={0.8} width={5} x={x} y={y} />))}
    <Rect fill={BLUE} height={11} width={30} x={9} y={18} />
    {[13, 21.5, 30].map((x) => <Rect fill="#FFE08A" height={4.5} key={x} rx={0.8} width={5} x={x} y={21.2} />)}
    <Rect fill="#2348A8" height={7} rx={1} width={6} x={21} y={36} />
  </>
));

/**
 * Facilities (user, 2026-11-21): four coloured tiles for what a property offers,
 * WiFi, food, power backup and laundry, each glyph in a pale tint of its tile.
 */
export const FacilitiesArt = art("FacilitiesArt", (
  <>
    {/* WiFi. */}
    <Rect fill={BLUE} height={20} rx={5} width={20} x={3} y={3} />
    <G fill="none" stroke="#DCE8FF" strokeLinecap="round" strokeWidth={2.2}>
      <Path d="M7 12.4a8.6 8.6 0 0 1 12 0" />
      <Path d="M9.3 15.3a5.2 5.2 0 0 1 7.4 0" />
    </G>
    <Circle cx={13} cy={18.4} fill="#DCE8FF" r={1.5} />
    {/* Food: a fork and a knife. */}
    <Rect fill={ORANGE} height={20} rx={5} width={20} x={25} y={3} />
    <G fill="none" stroke="#FFE6D5" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}>
      <Path d="M30.6 7.8v4.2a2.1 2.1 0 0 0 4.2 0V7.8" />
      <Path d="M32.7 7.8v11.4" />
      <Path d="M40.6 19.2V7.8c-2 1.2-2.8 3.6-2.8 6.6h2.8" />
    </G>
    {/* Power backup: a bolt. */}
    <Rect fill={AMBER} height={20} rx={5} width={20} x={3} y={25} />
    <Path d="M14.6 28.4 8.6 37h4.6l-1.4 6.6 6-8.8h-4.6Z" fill="#FFF4D6" />
    {/* Laundry: a washer's drum. */}
    <Rect fill={TEAL} height={20} rx={5} width={20} x={25} y={25} />
    <Circle cx={36.2} cy={37.4} fill="none" r={4.8} stroke="#D5F5F0" strokeWidth={2} />
    <Path d="M33.4 38.2c1-.9 1.9-.9 2.8 0s1.8.9 2.8 0" fill="none" stroke="#D5F5F0" strokeLinecap="round" strokeWidth={1.6} />
    <Circle cx={30} cy={29.6} fill="#D5F5F0" r={1} />
    <Circle cx={33} cy={29.6} fill="#D5F5F0" r={1} />
  </>
));

// ---------- Onboarding kinds (user, 2026-11-21) ----------

/** A wall calendar: two rings, a coloured header, a grid of days. */
const calendar = (header: string, days: string) => (
  <>
    <Rect fill={PAPER} height={30} rx={4} stroke={PAPER_EDGE} strokeWidth={1.2} width={32} x={4} y={9} />
    <Path d="M4 13a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v5H4Z" fill={header} />
    <Rect fill={HAIR} height={8} rx={1.5} width={3} x={11} y={5} />
    <Rect fill={HAIR} height={8} rx={1.5} width={3} x={26} y={5} />
    <Rect fill={days} height={4} rx={1} width={4.5} x={9} y={23} />
    <Rect fill={days} height={4} rx={1} opacity={0.7} width={4.5} x={17.5} y={23} />
    <Rect fill={days} height={4} rx={1} opacity={0.7} width={4.5} x={26} y={23} />
    <Rect fill={days} height={4} rx={1} opacity={0.5} width={4.5} x={9} y={30} />
    <Rect fill={days} height={4} rx={1} opacity={0.5} width={4.5} x={17.5} y={30} />
  </>
);
const rupee = (
  <Path d="M-3.4-4.4h6.8M-3.4-1.5h6.8M-1.2-4.4c3.4 0 3.4 4.3 0 4.3h-2.2l4.8 4.9" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9} />
);
const moon = <Path d="M1.2-5a5.4 5.4 0 1 0 4 8.6A4.4 4.4 0 0 1 1.2-5Z" fill="#FFF4D6" />;
const house = <Path d="M-4.8 0.4 0-3.9l4.8 4.3v4.4h-3.2V2.1h-3.2v2.7h-3.2Z" fill="#FFFFFF" />;

/** Next due: the calendar with the rupee owed on it, in amber (user, 2026-11-21: My bills). */
export const NextDueArt = art("NextDueArt", <>{calendar(BLUE, PAPER_EDGE)}{badge(AMBER, rupee)}</>);

/** Monthly tenancy: the month's calendar with rent on it. */
export const MonthlyTenancyArt = art("MonthlyTenancyArt", <>{calendar(BLUE, PAPER_EDGE)}{badge(VIOLET, rupee)}</>);

/** Daily tenancy: a bed for the night. */
export const DailyTenancyArt = art("DailyTenancyArt", (
  <>
    <Rect fill="#8B5E3C" height={26} rx={1.5} width={4} x={4} y={14} />
    <Rect fill="#8B5E3C" height={16} rx={1.5} width={4} x={40} y={24} />
    <Rect fill={TEAL} height={8} rx={2} width={36} x={6} y={28} />
    <Rect fill="#D5F5F0" height={6} rx={3} width={10} x={9} y={22.5} />
    <Rect fill="#0F766E" height={5} rx={2} width={21} x={20} y={24.5} />
    <Rect fill="#8B5E3C" height={5} rx={1} width={3} x={7} y={36} />
    <Rect fill="#8B5E3C" height={5} rx={1} width={3} x={38} y={36} />
    {badge(VIOLET, moon, 34, 11)}
  </>
));

// ---------- Manage bookings' four doors (user, 2026-11-22) ----------

/** A gear in white, for a badge. */
const gear = (
  <>
    {Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4;
      return <Path d={`M${Math.cos(angle) * 3.6} ${Math.sin(angle) * 3.6}L${Math.cos(angle) * 5.4} ${Math.sin(angle) * 5.4}`} key={i} stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.2} />;
    })}
    <Circle fill="none" r={3.4} stroke="#FFFFFF" strokeWidth={2} />
  </>
);
/** A clock's hands in white, for a badge. */
const clockHands = <Path d="M0-4.4v4.4l3 2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />;
/** Three list lines in white, for a badge. */
const listLines = <Path d="M-4-3h8M-4 0h8M-4 3h5" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={1.9} />;

/** An upcoming rent cycle: the calendar with a clock, waiting to be billed (user, 2026-11-26). */
export const UpcomingCycleArt = art("UpcomingCycleArt", <>{calendar(BLUE, PAPER_EDGE)}{badge(AMBER, clockHands)}</>);

/** Every cycle of the month billed: the calendar ticked off (user, 2026-11-26). */
export const CyclesGeneratedArt = art("CyclesGeneratedArt", <>{calendar(TEAL, "#99D5CE")}{badge(GREEN, tick)}</>);

/** Next month's bills are out: a fresh month with rent on it (user, 2026-11-26). */
export const NewMonthBillsArt = art("NewMonthBillsArt", <>{calendar(ORANGE, "#F5B48A")}{badge(BLUE, rupee)}</>);


/** Payment setup: a payment card, set up with a gear. */
export const BookingPaymentSetupArt = art("BookingPaymentSetupArt", (
  <>
    <Rect fill={BLUE} height={24} rx={4} width={36} x={3} y={11} />
    <Rect fill="#1E4FA8" height={5} width={36} x={3} y={16} />
    <Rect fill={AMBER} height={5} rx={1.2} width={7} x={8} y={25} />
    <Rect fill="#9DB6E3" height={2.4} rx={1.2} width={12} x={20} y={27} />
    {badge(VIOLET, gear)}
  </>
));

/** Token record: the tokens collected, a stack of coins with a list. */
export const TokenRecordArt = art("TokenRecordArt", (
  <>
    {[30, 23, 16].map((y) => (
      <G key={y}>
        <Ellipse cx={20} cy={y + 3} fill="#C98512" rx={14} ry={5} />
        <Rect fill="#C98512" height={3} width={28} x={6} y={y} />
        <Ellipse cx={20} cy={y} fill={AMBER} rx={14} ry={5} />
      </G>
    ))}
    <Path d="M17.6 14.2h4.8M17.6 16.1h4.8M18.4 14.2c2.4 0 2.4 3 0 3h-.8l3.2 2.6" fill="none" stroke="#FFF4D6" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.4} />
    {badge(BLUE, listLines)}
  </>
));

/** Booking history: the booking calendar, with a clock for what is over. */
export const BookingHistoryArt = art("BookingHistoryArt", <>{calendar(BLUE, PAPER_EDGE)}{badge(VIOLET, clockHands)}</>);

/** Confirmed bookings: the booking calendar, ticked. */
export const ConfirmedBookingsArt = art("ConfirmedBookingsArt", <>{calendar(TEAL, "#99D5CE")}{badge(GREEN, tick)}</>);

/** From booking: a booked date, confirmed. */
export const FromBookingArt = art("FromBookingArt", <>{calendar(ORANGE, "#F5B48A")}{badge(GREEN, tick)}</>);

/** Existing tenant: someone already living here. */
export const ExistingTenantArt = art("ExistingTenantArt", <>{person(TEAL)}{badge(BLUE, house)}</>);

// ---------- Tenant verification (user, 2026-11-21) ----------

/** A photo ID card: a coloured band, a portrait, and its lines. */
const idCard = (band: string) => (
  <>
    <Rect fill={PAPER} height={28} rx={4} stroke={PAPER_EDGE} strokeWidth={1.2} width={38} x={3} y={9} />
    <Path d="M3 13a4 4 0 0 1 4-4h30a4 4 0 0 1 4 4v3H3Z" fill={band} />
    <Rect fill="#DCE6F5" height={13} rx={2} width={11} x={7} y={19.5} />
    <Circle cx={12.5} cy={24} fill={SKIN} r={2.6} />
    <Path d="M8.6 32.5c.5-3 2-4.6 3.9-4.6s3.4 1.6 3.9 4.6Z" fill={band} />
    <Rect fill={PAPER_EDGE} height={2.6} rx={1.3} width={14} x={21} y={21} />
    <Rect fill={PAPER_EDGE} height={2.6} opacity={0.7} rx={1.3} width={10} x={21} y={26} />
  </>
);
const magnifier = (
  <>
    <Circle cx={-1} cy={-1} fill="none" r={3.6} stroke="#FFFFFF" strokeWidth={2.2} />
    <Path d="M1.7 1.7 4.6 4.6" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.4} />
  </>
);

/** Manual verification: an ID looked over by hand. */
export const ManualVerificationArt = art("ManualVerificationArt", <>{idCard(BLUE)}{badge(ORANGE, magnifier, 37, 36)}</>);

/** A manual ID check that was done: the blue card with a green tick (user, 2026-11-28). */
export const ManualVerifiedArt = art("ManualVerifiedArt", <>{idCard(BLUE)}{badge(GREEN, tick, 37, 36)}</>);

/** KYC verification: a shield, checked. */
export const KycVerificationArt = art("KycVerificationArt", (
  <>
    <Path d="M24 3.5 40 9.5v12c0 10.6-6.8 18.8-16 22.5C14.8 40.3 8 32.1 8 21.5v-12Z" fill={BLUE} />
    <Path d="M24 3.5 40 9.5v12c0 10.6-6.8 18.8-16 22.5Z" fill="#1F55B8" />
    <Path d="M16.5 23.5l5.2 5.2 10-10.4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.4} />
  </>
));

/** An Aadhaar check to do (user, 2026-11-28): the ID card, with an upload arrow badge. */
export const AadhaarUploadArt = art("AadhaarUploadArt", (
  <>
    {idCard(BLUE)}
    {badge(ORANGE, <Path d="M0 4V-3.6M-3.4-0.4 0-3.8l3.4 3.4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />, 37, 36)}
  </>
));

/** Already verified: the ID, with its tick. */
export const AlreadyVerifiedArt = art("AlreadyVerifiedArt", <>{idCard(TEAL)}{badge(GREEN, tick, 37, 36)}</>);

/** Verify now: a face inside a scanner's corners. */
export const VerifyNowArt = art("VerifyNowArt", (
  <>
    <G fill="none" stroke={VIOLET} strokeLinecap="round" strokeWidth={3.2}>
      <Path d="M5 15V9a4 4 0 0 1 4-4h6" />
      <Path d="M33 5h6a4 4 0 0 1 4 4v6" />
      <Path d="M43 33v6a4 4 0 0 1-4 4h-6" />
      <Path d="M15 43H9a4 4 0 0 1-4-4v-6" />
    </G>
    <Circle cx={24} cy={20} fill={SKIN} r={7} />
    <Path d="M17 19.5c-.2-5 3-8 7-8s7.2 3 7 7.5c-1.4-2.3-3.9-3.3-7-3.3s-5.5 1.1-7 3.8Z" fill={HAIR} />
    <Path d="M12.5 38c.8-6.2 5.6-10 11.5-10s10.7 3.8 11.5 10Z" fill={BLUE} />
    <Path d="M8 24h32" opacity={0.55} stroke={VIOLET} strokeLinecap="round" strokeWidth={1.6} />
  </>
));

// ---------- Move in & move out (user, 2026-11-21) ----------

/** Keys handed over: a gold key on its ring, a second behind it. */
export const KeysArt = art("KeysArt", (
  <>
    <Circle cx={14} cy={14} fill="none" r={8} stroke="#9AA6B8" strokeWidth={2.6} />
    <G transform="rotate(-35 24 26)">
      <Rect fill="#C9A227" height={6} rx={1.5} width={20} x={22} y={23} />
      <Rect fill="#C9A227" height={6} rx={1} width={3.5} x={34} y={28} />
      <Rect fill="#C9A227" height={4.5} rx={1} width={3.5} x={39} y={28} />
    </G>
    <Circle cx={20} cy={24} fill={AMBER} r={8.5} />
    <Circle cx={20} cy={24} fill="#FFF4D6" r={3.4} />
  </>
));

/** The washroom: a shower head on its pipe, and the water. */
export const WashroomArt = art("WashroomArt", (
  <>
    <Path d="M10 44V12a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v3" fill="none" stroke="#94A3B8" strokeLinecap="round" strokeWidth={3.2} />
    <Path d="M19 15h22a2 2 0 0 1 2 2.4l-.6 2.6H19.6L19 17.4A2 2 0 0 1 21 15Z" fill={TEAL} />
    <Path d="M20 20h22" stroke="#0F766E" strokeLinecap="round" strokeWidth={1.6} />
    <G fill={BLUE}>
      <Path d="M23 26c0 1.6-1 3-2.2 3s-2.2-1.4-2.2-3 2.2-4 2.2-4 2.2 2.4 2.2 4Z" />
      <Path d="M33 26c0 1.6-1 3-2.2 3s-2.2-1.4-2.2-3 2.2-4 2.2-4 2.2 2.4 2.2 4Z" />
      <Path d="M28 34c0 1.6-1 3-2.2 3s-2.2-1.4-2.2-3 2.2-4 2.2-4 2.2 2.4 2.2 4Z" />
      <Path d="M38 34c0 1.6-1 3-2.2 3s-2.2-1.4-2.2-3 2.2-4 2.2-4 2.2 2.4 2.2 4Z" />
    </G>
  </>
));

/** The room's things: a bed, and a lamp on its stand. */
export const RoomItemsArt = art("RoomItemsArt", (
  <>
    <Rect fill="#8B5E3C" height={22} rx={1.5} width={3.6} x={3} y={20} />
    <Rect fill={BLUE} height={7} rx={2} width={27} x={5} y={31} />
    <Rect fill="#E8F0FE" height={5} rx={2.5} width={8} x={7.5} y={26.5} />
    <Rect fill="#1F55B8" height={4.5} rx={2} width={15} x={16} y={28} />
    <Rect fill="#8B5E3C" height={5} rx={1} width={2.6} x={5.5} y={37.5} />
    <Rect fill="#8B5E3C" height={5} rx={1} width={2.6} x={28.5} y={37.5} />
    <Path d="M36 8h10l-2.6 9h-4.8Z" fill={AMBER} />
    <Rect fill="#64748B" height={23} rx={1} width={2.4} x={39.8} y={17} />
    <Rect fill="#64748B" height={2.6} rx={1.3} width={9} x={36.5} y={39.6} />
  </>
));

/** The move-out checklist: a clipboard of points, flagged. */
export const MoveOutChecklistArt = art("MoveOutChecklistArt", (
  <>
    <Rect fill={PAPER} height={36} rx={4} stroke={PAPER_EDGE} strokeWidth={1.2} width={28} x={5} y={7} />
    <Rect fill="#64748B" height={6} rx={2} width={14} x={12} y={4} />
    <G fill={PAPER_EDGE}>
      <Rect height={3} rx={1.5} width={14} x={11} y={17} />
      <Rect height={3} opacity={0.75} rx={1.5} width={11} x={11} y={24} />
      <Rect height={3} opacity={0.55} rx={1.5} width={13} x={11} y={31} />
    </G>
    <Path d="M33 21v22" stroke="#64748B" strokeLinecap="round" strokeWidth={2.4} />
    <Path d="M34 21.5h11l-3 4 3 4H34Z" fill={RED} />
  </>
));

/** A shared toilet. */
export const CommonWashroomArt = art("CommonWashroomArt", (
  <>
    <Rect fill="#CBD5E1" height={14} rx={2.5} width={10} x={8} y={6} />
    <Path d="M8 22h30a2 2 0 0 1 2 2c0 7-5 11.5-12 12.5V42h-12v-6C11 34 8 29.5 8 24Z" fill="#94A3B8" />
    <Path d="M8 22h30" stroke="#64748B" strokeLinecap="round" strokeWidth={2.4} />
  </>
));

// ---------- Tenancy agreement (user, 2026-11-21) ----------

/** A signed page: its lines, the signature, and the pen. */
const signedPage = (
  <>
    <Path d="M9 4h20l9 9v29a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" fill={PAPER} stroke={PAPER_EDGE} strokeLinejoin="round" strokeWidth={1.2} />
    <Path d="M29 4v9h9Z" fill="#C9D8F2" />
    <Rect fill={PAPER_EDGE} height={3} rx={1.5} width={18} x={12} y={16} />
    <Rect fill={PAPER_EDGE} height={3} opacity={0.7} rx={1.5} width={14} x={12} y={22} />
    <Path d="M12 34c2.5-3 4-3 5 0s2.6 2.8 4.8-.4" fill="none" stroke={BLUE} strokeLinecap="round" strokeWidth={2} />
  </>
);
const upArrow = <Path d="M0 4.6V-4.2M-3.8-0.6 0-4.4 3.8-0.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />;

/** The agreement itself. */
export const AgreementArt = art("AgreementArt", <>{signedPage}{badge(VIOLET, tick, 37, 36)}</>);

/** Upload their paper agreement. */
export const UploadAgreementArt = art("UploadAgreementArt", <>{signedPage}{badge(BLUE, upArrow, 37, 36)}</>);

/** A new agreement they sign in the app: a phone with the page on it, ticked. */
export const SignInAppArt = art("SignInAppArt", (
  <>
    <Rect fill="#334155" height={40} rx={5} width={24} x={8} y={4} />
    <Rect fill={PAPER} height={30} rx={2} width={19} x={10.5} y={8.5} />
    <Rect fill={PAPER_EDGE} height={2.6} rx={1.3} width={12} x={13} y={13} />
    <Rect fill={PAPER_EDGE} height={2.6} opacity={0.7} rx={1.3} width={9} x={13} y={18} />
    <Path d="M13 29c2-2.4 3.2-2.4 4 0s2 2.2 3.8-.3" fill="none" stroke={BLUE} strokeLinecap="round" strokeWidth={1.8} />
    {badge(GREEN, tick, 36, 35)}
  </>
));

/** How long the agreement runs: its calendar, with a clock. */
export const AgreementTermArt = art("AgreementTermArt", <>{calendar(VIOLET, "#C4B5FD")}{badge(AMBER, clockFace("#9A5B07"))}</>);

/** A phone showing a one-time code (user, 2026-11-21: the "codes can't be sent" modal). */
export const PhoneCodeArt = art("PhoneCodeArt", (
  <>
    <Rect fill="#334155" height={40} rx={6} width={26} x={7} y={4} />
    <Rect fill={PAPER} height={30} rx={2.5} width={21} x={9.5} y={8.5} />
    <Rect fill="#64748B" height={2} rx={1} width={6} x={17} y={41} />
    {/* The code, four boxes with a digit's dot in each. */}
    {[11.5, 16.5, 21.5, 26.5].map((x) => (
      <G key={x}>
        <Rect fill="#FFFFFF" height={7} rx={1.6} stroke={PAPER_EDGE} strokeWidth={1} width={4} x={x - 0.5} y={21} />
        <Circle cx={x + 1.5} cy={24.5} fill={BLUE} r={1.1} />
      </G>
    ))}
    <Rect fill={PAPER_EDGE} height={2.4} rx={1.2} width={13} x={13.5} y={13} />
    {/* A message bubble coming in, with the code's dots. */}
    <Path d="M30 22h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-7l-4 3.5V36h-1a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4Z" fill={BLUE} />
    <Circle cx={32.5} cy={29} fill="#FFFFFF" r={1.5} />
    <Circle cx={37} cy={29} fill="#FFFFFF" r={1.5} />
    <Circle cx={41.5} cy={29} fill="#FFFFFF" r={1.5} />
  </>
));

/** Automatic check-in (user, 2026-11-22): a phone with WiFi waves, and a green tick. */
export const AutoCheckInArt = art("AutoCheckInArt", (
  <>
    <Rect fill="#2F6CD9" height={36} rx={5} width={22} x={8} y={6} />
    <Rect fill="#E8F0FE" height={26} rx={2} width={16} x={11} y={10} />
    <Path d="M14 22a7 7 0 0 1 10 0M16.5 25a3.4 3.4 0 0 1 5 0" fill="none" stroke="#2F6CD9" strokeLinecap="round" strokeWidth={2} />
    <Circle cx={19} cy={28} fill="#2F6CD9" r={1.3} />
    <Rect fill="#9DB6E3" height={2} rx={1} width={6} x={16} y={38.5} />
    {badge(GREEN, tick)}
  </>
));

/** Property WiFi (user, 2026-11-22): a blue router with its aerials and waves. */
export const WifiRouterArt = art("WifiRouterArt", (
  <>
    <Path d="M14 9a14 14 0 0 1 20 0M18 13.5a8 8 0 0 1 12 0" fill="none" stroke="#7FA6E8" strokeLinecap="round" strokeWidth={2.6} />
    <Circle cx={24} cy={18} fill="#2F6CD9" r={2} />
    <Rect fill="#5E6678" height={12} rx={1.5} width={3} x={11} y={18} />
    <Rect fill="#5E6678" height={12} rx={1.5} width={3} x={34} y={18} />
    <Rect fill="#2F6CD9" height={14} rx={4} width={40} x={4} y={28} />
    <Circle cx={12} cy={35} fill="#7FE0A8" r={2} />
    <Circle cx={19} cy={35} fill="#7FE0A8" r={2} />
    <Rect fill="#1E4FA8" height={3} rx={1.5} width={12} x={28} y={33.5} />
  </>
));

/**
 * A property (user, 2026-11-28; redrawn the same day): a blue block with a
 * darker roof trim and a grid of windows, a few lit warm, a lighter wing beside
 * it, an entrance under an orange awning, a bush and a soft ground shadow.
 */
export const PropertyBuildingArt = art("PropertyBuildingArt", (
  <>
    <Ellipse cx={25} cy={44.5} fill="#E2E8F0" rx={19} ry={2.2} />
    {/* The wing, lighter and lower, behind the main block. */}
    <Rect fill="#8FB2F5" height={25} rx={2} width={11} x={30} y={19} />
    <Rect fill="#5C86E0" height={3.4} rx={1.2} width={13} x={29.5} y={17} />
    {[23, 29, 35].map((y) => (
      <Rect fill="#EEF4FF" height={3.6} key={y} rx={0.8} width={4} x={33.5} y={y} />
    ))}
    {/* The main block. */}
    <Rect fill="#2F6CD9" height={34} rx={2.5} width={22} x={9} y={10} />
    <Rect fill="#1E4FA8" height={4} rx={1.5} width={25} x={7.5} y={8} />
    {[
      [12.5, 15, "#FFD36B"], [18, 15, "#DCE8FF"], [23.5, 15, "#DCE8FF"],
      [12.5, 21, "#DCE8FF"], [18, 21, "#FFD36B"], [23.5, 21, "#DCE8FF"],
      [12.5, 27, "#DCE8FF"], [18, 27, "#DCE8FF"], [23.5, 27, "#FFD36B"],
    ].map(([x, y, fill]) => (
      <Rect fill={fill as string} height={4} key={`${x}-${y}`} rx={0.9} width={4} x={x as number} y={y as number} />
    ))}
    {/* The entrance, under its awning. */}
    <Rect fill="#FFFFFF" height={9.5} rx={1.2} width={6.5} x={16.75} y={34.5} />
    <Rect fill="#F97316" height={2.4} rx={1.2} width={10} x={15} y={32.6} />
    <Circle cx={21.8} cy={39.8} fill="#2F6CD9" r={0.7} />
    {/* A bush by the door. */}
    <Circle cx={7.5} cy={41.5} fill="#22C55E" r={3.4} />
    <Circle cx={10.5} cy={42.5} fill="#16A34A" r={2.4} />
  </>
));

/** Location (user, 2026-11-22): a red pin over a folded map. */
export const LocationPinArt = art("LocationPinArt", (
  <>
    <Path d="M4 16l12-5 16 5 12-5v26l-12 5-16-5-12 5Z" fill="#DCE6F5" />
    <Path d="M16 11v26M32 16v26" stroke="#B8C9E6" strokeWidth={1.6} />
    <Path d="M24 4c-6 0-10 4.4-10 10 0 7.5 10 18 10 18s10-10.5 10-18c0-5.6-4-10-10-10Z" fill="#E5484D" />
    <Circle cx={24} cy={14} fill="#FFFFFF" r={4} />
  </>
));

/** Marked by property staff (user, 2026-11-23): a violet clipboard with ticked lines. */
export const StaffMarkArt = art("StaffMarkArt", (
  <>
    <Rect fill={VIOLET} height={38} rx={4} width={30} x={5} y={7} />
    <Rect fill="#F3EEFF" height={30} rx={2} width={24} x={8} y={12} />
    <Rect fill="#4C1D95" height={6} rx={2} width={12} x={14} y={4} />
    <Path d="M11.5 19l1.8 1.8 3.2-3.4M11.5 27l1.8 1.8 3.2-3.4" fill="none" stroke={GREEN} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
    <Rect fill="#C4B5FD" height={2.6} rx={1.3} width={10} x={19} y={18} />
    <Rect fill="#C4B5FD" height={2.6} rx={1.3} width={8} x={19} y={26} />
    {badge(BLUE, tick)}
  </>
));

/** The tenant marked themselves (user, 2026-11-23): a phone with a green present button on it. */
export const SelfMarkArt = art("SelfMarkArt", (
  <>
    <Rect fill={TEAL} height={38} rx={5} width={24} x={8} y={5} />
    <Rect fill="#E6F6F4" height={28} rx={2} width={18} x={11} y={9} />
    <Circle cx={20} cy={23} fill={GREEN} r={6.5} />
    <Path d="M17 23.2l2 2 4-4.2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
    <Rect fill="#99D5CE" height={2} rx={1} width={6} x={17} y={39} />
    {/* A finger tapping it. */}
    <Path d="M33 26c0-1.5 1-2.6 2.4-2.6s2.4 1.1 2.4 2.6v6.4l3.4.9c1.6.4 2.6 2 2.3 3.6l-1 5.1H32.6l-3.4-5.4c-.8-1.2-.4-2.8.9-3.4 1-.5 2.2-.2 2.9.7Z" fill={SKIN} stroke="#D9A27A" strokeLinejoin="round" strokeWidth={1} />
  </>
));

/** Checked in on the property WiFi (user, 2026-11-23): a phone with WiFi waves. */
export const WifiMarkArt = art("WifiMarkArt", (
  <>
    <Rect fill={BLUE} height={38} rx={5} width={24} x={8} y={5} />
    <Rect fill="#E8F0FE" height={28} rx={2} width={18} x={11} y={9} />
    <Path d="M14.5 20a8 8 0 0 1 11 0M17 23.4a4.2 4.2 0 0 1 6 0" fill="none" stroke={BLUE} strokeLinecap="round" strokeWidth={2.2} />
    <Circle cx={20} cy={27} fill={BLUE} r={1.6} />
    <Rect fill={PAPER_EDGE} height={2} rx={1} width={6} x={17} y={39} />
    {badge(GREEN, tick)}
  </>
));

/** A stay out (user, 2026-11-23): a crescent moon and a star over a violet bag. */
export const StayOutArt = art("StayOutArt", (
  <>
    <Path d="M25 4a12 12 0 1 0 12.5 15A9.5 9.5 0 0 1 25 4Z" fill={AMBER} />
    <Path d="M38 6l1.1 2.4 2.4 1.1-2.4 1.1L38 13l-1.1-2.4-2.4-1.1 2.4-1.1Z" fill={AMBER} />
    <Rect fill="#5B21B6" height={6} rx={2} width={10} x={23} y={24} />
    <Rect fill={VIOLET} height={18} rx={3.5} width={24} x={16} y={28} />
    <Rect fill="#C4B5FD" height={2.6} rx={1.3} width={24} x={16} y={35} />
  </>
));

/** A tenant, head and shoulders (user, 2026-11-23): each share in an electricity split. */
export const TenantPersonArt = art("TenantPersonArt", (
  <>
    <Path d="M9 44c0-9.4 6.7-15.4 15-15.4S39 34.6 39 44Z" fill={BLUE} />
    <Circle cx={24} cy={16.5} fill={SKIN} r={8.4} />
    <Path d="M15.6 15.8c-.3-6.2 3.6-9.8 8.4-9.8s8.8 3.6 8.4 9.3c-1.7-2.9-4.8-4.1-8.4-4.1s-6.5 1.3-8.4 4.6Z" fill={HAIR} />
  </>
));
