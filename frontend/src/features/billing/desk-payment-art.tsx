import { Circle, G, Path, Rect } from "react-native-svg";
import Svg from "react-native-svg";

import { C, OWNER, Person, phoneInHands, Qr, TENANT, Tick } from "@/features/auth/story/flat";

/**
 * Paying at the desk, drawn in the login banner's flat style (user, 2026-11-22),
 * in place of the two photos: the tenant at the front, the owner behind the
 * counter, and between them what changes hands. A card at a reader, a phone at a
 * QR stand, cash or a cheque passed across. Drawn on a 250 × 200 stage.
 */
export type DeskPaymentKind = "CARD" | "UPI" | "CASH" | "CHEQUE";

/** The part of the stage the scene fills, so it sits centred in its box (user, 2026-11-22). */
const VIEW = { h: 189, w: 236, x: 41, y: 43 };

/** The counter on the right, its top slab and front. */
function Counter() {
  return (
    <G>
      <Rect fill="#B9CBEA" height={9} rx={3} width={140} x={118} y={138} />
      <Rect fill="#C7D7F0" height={60} width={132} x={122} y={146} />
      <Rect fill="#B9CBEA" height={3} width={132} x={122} y={170} />
    </G>
  );
}

/** The floor line under the tenant. */
function Floor() {
  return <Rect fill="#D3E2F8" height={8} rx={4} width={214} x={44} y={194} />;
}

/** The owner behind the counter, one hand reaching across when something is handed over. */
function Owner({ reach }: { reach: boolean }) {
  return (
    <Person
      left={reach ? [-54, -114] : undefined}
      look={OWNER}
      scale={0.62}
      x={192}
      y={206}
    />
  );
}

/** A card reader on the counter, its screen ticking the payment. */
function CardReader() {
  return (
    <G>
      <Rect fill="#1B2340" height={30} rx={4} width={20} x={140} y={110} />
      <Rect fill={C.greenSoft} height={10} rx={2} width={14} x={143} y={113} />
      <Tick r={3.4} x={150} y={118} />
      {[0, 1, 2].map((row) => [0, 1, 2].map((col) => (
        <Circle cx={145 + col * 5} cy={128 + row * 3.6} fill="#8FA3C7" key={`${row}-${col}`} r={1.1} />
      )))}
      {/* The tap, in two green arcs. */}
      <Path d="M164,112 Q169,118 164,124" fill="none" stroke={C.green} strokeLinecap="round" strokeWidth={2} />
      <Path d="M168,108 Q176,118 168,128" fill="none" stroke={C.green} strokeLinecap="round" strokeOpacity={0.6} strokeWidth={2} />
    </G>
  );
}

/** A QR stand on the counter. */
function QrStand() {
  return (
    <G>
      <Path d="M140,140 L146,104 H170 L176,140 Z" fill="#2F6CD9" />
      <Qr size={20} x={148} y={110} />
    </G>
  );
}

/** What the tenant holds out: drawn in the tenant's own units, at the right hand. */
function Held({ kind }: { kind: DeskPaymentKind }) {
  if (kind === "CARD") {
    return (
      <G transform="rotate(-14 56 -120)">
        <Rect fill={C.primary} height={15} rx={2.4} width={24} x={44} y={-128} />
        <Rect fill="#1D2F6B" height={3} width={24} x={44} y={-124} />
        <Rect fill={C.yellow} height={4} rx={1} width={5} x={47} y={-119} />
      </G>
    );
  }
  if (kind === "CASH") {
    return (
      <G transform="rotate(-10 60 -120)">
        <Rect fill="#7BC89A" height={15} rx={2} width={30} x={48} y={-130} />
        <Rect fill={C.green} height={15} rx={2} width={30} x={51} y={-127} />
        <Circle cx={66} cy={-119.5} fill="#BFE8CF" r={4} />
      </G>
    );
  }
  if (kind === "CHEQUE") {
    return (
      <G transform="rotate(-8 64 -120)">
        <Rect fill={C.white} height={17} rx={2} width={38} x={46} y={-129} />
        <Rect fill="#9DB4E0" height={2} rx={1} width={20} x={50} y={-124} />
        <Rect fill="#9DB4E0" height={2} rx={1} width={14} x={50} y={-119.5} />
        <Path d="M66,-116 q3,-5 6,0 t6,0" fill="none" stroke={C.primary} strokeLinecap="round" strokeWidth={1.4} />
      </G>
    );
  }
  return null;
}

export function DeskPaymentArt({ height = 100, kind, width = 125 }: { height?: number; kind: DeskPaymentKind; width?: number }) {
  // The tenant's right hand out towards the counter; for UPI, a phone held up to the stand.
  const phone = kind === "UPI" ? phoneInHands({ cx: 50, cy: -128, h: 30, oneHand: "right", screen: null, w: 18 }) : null;
  const handsOver = kind === "CASH" || kind === "CHEQUE";
  return (
    <Svg height={height} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} width={width}>
      <Floor />
      <Owner reach={handsOver} />
      <Counter />
      {kind === "CARD" ? <CardReader /> : null}
      {kind === "UPI" ? <QrStand /> : null}
      <Person
        held={phone ? phone.held : <Held kind={kind} />}
        look={TENANT}
        over={phone ? phone.over(TENANT.skin) : undefined}
        right={phone ? phone.right : [55, -118]}
        scale={0.68}
        x={92}
        y={200}
      />
    </Svg>
  );
}
