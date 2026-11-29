import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

/**
 * The owner Home's tools and digest cards as coloured vector drawings (user,
 * 2026-11-14), the same subjects as the old 3D pictures, in the style of the
 * workspace module drawings: flat colours, one shade, no plain white parts so
 * they stand on a white card. Each takes a size and draws on a 64 grid.
 */

const SKIN = "#F6C9A4";
const HAIR = "#2B2F45";
const PAPER = "#E8F0FE";
const PAPER_EDGE = "#9DB6E3";

function Frame({ children, size }: { children: React.ReactNode; size: number }) {
  return (
    <Svg height={size} viewBox="0 0 64 64" width={size}>
      {children}
    </Svg>
  );
}

/** A receipt with the rupee: the shared base of payment claims and expenses. */
function Receipt({ accent }: { accent: string }) {
  return (
    <>
      <Path d="M12 5h30l9 9v44l-4.6-3.2-4.6 3.2-4.6-3.2-4.6 3.2-4.6-3.2-4.6 3.2-4.6-3.2L12 58Z" fill={PAPER} stroke={PAPER_EDGE} strokeLinejoin="round" strokeWidth={1.4} />
      <Path d="M42 5v9h9Z" fill="#C9D8F2" />
      <Circle cx={30} cy={23} fill={accent} r={9} />
      <Path d="M26.4 18.8h7.2M26.4 21.6h7.2M27.6 18.8c4.4 0 4.4 5.8-.2 5.8l4.8 4.4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} />
      <Rect fill={accent} height={3.2} opacity={0.8} rx={1.6} width={18} x={18} y={37} />
      <Rect fill={accent} height={3.2} opacity={0.55} rx={1.6} width={13} x={18} y={43} />
    </>
  );
}

/** Payment claims: the receipt with a blue tick. */
export function PaymentClaimsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Receipt accent="#2F6CD9" />
      <Circle cx={48} cy={48} fill="#FFFFFF" r={12} />
      <Circle cx={48} cy={48} fill="#2F6CD9" r={10} />
      <Path d="M43.6 48.2l3 3 5.8-6.2" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
    </Frame>
  );
}

/** Expense tracker: the receipt in green with money going out. */
export function ExpenseTrackerArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Receipt accent="#1F9D63" />
      <Circle cx={48} cy={48} fill="#FFFFFF" r={12} />
      <Circle cx={48} cy={48} fill="#DDF5E8" r={10} />
      <Path d="M42.6 43.4l4.4 4.4 2.4-2.4 4.2 4.2M53.6 45v4.6H49" fill="none" stroke="#1F9D63" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} />
    </Frame>
  );
}

/** Service balance: a purple wallet. */
export function ServiceBalanceArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#7C4DDB" height={36} rx={10} width={52} x={6} y={16} />
      <Path d="M16 16l26-9a4 4 0 0 1 5 2.6L49 16Z" fill="#9B6CF0" />
      <Rect fill="#6A3CC8" height={14} rx={6} width={22} x={38} y={27} />
      <Circle cx={47} cy={34} fill="#F5C64A" r={3.4} />
      <Path d="M12 23c6-2 14-2 20 0" stroke="#A985F2" strokeLinecap="round" strokeWidth={2} />
    </Frame>
  );
}

/** Leads: an ID card on a clipboard under a magnifier. */
export function LeadsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#D08C4E" height={50} rx={5} width={38} x={6} y={8} />
      <Rect fill="#FFF3DE" height={40} rx={3} width={30} x={10} y={14} />
      <Rect fill="#6B7487" height={8} rx={3} width={16} x={17} y={4} />
      <Circle cx={20} cy={25} fill={SKIN} r={5} />
      <Path d="M14.6 24c0-4 2.4-6 5.4-6s5.4 2 5.2 5.6c-1.2-1.8-3-2.6-5.2-2.6s-4.2.8-5.4 3Z" fill={HAIR} />
      <Path d="M13 37c0-4 3-6.4 7-6.4s7 2.4 7 6.4Z" fill="#2F6CD9" />
      <Rect fill="#E2C9A6" height={3} rx={1.5} width={10} x={14} y={42} />
      <Rect fill="#E2C9A6" height={3} rx={1.5} width={14} x={14} y={47} />
      <Path d="M51 50l9 9" stroke="#5E6678" strokeLinecap="round" strokeWidth={6} />
      <Circle cx={43} cy={42} fill="#C9DEFB" r={12} stroke="#2F6CD9" strokeWidth={4} />
      <Path d="M37.6 40a6 6 0 0 1 5.4-4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.2} />
    </Frame>
  );
}

/** Vacancy finder: a bed under a magnifier. */
export function VacancyFinderArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#B9825A" height={30} rx={4} width={8} x={4} y={18} />
      <Rect fill="#C9936A" height={8} width={48} x={4} y={42} />
      <Rect fill="#F1E9DD" height={9} rx={3} width={44} x={8} y={34} />
      <Path d="M24 33h28v9H22Z" fill="#7FA6E8" />
      <Ellipse cx={17} cy={33} fill="#E6DCCB" rx={7} ry={4} />
      <Rect fill="#8A5A3C" height={8} width={4} x={6} y={50} />
      <Rect fill="#8A5A3C" height={8} width={4} x={46} y={50} />
      <Path d="M52 30l9 9" stroke="#5E6678" strokeLinecap="round" strokeWidth={6} />
      <Circle cx={43} cy={21} fill="#C9DEFB" opacity={0.95} r={12} stroke="#2F6CD9" strokeWidth={4} />
      <Path d="M37.6 19a6 6 0 0 1 5.4-4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth={2.2} />
    </Frame>
  );
}

/** Expenses: a brown wallet with a bill tucked in. */
export function ExpensesArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <G transform="rotate(8 34 16)">
        <Rect fill={PAPER} height={26} rx={2} stroke={PAPER_EDGE} strokeWidth={1.4} width={22} x={24} y={4} />
        <Rect fill="#2F6CD9" height={3} rx={1.5} width={12} x={28} y={10} />
        <Rect fill="#9DB6E3" height={3} rx={1.5} width={9} x={28} y={16} />
      </G>
      <Rect fill="#8E5A3A" height={34} rx={8} width={52} x={6} y={22} />
      <Path d="M6 32c0-6 4-10 10-10h34c4 0 8 4 8 8Z" fill="#A86C45" />
      <Rect fill="#7A4A2E" height={14} rx={6} width={20} x={40} y={33} />
      <Circle cx={48} cy={40} fill="#F5C64A" r={3} />
    </Frame>
  );
}

/** Deposit manager: a grey safe with its dial. */
export function DepositSafeArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#5E6678" height={48} rx={7} width={50} x={7} y={7} />
      <Rect fill="#8B93A5" height={40} rx={5} width={42} x={11} y={11} />
      <Circle cx={30} cy={31} fill="#5E6678" r={11} />
      <Circle cx={30} cy={31} fill="#C3C9D6" r={7.5} />
      {Array.from({ length: 8 }, (_, k) => (
        <Rect fill="#5E6678" height={4} key={k} rx={1} transform={`rotate(${k * 45} 30 31)`} width={2} x={29} y={22} />
      ))}
      <Circle cx={30} cy={31} fill="#3B4252" r={2.4} />
      <Rect fill="#3B4252" height={12} rx={2} width={4} x={45} y={25} />
      <Rect fill="#3B4252" height={5} rx={1.5} width={8} x={12} y={55} />
      <Rect fill="#3B4252" height={5} rx={1.5} width={8} x={44} y={55} />
    </Frame>
  );
}

/** Profit and loss: a chart with a green rise and a red fall. */
export function ProfitLossArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#EEF3FB" height={50} rx={7} stroke="#C8D3E3" strokeWidth={1.4} width={50} x={7} y={9} />
      <Path d="M14 22h36M14 32h36M14 42h36" stroke="#D7E0EC" strokeWidth={1.2} />
      <Path d="M14 30l10 10 8-6 12 12" fill="none" stroke="#E5484D" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
      <Path d="M44 39v7h-7" fill="none" stroke="#E5484D" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
      <Path d="M14 46l12-12 8 6 14-16" fill="none" stroke="#1F9D63" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
      <Path d="M41 24h7v7" fill="none" stroke="#1F9D63" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
    </Frame>
  );
}

/** VMS: a visitor with a backpack at the front desk, and a visitor badge. */
export function VisitorDeskArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      {/* The receptionist behind the desk. */}
      <Path d="M30 44c0-8 4-12 10-12s10 4 10 12Z" fill="#3B4252" />
      <Path d="M40 33l-2 3 2 7 2-7Z" fill="#DCE6F5" />
      <Circle cx={40} cy={24} fill={SKIN} r={7} />
      <Path d="M33 23c-.4-5.6 3-8.6 7-8.6s7.6 3 7 8c-1.4-2.6-4-3.6-7-3.6s-5.4 1.2-7 4.2Z" fill={HAIR} />
      <Rect fill="#C9844F" height={18} rx={2} width={34} x={24} y={42} />
      <Rect fill="#D99A62" height={4} rx={1} width={36} x={23} y={40} />
      {/* The visitor, from behind, with a backpack. */}
      <Path d="M2 64c0-12 6-18 14-18s14 6 14 18Z" fill="#E3D5C2" />
      <Rect fill="#3B4252" height={18} rx={5} width={18} x={7} y={46} />
      <Circle cx={16} cy={36} fill={HAIR} r={9} />
      <Path d="M8 36a8 8 0 0 1 16 0c-2-2-5-3-8-3s-6 1-8 3Z" fill="#40455D" />
      {/* The visitor badge. */}
      <Rect fill="#2F6CD9" height={22} rx={3} width={17} x={44} y={38} />
      <Rect fill="#DCE8FF" height={16} rx={2} width={13} x={46} y={42} />
      <Rect fill="#1F4FBF" height={4} rx={1} width={6} x={49.5} y={35.5} />
      <Circle cx={52.5} cy={47} fill="#2F6CD9" r={2.6} />
      <Path d="M48.6 53.6c.6-2.2 2.2-3.4 3.9-3.4s3.3 1.2 3.9 3.4Z" fill="#2F6CD9" />
    </Frame>
  );
}

/** Bookings: a blue calendar with a bed, a gold key and a green tick. */
export function BookingsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#2F6CD9" height={46} rx={7} width={46} x={12} y={8} />
      <Rect fill="#DCE8FF" height={32} rx={4} width={38} x={16} y={19} />
      {[22, 34, 46].map((x) => (
        <Rect fill="#9AA6B8" height={10} key={x} rx={2} width={4} x={x} y={4} />
      ))}
      <Path d="M24 40v-9h4v5h8v-3h7a3 3 0 0 1 3 3v7h-3v-3H27v3h-3Z" fill="#1F4FBF" />
      <Circle cx={31} cy={33} fill="#1F4FBF" r={2.4} />
      {/* The key. */}
      <G transform="rotate(30 12 30)">
        <Circle cx={12} cy={26} fill="#F5A524" r={7} />
        <Circle cx={12} cy={26} fill="#DCE8FF" r={2.6} />
        <Rect fill="#F5A524" height={22} rx={2} width={4.4} x={9.8} y={31} />
        <Rect fill="#F5A524" height={3} width={5} x={14} y={44} />
        <Rect fill="#F5A524" height={3} width={4} x={14} y={49} />
      </G>
      <Circle cx={51} cy={51} fill="#FFFFFF" r={10} />
      <Circle cx={51} cy={51} fill="#1F9D63" r={8.4} />
      <Path d="M47 51.2l2.8 2.8 5.2-5.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} />
    </Frame>
  );
}

/** Electricity (user, 2026-11-22): a grey room meter with its reading window and a yellow bolt. */
export function ElectricityArt({ centred = false, size }: { /** Optically centred in a square box: the meter is the weight, so it moves right (user, 2026-11-23). */ centred?: boolean; size: number }) {
  return (
    <Frame size={size}>
      <G transform={centred ? "translate(4 -1)" : undefined}>
      <Rect fill="#5E6678" height={50} rx={8} width={40} x={6} y={8} />
      <Rect fill="#8B93A5" height={42} rx={6} width={32} x={10} y={12} />
      <Rect fill="#1F2A3D" height={11} rx={2.5} width={24} x={14} y={17} />
      <Rect fill="#7FE0A8" height={3} rx={1} width={4} x={17} y={21} />
      <Rect fill="#7FE0A8" height={3} rx={1} width={4} x={23} y={21} />
      <Rect fill="#7FE0A8" height={3} rx={1} width={4} x={29} y={21} />
      <Circle cx={26} cy={41} fill="#C3C9D6" r={8} />
      <Path d="M26 41l4.6-4" stroke="#3B4252" strokeLinecap="round" strokeWidth={2.2} />
      <Circle cx={26} cy={41} fill="#3B4252" r={1.8} />
      <Path d="M47 18 36 37h9l-4 19 15-23h-9l5-15Z" fill="#F5C64A" stroke="#C98B12" strokeLinejoin="round" strokeWidth={1.6} />
      </G>
    </Frame>
  );
}

/** A fixed electricity charge (user, 2026-11-22): a month's calendar page with the amount, and a yellow bolt badge. */
export function FixedElectricityArt({ centred = false, size }: { /** Optically centred in a square box: the page is the weight, so it moves right (user, 2026-11-23). */ centred?: boolean; size: number }) {
  return (
    <Frame size={size}>
      <G transform={centred ? "translate(2 -1)" : undefined}>
      <Rect fill={PAPER} height={46} rx={7} stroke={PAPER_EDGE} strokeWidth={1.6} width={44} x={4} y={10} />
      <Path d="M4 17a7 7 0 0 1 7-7h30a7 7 0 0 1 7 7v5H4Z" fill="#2F6CD9" />
      <Rect fill="#1E4FA8" height={10} rx={2} width={4} x={14} y={5} />
      <Rect fill="#1E4FA8" height={10} rx={2} width={4} x={34} y={5} />
      <Circle cx={26} cy={38} fill="#2F6CD9" r={10} />
      <Path d="M21.6 32.4h8.8M21.6 35.6h8.8M23 32.4c5.2 0 5.2 6.6-.2 6.6l5.8 5.4" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
      <Circle cx={48} cy={46} fill="#F5C64A" r={13} stroke="#FFFFFF" strokeWidth={2} />
      <Path d="M50.5 37 43 48h5.4l-2 8 8-11.4h-5.4l1.5-7.6Z" fill="#FFFFFF" stroke="#C98B12" strokeLinejoin="round" strokeWidth={1.2} />
      </G>
    </Frame>
  );
}

/** Property tools' heading (user, 2026-11-22): a red toolbox with its handle, and a wrench across it. */
export function ToolboxArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M23 18v-5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v5" fill="none" stroke="#5E6678" strokeLinecap="round" strokeWidth={4} />
      <Rect fill="#E5484D" height={36} rx={6} width={56} x={4} y={18} />
      <Rect fill="#C53035" height={7} width={56} x={4} y={30} />
      <Rect fill="#F5C64A" height={11} rx={2.5} width={12} x={26} y={28} />
      <Rect fill="#B4232A" height={4} rx={2} width={8} x={9} y={49} />
      <Rect fill="#B4232A" height={4} rx={2} width={8} x={47} y={49} />
    </Frame>
  );
}

/** Quick actions' heading (user, 2026-11-22): a yellow bolt with two blue speed lines. */
export function QuickActionsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M5 26h13M9 36h11" stroke="#2F6CD9" strokeLinecap="round" strokeWidth={4.5} />
      <Path d="M5 16h8" stroke="#9DB6E3" strokeLinecap="round" strokeWidth={4.5} />
      <Path d="M40 4 20 34h13l-5 26 26-36H40l6-20Z" fill="#F5C64A" stroke="#C98B12" strokeLinejoin="round" strokeWidth={2.4} />
    </Frame>
  );
}

/** Dashboard Billing (user, 2026-11-22): a bill with a green rupee, and gold coins collected in front of it. */
export function BillingDivisionArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Receipt accent="#1F9D63" />
      <Ellipse cx={48} cy={55} fill="#C98B12" rx={11} ry={4} />
      <Rect fill="#C98B12" height={6} width={22} x={37} y={49} />
      <Ellipse cx={48} cy={49} fill="#F5C64A" rx={11} ry={4} />
      <Ellipse cx={48} cy={47} fill="#C98B12" rx={11} ry={4} />
      <Rect fill="#C98B12" height={6} width={22} x={37} y={41} />
      <Ellipse cx={48} cy={41} fill="#F5C64A" rx={11} ry={4} />
    </Frame>
  );
}

/** Dashboard Finance (user, 2026-11-22): a pie of income, costs and profit. */
export function FinanceDivisionArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={30} cy={34} fill="#2F6CD9" r={24} />
      <Path d="M30 34V10a24 24 0 0 1 22.8 16.6Z" fill="#1F9D63" />
      <Path d="M30 34l22.8-7.4A24 24 0 0 1 44 53.4Z" fill="#F5A524" />
      <Path d="M36 6a24 24 0 0 1 20 16.4L36 29Z" fill="#1F9D63" opacity={0.35} />
    </Frame>
  );
}

/** Leads' biggest drop (user, 2026-11-22): three falling bars and a red badge with a down arrow. */
export function BiggestDropArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Rect fill="#2F6CD9" height={40} rx={4} width={11} x={6} y={14} />
      <Rect fill="#7FA6E8" height={28} rx={4} width={11} x={21} y={26} />
      <Rect fill="#C9DEFB" height={14} rx={4} width={11} x={36} y={40} />
      <Rect fill="#9AA6B8" height={3} rx={1.5} width={52} x={4} y={55} />
      <Circle cx={47} cy={17} fill="#E5484D" r={12} stroke="#FFFFFF" strokeWidth={2.4} />
      <Path d="M47 11v11M42 18l5 5 5-5" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
    </Frame>
  );
}

/** Meal attendance history (user, 2026-11-22): a plate with a fork and knife, and a violet clock badge. */
export function MealHistoryArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Circle cx={28} cy={32} fill="#DCE6F5" r={22} />
      <Circle cx={28} cy={32} fill="#FFFFFF" r={15} stroke="#C9D8F2" strokeWidth={2} />
      {/* A fork at the left: three tines joined over its handle (user, 2026-11-22). */}
      <Path d="M3 9v8M6.5 9v8M10 9v8M3 16.5c0 3 1.6 4.5 3.5 4.5S10 19.5 10 16.5" fill="none" stroke="#5E6678" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
      <Rect fill="#5E6678" height={30} rx={1.6} width={3.2} x={4.9} y={20} />
      {/* A knife at the right: a curved blade on its handle. */}
      <Path d="M58.5 9c-3.6 1.6-5.2 7.4-5.2 13.6V26h5.2Z" fill="#9AA6B8" stroke="#5E6678" strokeLinejoin="round" strokeWidth={1.4} />
      <Rect fill="#5E6678" height={24} rx={1.6} width={3.6} x={54.9} y={26} />
      <Circle cx={46} cy={46} fill="#7C3AED" r={12} stroke="#FFFFFF" strokeWidth={2.4} />
      <Path d="M46 40v6.4l4 2.6" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} />
    </Frame>
  );
}

/** No attendance yet (user, 2026-11-22): an empty plate with a soft dash where the food would be. */
export function EmptyMealArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Ellipse cx={32} cy={52} fill="#E4EAF3" rx={22} ry={4} />
      <Circle cx={32} cy={32} fill="#DCE6F5" r={20} />
      <Circle cx={32} cy={32} fill="#FFFFFF" r={13} stroke="#C9D8F2" strokeWidth={2} />
      <Path d="M26 32h12" stroke="#C9D8F2" strokeDasharray="0.1 5" strokeLinecap="round" strokeWidth={3} />
    </Frame>
  );
}

/** Meal reviews (user, 2026-11-22): a blue speech bubble with a gold star on it. */
export function MealReviewsArt({ size }: { size: number }) {
  return (
    <Frame size={size}>
      <Path d="M12 6h40a7 7 0 0 1 7 7v24a7 7 0 0 1-7 7H28l-11 10V44h-5a7 7 0 0 1-7-7V13a7 7 0 0 1 7-7Z" fill="#2F6CD9" />
      <Path d="M5 13a7 7 0 0 1 7-7h40a7 7 0 0 1 7 7v4H5Z" fill="#2559BD" />
      <Path d="M32 13l4.4 9 9.8 1.4-7.1 6.9 1.7 9.8-8.8-4.6-8.8 4.6 1.7-9.8-7.1-6.9 9.8-1.4Z" fill="#F5C64A" stroke="#C98B12" strokeLinejoin="round" strokeWidth={1.4} />
    </Frame>
  );
}
