/**
 * One square tool tile's width, three to a row with `gap` between them.
 *
 * <p>A pixel of slack comes off first (2026-11-27). At a fractional display
 * scale (125% on a laptop, many phones) the grid is e.g. 496.8px wide but
 * onLayout reports 497. Exact maths then made three tiles plus their gaps 0.2px
 * too wide and the third one wrapped, leaving two big tiles a row.
 */
export function toolTileWidth(measuredWidth: number, gap: number): number {
  if (measuredWidth <= 0) {
    return 0;
  }
  return Math.max(0, Math.floor((measuredWidth - 1 - gap * 2) / 3));
}
