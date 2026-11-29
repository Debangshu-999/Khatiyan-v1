import { View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";

/**
 * The identity card the Aadhaar check wears everywhere (user, 2026-11-28, in
 * place of the fingerprint): a white card with saffron and green stripes, a
 * photo, text lines, a masked number on the photo's bottom line and a red rule.
 * No emblem, no logo, no QR. An original drawing, not the Aadhaar mark.
 *
 * A corner disc says where things stand: a green tick once verified, a blue up
 * arrow where the e-Aadhaar is to be uploaded, a red cross when the check
 * did not pass (user, 2026-11-29). Above 48pt the full card is drawn,
 * below it a simpler one that stays crisp at row size. Takes lucide's props, so
 * it drops in where an icon component is expected; colour and stroke are ignored.
 */
export function IdentityCardArt({
  size = 32,
  status,
}: {
  size?: number | string;
  status?: "verified" | "upload" | "failed";
  color?: unknown;
  strokeWidth?: unknown;
}) {
  const px = typeof size === "number" ? size : Number(size) || 32;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {px >= 48 ? <FullCard size={px} status={status} /> : <CompactCard size={px} status={status} />}
    </View>
  );
}

/** The corner disc: white-ringed, with a tick or an up arrow. */
function StatusDisc({ cx, cy, r, status }: { cx: number; cy: number; r: number; status: "verified" | "upload" | "failed" }) {
  const fill = status === "verified" ? "#16A34A" : status === "failed" ? "#DC2626" : "#2F6BEA";
  const stroke = r * 0.22;
  return (
    <G>
      <Circle cx={cx} cy={cy} fill={fill} r={r} stroke="#FFFFFF" strokeWidth={r * 0.28} />
      {status === "verified" ? (
        <Path
          d={`M${cx - r * 0.42} ${cy + r * 0.02} L${cx - r * 0.1} ${cy + r * 0.34} L${cx + r * 0.44} ${cy - r * 0.28}`}
          fill="none"
          stroke="#FFFFFF"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={stroke}
        />
      ) : status === "failed" ? (
        <Path
          d={`M${cx - r * 0.32} ${cy - r * 0.32} L${cx + r * 0.32} ${cy + r * 0.32} M${cx + r * 0.32} ${cy - r * 0.32} L${cx - r * 0.32} ${cy + r * 0.32}`}
          fill="none"
          stroke="#FFFFFF"
          strokeLinecap="round"
          strokeWidth={stroke}
        />
      ) : (
        <Path
          d={`M${cx} ${cy + r * 0.44} V${cy - r * 0.4} M${cx - r * 0.36} ${cy - r * 0.06} L${cx} ${cy - r * 0.42} L${cx + r * 0.36} ${cy - r * 0.06}`}
          fill="none"
          stroke="#FFFFFF"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={stroke}
        />
      )}
    </G>
  );
}

/** The whole card, for large spots: the upload card, headers. */
function FullCard({ size, status }: { size: number; status?: "verified" | "upload" | "failed" }) {
  // 400 x 270: the card is 380 x 240, room round it for its disc.
  return (
    <Svg height={(size * 270) / 400} viewBox="0 0 400 270" width={size}>
      <Rect fill="#000000" fillOpacity={0.06} height={240} rx={22} width={380} x={4} y={12} />
      <Rect fill="#FFFFFF" height={240} rx={22} stroke="#D5DAE3" strokeWidth={3} width={380} x={0} y={4} />
      <Rect fill="#F28C1B" height={11} rx={5.5} width={180} x={28} y={30} />
      <Rect fill="#2E9E46" height={11} rx={5.5} width={230} x={28} y={50} />
      <Rect fill="#EEF1F6" height={104} rx={12} width={88} x={28} y={82} />
      <Circle cx={72} cy={116} fill="#8A93A3" r={19} />
      <Path d="M38 186 C40 154 56 142 72 142 C88 142 104 154 106 186Z" fill="#8A93A3" />
      <Rect fill="#C9CFD9" height={10} rx={5} width={200} x={134} y={88} />
      <Rect fill="#C9CFD9" height={10} rx={5} width={150} x={134} y={108} />
      <Rect fill="#C9CFD9" height={10} rx={5} width={176} x={134} y={128} />
      <SvgText fill="#3B4252" fontSize={24} fontWeight="bold" letterSpacing={1.5} x={134} y={186}>
        XXXX XXXX XXXX
      </SvgText>
      <Rect fill="#D62828" height={4} rx={2} width={332} x={24} y={200} />
      <Rect fill="#D5DAE3" height={8} rx={4} width={76} x={68} y={218} />
      <Rect fill="#D5DAE3" height={8} rx={4} width={150} x={160} y={218} />
      {status ? <StatusDisc cx={356} cy={222} r={40} status={status} /> : null}
    </Svg>
  );
}

/** A simpler card that stays crisp at row size: stripes, face, a line, the number, the red rule. */
function CompactCard({ size, status }: { size: number; status?: "verified" | "upload" | "failed" }) {
  // 40 x 32: the card is 32 x 23, its disc over the bottom-right corner.
  return (
    <Svg height={(size * 32) / 40} viewBox="0 0 40 32" width={size}>
      <Rect fill="#FFFFFF" height={23} rx={4.5} stroke="#C9CFD9" strokeWidth={1.2} width={32} x={1} y={2} />
      <Rect fill="#F28C1B" height={2} rx={1} width={12} x={5} y={5.5} />
      <Rect fill="#2E9E46" height={2} rx={1} width={16} x={5} y={9} />
      <Circle cx={9} cy={15} fill="#8A93A3" r={2} />
      <Path d="M5.5 21 C6 18 7.5 17.4 9 17.4 C10.5 17.4 12 18 12.5 21Z" fill="#8A93A3" />
      <Rect fill="#C9CFD9" height={1.8} rx={0.9} width={14} x={14} y={13} />
      <Rect fill="#3B4252" fillOpacity={0.75} height={2.6} rx={0.8} width={15.5} x={14} y={18.2} />
      <Rect fill="#D62828" height={1.2} rx={0.6} width={25} x={4.5} y={22} />
      {status ? <StatusDisc cx={33} cy={24.5} r={6.2} status={status} /> : null}
    </Svg>
  );
}
