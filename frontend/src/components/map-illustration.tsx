import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme/use-theme";

/**
 * A drawn street map, the backdrop of the "set location" and "Manage nearby
 * places" cards (user, 2026-11-26).
 *
 * <p>Vector, not the old raster preview: it stays crisp at any card size and
 * has its own dark palette instead of a pale photo glowing in dark mode. It is
 * decoration only, so it sits behind the card's content and takes no touches.
 * Fills its parent, which must clip (`overflow: "hidden"`) to its own corners.
 */
export const MapIllustration = memo(function MapIllustration() {
  const { colors, isDark } = useTheme();
  const p = isDark ? DARK : LIGHT;

  return (
    // A positioned View around the Svg: on web a bare Svg paints over absolute siblings.
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 160" width="100%">
        <Rect fill={p.land} height={160} width={400} x={0} y={0} />

        {/* The street grid, turned a little so it doesn't read as a spreadsheet. */}
        <G transform="rotate(-10 200 80)">
          {BLOCKS.map((b, i) => (
            <Rect fill={p.block} height={b.h} key={i} rx={1.6} width={b.w} x={b.x} y={b.y} />
          ))}
          {GRID_X.map((x) => (
            <Rect fill={p.road} height={320} key={`x${x}`} width={5} x={x - 2.5} y={-80} />
          ))}
          {GRID_Y.map((y) => (
            <Rect fill={p.road} height={5} key={`y${y}`} width={560} x={-80} y={y - 2.5} />
          ))}
        </G>

        {/* Park with a lake and trees. */}
        <Path d="M-10 70 C20 58 70 62 104 74 C128 84 132 118 122 150 L118 175 L-10 175 Z" fill={p.park} />
        <Path d="M26 104 C34 88 62 88 72 100 C82 112 70 128 52 128 C34 128 20 118 26 104 Z" fill={p.water} />
        <Path d="M330 -10 C340 8 362 14 380 6 L410 -10 Z" fill={p.park} />
        {TREES.map(([x, y, r], i) => (
          <Circle cx={x} cy={y} fill={p.tree} key={i} r={r} />
        ))}

        {/* The river, then the main roads over everything. */}
        <Path d="M150 -10 C140 30 168 60 160 92 C152 124 176 146 190 172" fill="none" stroke={p.water} strokeLinecap="round" strokeWidth={5} />
        <Path d="M-10 138 C80 112 170 120 250 108 C310 99 360 70 410 64" fill="none" stroke={p.casing} strokeLinecap="round" strokeWidth={11} />
        <Path d="M-10 138 C80 112 170 120 250 108 C310 99 360 70 410 64" fill="none" stroke={p.mainRoad} strokeLinecap="round" strokeWidth={8} />
        <Path d="M232 -10 C238 30 228 70 250 108 C262 128 262 148 258 172" fill="none" stroke={p.casing} strokeLinecap="round" strokeWidth={9} />
        <Path d="M232 -10 C238 30 228 70 250 108 C262 128 262 148 258 172" fill="none" stroke={p.mainRoad} strokeLinecap="round" strokeWidth={6} />
        <Circle cx={250} cy={108} fill={p.park} r={7} stroke={p.mainRoad} strokeWidth={4} />

        {/* The pin. */}
        <G transform="translate(300 44)">
          <Path d="M0 18 C-7 9 -9 5 -9 0 A9 9 0 0 1 9 0 C9 5 7 9 0 18 Z" fill={colors.primary} />
          <Circle cx={0} cy={0} fill={p.pinDot} r={3.4} />
        </G>
      </Svg>
    </View>
  );
});

const LIGHT = {
  block: "#E6E1D8",
  casing: "#E1DCD3",
  land: "#F3F0EA",
  mainRoad: "#FFFFFF",
  park: "#DDE9D4",
  pinDot: "#FFFFFF",
  road: "#FBFAF7",
  tree: "#C3D8B8",
  water: "#BBD7EC",
};

const DARK = {
  block: "#222C3B",
  casing: "#141B26",
  land: "#19212D",
  mainRoad: "#334055",
  park: "#1C3128",
  pinDot: "#19212D",
  road: "#2A3546",
  tree: "#24402F",
  water: "#1D3A57",
};

/** Street lines of the rotated grid, in the grid's own space. */
const GRID_X = [-60, 0, 62, 128, 196, 262, 330, 396, 460];
const GRID_Y = [-40, 8, 54, 100, 146, 196];

/** A fixed pseudo-random sequence, so the map is the same on every render and device. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Two or three buildings to a row, two rows to each block of the grid. */
const BLOCKS = (() => {
  const rand = seeded(7);
  const out: { h: number; w: number; x: number; y: number }[] = [];
  for (let i = 0; i < GRID_X.length - 1; i++) {
    for (let j = 0; j < GRID_Y.length - 1; j++) {
      const x0 = GRID_X[i] + 6;
      const x1 = GRID_X[i + 1] - 6;
      const y0 = GRID_Y[j] + 6;
      const y1 = GRID_Y[j + 1] - 6;
      const rowH = (y1 - y0 - 4) / 2;
      for (let row = 0; row < 2; row++) {
        let x = x0;
        while (x < x1 - 6) {
          const w = Math.min(8 + rand() * 12, x1 - x);
          const h = rowH * (0.6 + rand() * 0.4);
          if (rand() > 0.12) {
            out.push({ h, w, x, y: y0 + row * (rowH + 4) + (rowH - h) / 2 });
          }
          x += w + 3 + rand() * 3;
        }
      }
    }
  }
  return out;
})();

const TREES: [number, number, number][] = [
  [12, 82, 4], [88, 80, 3.5], [104, 96, 4], [96, 126, 3.5], [16, 140, 4], [62, 146, 3.5],
  [110, 140, 3], [44, 78, 3], [350, 4, 3.5], [370, 0, 3],
];
