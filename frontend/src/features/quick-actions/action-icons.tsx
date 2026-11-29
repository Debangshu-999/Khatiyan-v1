import type { ReactNode } from "react";
import type { LucideProps } from "lucide-react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

/**
 * Quick-action icons in full colour (user, 2026-11-29), drawn like the app's
 * other colour art: flat filled shapes, a darker half for depth, no outlines.
 *
 * The idea is unchanged from 2026-11-22: the THING the action works on, and a
 * mark in the corner for WHAT it does. One drawing per thing, so a category's
 * icons read as a family (every booking is the orange calendar), and one
 * coloured disc per verb, so "add" is always the green plus and "cancel" always
 * the red cross. Similar things reuse a drawing with a small change: many rooms
 * are the house with a second roof behind it, a booking token is the calendar's
 * coin.
 *
 * Drawn on a 48 grid. Each drawing keeps its bottom-right corner free; the mark
 * sits there on a disc ringed in the tile's own colour (`knockout`).
 * `color`, `fill` and `strokeWidth` are accepted for the callers that pass
 * them and ignored: the colours are the drawing's own.
 */

type IconProps = LucideProps & { knockout?: string };

const WHITE = "#FFFFFF";

/** The things. Each keeps the bottom-right corner (around 37, 37) free for the mark. */
const BASES = {
  /** A tenant: a blue person. */
  person: (
    <>
      <Circle cx={19} cy={13} fill="#3B82F6" r={8.5} />
      <Circle cx={16.5} cy={10.5} fill="#93C5FD" r={2.5} />
      <Path d="M4 40c0-9 6.7-15 15-15s15 6 15 15Z" fill="#2563EB" />
      <Path d="M19 25c8.3 0 15 6 15 15H19Z" fill="#1D4ED8" />
    </>
  ),
  /** A booking: an orange calendar. */
  calendar: (
    <>
      <Rect fill="#FFEDD5" height={32} rx={5} width={34} x={4} y={8} />
      <Path d="M9 8h24a5 5 0 0 1 5 5v4H4v-4a5 5 0 0 1 5-5Z" fill="#F97316" />
      <Rect fill="#C2410C" height={8} rx={2} width={4} x={11} y={4} />
      <Rect fill="#C2410C" height={8} rx={2} width={4} x={27} y={4} />
      <Rect fill="#FDBA74" height={5} rx={1.5} width={5} x={9} y={22} />
      <Rect fill="#FDBA74" height={5} rx={1.5} width={5} x={18.5} y={22} />
      <Rect fill="#FB923C" height={5} rx={1.5} width={5} x={9} y={30} />
    </>
  ),
  /** A booking token: a gold rupee coin. */
  coin: (
    <>
      <Circle cx={21} cy={21} fill="#F59E0B" r={17} />
      <Path d="M21 4a17 17 0 0 1 0 34Z" fill="#D97706" />
      <Circle cx={21} cy={21} fill="#FBBF24" r={12.5} />
      <Path d="M16 15h10M16 19.5h10M17.5 15c5 0 5 9 0 9h-1l7.5 6.5" fill="none" stroke="#B45309" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
    </>
  ),
  /** An enquiry: a teal conversation bubble. */
  chat: (
    <>
      <Path d="M8 5h26a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H17l-8 7v-7H8a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z" fill="#14B8A6" />
      <Path d="M21 5h13a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H21Z" fill="#0D9488" />
      <Circle cx={13} cy={19} fill={WHITE} r={2.4} />
      <Circle cx={21} cy={19} fill={WHITE} r={2.4} />
      <Circle cx={29} cy={19} fill={WHITE} r={2.4} />
    </>
  ),
  /** A visit: the violet door they come through. */
  door: (
    <>
      <Rect fill="#DDD6FE" height={38} rx={3} width={28} x={6} y={4} />
      <Path d="M10 42V9.5a2.5 2.5 0 0 1 2-2.45l14-3a2.5 2.5 0 0 1 3 2.45V42Z" fill="#8B5CF6" />
      <Path d="M19.5 5.5 26 4.1a2.5 2.5 0 0 1 3 2.45V42h-9.5Z" fill="#7C3AED" />
      <Circle cx={24.5} cy={25} fill="#FCD34D" r={2.2} />
      <Rect fill="#6D28D9" height={3} rx={1.5} width={34} x={3} y={41} />
    </>
  ),
  /** A tenant's bill: a blue receipt with a rupee. */
  bill: (
    <>
      <Path d="M6 4h28v37l-3.5-2-3.5 2-3.5-2-3.5 2-3.5-2-3.5 2-3.5-2L6 41Z" fill="#DBEAFE" />
      <Path d="M6 4h28v8H6Z" fill="#3B82F6" />
      <Path d="M14 18h12M14 22.5h12M15.5 18c5 0 5 9 0 9h-1l7.5 6.5" fill="none" stroke="#2563EB" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
    </>
  ),
  /** The deposit: a green money bag. */
  bag: (
    <>
      <Path d="M14 12 11 4.5h18L26 12Z" fill="#16A34A" />
      <Path d="M14 12C7 16 4 23 4 29c0 7 6 12 16 12s16-5 16-12c0-6-3-13-10-17Z" fill="#22C55E" />
      <Path d="M20 12h6c7 4 10 11 10 17 0 7-6 12-16 12Z" fill="#16A34A" />
      <Rect fill="#15803D" height={4} rx={2} width={16} x={12} y={10} />
      <Path d="M15 22h10M15 26h10M16.5 22c4.5 0 4.5 8 0 8h-1l7 6" fill="none" stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} />
    </>
  ),
  /** The property's spending: an amber wallet. */
  wallet: (
    <>
      <Path d="M8 6h22a3 3 0 0 1 3 3v4H8Z" fill="#B45309" />
      <Rect fill="#F59E0B" height={28} rx={5} width={36} x={3} y={11} />
      <Path d="M21 11h13a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H21Z" fill="#D97706" />
      <Rect fill="#92400E" height={10} rx={4} width={14} x={26} y={20} />
      <Circle cx={31} cy={25} fill="#FCD34D" r={2.2} />
    </>
  ),
  /** A room: a house with an orange roof. */
  house: (
    <>
      <Rect fill="#FED7AA" height={20} width={26} x={8} y={20} />
      <Path d="M21 20h13v20H21Z" fill="#FDBA74" />
      <Path d="M3 22 21 6l18 16-3 3L21 12 6 25Z" fill="#EA580C" />
      <Rect fill="#9A3412" height={13} rx={1.5} width={9} x={16.5} y={27} />
    </>
  ),
  /** Many rooms: the house with a second roof peeking out behind it. */
  houses: (
    <>
      <Path d="M18 13 30 3l13 11.5-2.5 2.5L30 8.5 20 16.5Z" fill="#FDBA74" />
      <Rect fill="#FFEDD5" height={10} width={14} x={25} y={15} />
      <Rect fill="#FED7AA" height={18} width={24} x={6} y={23} />
      <Path d="M18 23h12v18H18Z" fill="#FDBA74" />
      <Path d="M2 25 18 11l16 14-2.6 2.6L18 16 4.6 27.6Z" fill="#EA580C" />
      <Rect fill="#9A3412" height={12} rx={1.5} width={8} x={14} y={29} />
    </>
  ),
  /** A bed: a vacancy is a free one. */
  bed: (
    <>
      <Rect fill="#6366F1" height={16} rx={3} width={36} x={3} y={9} />
      <Rect fill={WHITE} height={7} rx={3} width={11} x={7} y={14} />
      <Rect fill={WHITE} height={7} rx={3} width={11} x={22} y={14} />
      <Rect fill="#A5B4FC" height={11} rx={3} width={40} x={1} y={23} />
      <Rect fill="#4F46E5" height={8} rx={2} width={4} x={2} y={33} />
      <Rect fill="#4F46E5" height={8} rx={2} width={4} x={22} y={33} />
    </>
  ),
  /** An item in a room: a cardboard box. */
  item: (
    <>
      <Path d="M21 4 38 12v19L21 40 4 31V12Z" fill="#F59E0B" />
      <Path d="M21 21 38 12v19L21 40Z" fill="#D97706" />
      <Path d="M4 12 21 4l17 8-17 9Z" fill="#FCD34D" />
      <Path d="M12.5 8 29.5 16.5v7l-4 2v-7L8.5 10Z" fill="#FEF3C7" />
    </>
  ),
  /** A notice: a red megaphone. */
  megaphone: (
    <>
      <Path d="M18 11c7 0 13-3 17-7v32c-4-4-10-7-17-7Z" fill="#EF4444" />
      <Path d="M18 20h17v16c-4-4-10-7-17-7Z" fill="#DC2626" />
      <Rect fill="#FCA5A5" height={18} rx={4} width={14} x={4} y={11} />
      <Path d="M9 29h7l2 11a2.5 2.5 0 0 1-2.5 3H13a2.5 2.5 0 0 1-2.5-2Z" fill="#B91C1C" />
    </>
  ),
  /** The property board: a clipboard. */
  board: (
    <>
      <Rect fill="#B45309" height={36} rx={4} width={30} x={5} y={6} />
      <Rect fill={WHITE} height={28} rx={2} width={22} x={9} y={11} />
      <Rect fill="#64748B" height={8} rx={2.5} width={14} x={13} y={3} />
      <Rect fill="#CBD5E1" height={2.6} rx={1.3} width={14} x={13} y={18} />
      <Rect fill="#CBD5E1" height={2.6} rx={1.3} width={10} x={13} y={23.5} />
      <Rect fill="#CBD5E1" height={2.6} rx={1.3} width={12} x={13} y={29} />
    </>
  ),
  /** A board's category: a yellow folder. */
  folder: (
    <>
      <Path d="M4 10a4 4 0 0 1 4-4h9l4 5h13a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill="#F59E0B" />
      <Path d="M4 17a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v18a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill="#FBBF24" />
    </>
  ),
  /** A tenant's concern: a rose bubble with a warning. */
  concern: (
    <>
      <Path d="M8 5h26a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H17l-8 7v-7H8a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z" fill="#F43F5E" />
      <Path d="M21 5h13a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H21Z" fill="#E11D48" />
      <Rect fill={WHITE} height={11} rx={1.8} width={3.6} x={19.2} y={10} />
      <Circle cx={21} cy={26} fill={WHITE} r={2.2} />
    </>
  ),
  /** The meals: a steaming pot. */
  pot: (
    <>
      <Path d="M14 9c-2-2 2-3 0-5M21 9c-2-2 2-3 0-5M28 9c-2-2 2-3 0-5" fill="none" stroke="#94A3B8" strokeLinecap="round" strokeWidth={2.2} />
      <Rect fill="#475569" height={5} rx={2.5} width={34} x={4} y={13} />
      <Rect fill="#64748B" height={4} rx={2} width={8} x={17} y={10} />
      <Path d="M7 18h28v15a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z" fill="#64748B" />
      <Path d="M21 18h14v15a6 6 0 0 1-6 6h-8Z" fill="#475569" />
      <Rect fill="#334155" height={4} rx={2} width={6} x={1} y={21} />
      <Rect fill="#334155" height={4} rx={2} width={6} x={35} y={21} />
    </>
  ),
  /** The weekly menu: a plate with fork and knife. */
  menu: (
    <>
      <Circle cx={21} cy={22} fill="#E2E8F0" r={15} />
      <Circle cx={21} cy={22} fill={WHITE} r={10} />
      <Circle cx={21} cy={22} fill="#FDE68A" r={6} />
      <Path d="M2.5 6v8a2.5 2.5 0 0 0 5 0V6M5 14v24" fill="none" stroke="#F97316" strokeLinecap="round" strokeWidth={2.4} />
      <Path d="M39 38V6c-3 2-4.5 6-4.5 11v5H39" fill="#F97316" stroke="#F97316" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
    </>
  ),
  /** A staff member: a sky ID card. */
  staff: (
    <>
      <Rect fill="#E0F2FE" height={28} rx={4} width={38} x={2} y={9} />
      <Path d="M6 9h30a4 4 0 0 1 4 4v3H2v-3a4 4 0 0 1 4-4Z" fill="#0EA5E9" />
      <Circle cx={13} cy={24} fill="#0284C7" r={4} />
      <Path d="M6.5 34a6.5 6.5 0 0 1 13 0Z" fill="#0284C7" />
      <Rect fill="#7DD3FC" height={3} rx={1.5} width={13} x={23} y={22} />
      <Rect fill="#BAE6FD" height={3} rx={1.5} width={9} x={23} y={28} />
    </>
  ),
  /** A manager: a teal person in a red tie. */
  manager: (
    <>
      <Circle cx={19} cy={12} fill="#14B8A6" r={8} />
      <Circle cx={16.6} cy={9.6} fill="#99F6E4" r={2.4} />
      <Path d="M4 40c0-9 6.7-15 15-15s15 6 15 15Z" fill="#0D9488" />
      <Path d="M19 25c8.3 0 15 6 15 15H19Z" fill="#0F766E" />
      <Path d="M19 25.5 16.5 29l2.5 10 2.5-10Z" fill="#EF4444" />
    </>
  ),
  /** A salary: a green banknote. */
  salary: (
    <>
      <Rect fill="#22C55E" height={26} rx={4} width={40} x={1} y={9} />
      <Path d="M21 9h16a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H21Z" fill="#16A34A" />
      <Circle cx={21} cy={22} fill="#BBF7D0" r={8} />
      <Path d="M17.5 18h7M17.5 21h7M18.5 18c3.4 0 3.4 6 0 6h-.6l5 4.4" fill="none" stroke="#15803D" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
      <Circle cx={7} cy={22} fill="#BBF7D0" r={2} />
    </>
  ),
} satisfies Record<string, ReactNode>;

/** The verbs: a white glyph drawn around (0, 0), on a disc of the verb's colour. */
const MARKS: Record<string, { color: string; glyph: ReactNode }> = {
  plus: { color: "#16A34A", glyph: <Path d="M0-4.5v9M-4.5 0h9" /> },
  check: { color: "#16A34A", glyph: <Path d="m-4.2 0 3 3 5.4-5.6" /> },
  cross: { color: "#DC2626", glyph: <Path d="m-3.6-3.6 7.2 7.2M3.6-3.6l-7.2 7.2" /> },
  pencil: { color: "#2563EB", glyph: <Path d="M2.6-4.6a1.6 1.6 0 0 1 2.2 2.2L-1.6 4l-3.4.9.9-3.4Z" /> },
  search: { color: "#4F46E5", glyph: <><Circle cx={-1} cy={-1} r={3.2} /><Path d="m1.4 1.4 3 3" /></> },
  clock: { color: "#D97706", glyph: <><Circle r={4.6} /><Path d="M0-2.4V0l1.8 1.6" /></> },
  /** Into the thing: money in, moving in. */
  arrowIn: { color: "#16A34A", glyph: <Path d="M4-4-3 3M-3-2.2V3h5.2" /> },
  /** Out of it: money out, moving out. */
  arrowOut: { color: "#EA580C", glyph: <Path d="M-4 4 3-3M-2.2-3H3v5.2" /> },
  /** More of it: a raise, an extra charge. */
  arrowUp: { color: "#7C3AED", glyph: <Path d="M0 4.6v-9M-3.6-1 0-4.6 3.6-1" /> },
  swap: { color: "#0D9488", glyph: <Path d="M-4.4-2h8.4l-2.4-2.4M4.4 2h-8.4l2.4 2.4" /> },
  lock: { color: "#475569", glyph: <><Rect height={5} rx={1} width={7.4} x={-3.7} y={-0.6} /><Path d="M-2-0.6v-1.8a2 2 0 0 1 4 0v1.8" /></> },
  wrench: { color: "#EA580C", glyph: <Path d="M4.2-3.4a2.8 2.8 0 0 1-3.6 3.6L-2.6 3.4a1.2 1.2 0 0 1-1.7-1.7L-1.2-1.5a2.8 2.8 0 0 1 3.6-3.6L.7-3.4l.4 1.4 1.4.4Z" /> },
  /** A kind of thing, set up once: a gear. */
  gear: { color: "#475569", glyph: <><Circle r={2.6} /><Path d="M0-5v1.4M0 3.6V5M-5 0h1.4M3.6 0H5M-3.5-3.5l1 1M2.5 2.5l1 1M-3.5 3.5l1-1M2.5-2.5l1-1" /></> },
  play: { color: "#2563EB", glyph: <Path d="M-2.4-4v8l6-4Z" fill={WHITE} /> },
  repeat: { color: "#0D9488", glyph: <Path d="M-4.4 0a3 3 0 0 1 3-3H4M2.4-4.6 4-3 2.4-1.4M4.4 0a3 3 0 0 1-3 3H-4M-2.4 4.6-4 3l1.6-1.6" /> },
  rupee: { color: "#16A34A", glyph: <Path d="M-3-4.2h6M-3-1.6h6M-2-4.2c3.4 0 3.4 5.2 0 5.2h-.6L2.6 5" /> },
  person: { color: "#7C3AED", glyph: <><Circle cy={-1.8} r={2.2} /><Path d="M-4 4.4a4 4 0 0 1 8 0" /></> },
  percent: { color: "#DB2777", glyph: <><Path d="M3.6-3.6-3.6 3.6" /><Circle cx={-2.6} cy={-2.6} fill={WHITE} r={1.1} /><Circle cx={2.6} cy={2.6} fill={WHITE} r={1.1} /></> },
  reply: { color: "#2563EB", glyph: <Path d="M4.4 4V2.4A3.4 3.4 0 0 0 1 -1h-5.4M-1.6-4-4.4-1l2.8 3" /> },
  alert: { color: "#DC2626", glyph: <Path d="M0-4.4v5M0 4.2v.1" /> },
  /** Fewer of them: an end of employment, a person leaving. */
  minus: { color: "#DC2626", glyph: <Path d="M-4.5 0h9" /> },
  adjust: { color: "#4F46E5", glyph: <Path d="M-4.4-2.2h8.8M-4.4 2.2h8.8M-1.6-4.2v4M1.6.2v4" /> },
  /** Someone walking in. */
  walk: { color: "#2563EB", glyph: <><Circle cx={0.6} cy={-3.4} fill={WHITE} r={1.5} /><Path d="M-0.4-1 1 2.2l-2.4 2.6M1 2.2l2 2.4M-0.4-1l-2.6 1.6M-0.4-1l2.4.6" /></> },
};

type Base = keyof typeof BASES;
type Mark = keyof typeof MARKS;

function icon(name: string, base: Base, mark: Mark) {
  const { color, glyph } = MARKS[mark];
  function ActionIcon({ knockout = WHITE, size = 24 }: IconProps) {
    return (
      <Svg fill="none" height={Number(size)} viewBox="0 0 48 48" width={Number(size)}>
        {BASES[base]}
        {/* The mark: a ring in the tile's colour, its disc, and the white glyph. */}
        <Circle cx={37} cy={37} fill={knockout} r={11} />
        <Circle cx={37} cy={37} fill={color} r={9} />
        <G stroke={WHITE} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} transform="translate(37 37)">
          {glyph}
        </G>
      </Svg>
    );
  }
  ActionIcon.displayName = name;
  return ActionIcon;
}

// Tenancies: the tenant.
export const TenancyNewIcon = icon("TenancyNewIcon", "person", "plus");
export const TenancyExistingIcon = icon("TenancyExistingIcon", "person", "check");
export const TenancyMoveInIcon = icon("TenancyMoveInIcon", "person", "arrowIn");
export const TenancyExitsIcon = icon("TenancyExitsIcon", "person", "clock");
export const TenancyRoomChangeIcon = icon("TenancyRoomChangeIcon", "person", "swap");
export const TenancyEndIcon = icon("TenancyEndIcon", "person", "arrowOut");
// Bookings: the calendar, and the token as a coin.
export const BookingNewIcon = icon("BookingNewIcon", "calendar", "plus");
export const BookingReviewIcon = icon("BookingReviewIcon", "calendar", "search");
export const BookingCounterIcon = icon("BookingCounterIcon", "calendar", "rupee");
export const BookingConfirmIcon = icon("BookingConfirmIcon", "calendar", "check");
export const BookingCancelIcon = icon("BookingCancelIcon", "calendar", "cross");
export const TokenVerifyIcon = icon("TokenVerifyIcon", "coin", "check");
export const TokenRecordIcon = icon("TokenRecordIcon", "coin", "plus");
export const TokenRefundIcon = icon("TokenRefundIcon", "coin", "arrowOut");
// Enquiries: the conversation.
export const EnquiryReplyIcon = icon("EnquiryReplyIcon", "chat", "reply");
export const EnquiryFollowUpIcon = icon("EnquiryFollowUpIcon", "chat", "clock");
export const EnquiryAssignIcon = icon("EnquiryAssignIcon", "chat", "person");
// Visits: the door they come through.
export const VisitScheduleIcon = icon("VisitScheduleIcon", "door", "plus");
export const VisitWalkInIcon = icon("VisitWalkInIcon", "door", "walk");
export const VisitAttendanceIcon = icon("VisitAttendanceIcon", "door", "check");
export const VisitFeedbackIcon = icon("VisitFeedbackIcon", "door", "pencil");
export const VisitRescheduleIcon = icon("VisitRescheduleIcon", "door", "clock");
export const VisitCancelIcon = icon("VisitCancelIcon", "door", "cross");
// Bills and payments: the bill.
export const BillNewIcon = icon("BillNewIcon", "bill", "plus");
export const BillPaymentIcon = icon("BillPaymentIcon", "bill", "arrowIn");
export const BillVerifyIcon = icon("BillVerifyIcon", "bill", "check");
export const BillDiscountIcon = icon("BillDiscountIcon", "bill", "percent");
export const BillChargeIcon = icon("BillChargeIcon", "bill", "arrowUp");
export const BillLateFeeIcon = icon("BillLateFeeIcon", "bill", "cross");
// Deposits: the money bag.
export const DepositAddIcon = icon("DepositAddIcon", "bag", "arrowIn");
export const DepositDeductIcon = icon("DepositDeductIcon", "bag", "arrowOut");
export const DepositSettleIcon = icon("DepositSettleIcon", "bag", "check");
export const DepositCloseIcon = icon("DepositCloseIcon", "bag", "lock");
// Expenses and budgets: the wallet.
export const ExpenseAddIcon = icon("ExpenseAddIcon", "wallet", "plus");
export const ExpenseRecurringIcon = icon("ExpenseRecurringIcon", "wallet", "repeat");
export const BudgetRaiseIcon = icon("BudgetRaiseIcon", "wallet", "arrowUp");
// Rooms: the house; items in them: the box.
export const RoomAddIcon = icon("RoomAddIcon", "house", "plus");
export const RoomBulkIcon = icon("RoomBulkIcon", "houses", "plus");
export const RoomEditIcon = icon("RoomEditIcon", "house", "pencil");
export const RoomMaintenanceIcon = icon("RoomMaintenanceIcon", "house", "wrench");
export const RoomReopenIcon = icon("RoomReopenIcon", "house", "check");
export const RoomVacancyIcon = icon("RoomVacancyIcon", "bed", "search");
export const RoomTypeIcon = icon("RoomTypeIcon", "house", "gear");
export const ItemAddIcon = icon("ItemAddIcon", "item", "plus");
export const ItemDamageIcon = icon("ItemDamageIcon", "item", "alert");
export const ItemRepairIcon = icon("ItemRepairIcon", "item", "wrench");
// Notices: the megaphone; the board: a clipboard and its folders.
export const NoticePostIcon = icon("NoticePostIcon", "megaphone", "plus");
export const NoticeScheduleIcon = icon("NoticeScheduleIcon", "megaphone", "clock");
export const NoticeRepeatIcon = icon("NoticeRepeatIcon", "megaphone", "repeat");
export const BoardItemIcon = icon("BoardItemIcon", "board", "plus");
export const BoardCategoryIcon = icon("BoardCategoryIcon", "folder", "plus");
// Concerns: the bubble with a warning.
export const ConcernTakeIcon = icon("ConcernTakeIcon", "concern", "plus");
export const ConcernAssignIcon = icon("ConcernAssignIcon", "concern", "person");
export const ConcernStartIcon = icon("ConcernStartIcon", "concern", "play");
export const ConcernUpdateIcon = icon("ConcernUpdateIcon", "concern", "pencil");
export const ConcernResolveIcon = icon("ConcernResolveIcon", "concern", "check");
// Meals: the menu and the pot.
export const MenuEditIcon = icon("MenuEditIcon", "menu", "pencil");
export const MenuItemIcon = icon("MenuItemIcon", "pot", "plus");
export const MealQuantitiesIcon = icon("MealQuantitiesIcon", "pot", "adjust");
// Team and salaries: the manager, the staff card, the salary note.
export const ManagerAddIcon = icon("ManagerAddIcon", "manager", "plus");
export const StaffAddIcon = icon("StaffAddIcon", "staff", "plus");
export const StaffEndIcon = icon("StaffEndIcon", "staff", "cross");
export const SalaryMonthIcon = icon("SalaryMonthIcon", "calendar", "rupee");
export const SalaryRecordIcon = icon("SalaryRecordIcon", "salary", "check");
export const SalaryAdjustIcon = icon("SalaryAdjustIcon", "salary", "adjust");
