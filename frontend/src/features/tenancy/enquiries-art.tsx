import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

/**
 * Enquiries, drawn (user, 2026-11-15): the picture it replaces, line for line (a
 * speech bubble with a question mark, a second bubble behind it to the right),
 * in colour. The front bubble blue with a white question mark, the one behind amber.
 */
export function EnquiriesArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="76 150 368 300" width={size}>
      <Defs>
        <LinearGradient id="enqFront" x1="0" x2="1" y1="0" y2="1">
          <Stop offset="0" stopColor="#6B98FF" />
          <Stop offset="1" stopColor="#2F5FE0" />
        </LinearGradient>
        <LinearGradient id="enqBack" x1="0" x2="1" y1="0" y2="1">
          <Stop offset="0" stopColor="#FFD873" />
          <Stop offset="1" stopColor="#F2A21E" />
        </LinearGradient>
      </Defs>

      {/* The bubble behind, its tail at the bottom right. */}
      <Path
        d="M296 262H390A34 34 0 0 1 424 296V370A34 34 0 0 1 390 404H388V436L350 404H296A34 34 0 0 1 262 370V296A34 34 0 0 1 296 262Z"
        fill="url(#enqBack)"
        stroke="#C27C00"
        strokeLinejoin="round"
        strokeWidth={10}
      />

      {/* The bubble in front, its tail at the bottom left. */}
      <Path
        d="M138 180H332A38 38 0 0 1 370 218V340A38 38 0 0 1 332 378H200L150 412V378H138A38 38 0 0 1 100 340V218A38 38 0 0 1 138 180Z"
        fill="url(#enqFront)"
        stroke="#1E3FA8"
        strokeLinejoin="round"
        strokeWidth={10}
      />
      {/* Light across the front bubble's top. */}
      <Path d="M140 196H330A24 24 0 0 1 352 214" fill="none" stroke="rgba(255, 255, 255, 0.45)" strokeLinecap="round" strokeWidth={8} />

      {/* The question mark. */}
      <Path
        d="M196 252C196 229 213 214 235 214C259 214 275 230 275 250C275 271 258 278 246 288C238 295 236 300 236 308"
        fill="none"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeWidth={22}
      />
      <Circle cx={236} cy={337} fill="#FFFFFF" r={13} />
    </Svg>
  );
}
