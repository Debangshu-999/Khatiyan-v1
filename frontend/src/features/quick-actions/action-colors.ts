import { QUICK_ACTIONS, type QuickAction } from "./catalogue";

export type QuickActionColors = { ink: string; fill: string; border: string };
const LIGHT: QuickActionColors = { ink: "#235DB8", fill: "#EDF4FF", border: "#D6E6FF" };
const DARK: QuickActionColors = { ink: "#9BBEFF", fill: "#172945", border: "#29456B" };

/** The count badge's blue, on Home, in category grids and in search. */
export function quickActionColors(_action: Pick<QuickAction, "id" | "category">, isDark = false): QuickActionColors {
  return isDark ? DARK : LIGHT;
}

/** An icon's colours: a deeper outline over a pale fill of the same hue, like Home's digest icons. */
export type QuickActionHue = { fill: string; stroke: string };

const HUES: QuickActionHue[] = [
  { fill: "#DBEAFE", stroke: "#2563EB" }, // blue
  { fill: "#CCFBF1", stroke: "#0F766E" }, // teal
  { fill: "#EDE9FE", stroke: "#7C3AED" }, // violet
  { fill: "#FFEDD5", stroke: "#EA580C" }, // orange
  { fill: "#DCFCE7", stroke: "#16A34A" }, // green
  { fill: "#FFE4E6", stroke: "#E11D48" }, // rose
  { fill: "#FEF3C7", stroke: "#B45309" }, // amber
  { fill: "#CFFAFE", stroke: "#0E7490" }, // cyan
  { fill: "#FCE7F3", stroke: "#DB2777" }, // pink
  { fill: "#E0E7FF", stroke: "#4F46E5" }, // indigo
];

/**
 * Every action in a colour of its own (user, 2026-11-22), taken in turn down the
 * catalogue so neighbouring tiles never share one. Fixed colours, the same in
 * light and dark, as the digest icons are.
 */
export function quickActionHue(action: Pick<QuickAction, "id">): QuickActionHue {
  const at = QUICK_ACTIONS.findIndex((entry) => entry.id === action.id);
  return HUES[(at < 0 ? 0 : at) % HUES.length];
}
