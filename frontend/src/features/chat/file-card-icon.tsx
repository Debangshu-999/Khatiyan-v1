import { View } from "react-native";

import { RingSpinner } from "@/components/ring-spinner";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import { ArrowDown } from "lucide-react-native";

/**
 * A chat file's icon, as a messenger draws it (user, 2026-11-29): a white
 * circle holding a small white page, "PDF" written across the page for a PDF, and a
 * small down arrow at the circle's corner until this phone has downloaded it.
 */
export function FileCardIcon({
  color,
  downloaded,
  downloading = false,
  pdf,
  size = 44,
}: {
  /** The arrow badge's colour. */
  color: string;
  downloaded: boolean;
  /** Downloading now: a spinner in place of the arrow (user, 2026-11-29). */
  downloading?: boolean;
  pdf: boolean;
  size?: number;
}) {
  const page = size * 0.46;
  return (
    <View style={{ height: size, width: size }}>
      <View style={{ alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 999, height: size, justifyContent: "center", width: size }}>
        <Svg height={page} viewBox="0 0 20 24" width={page * (20 / 24)}>
          {/* The page with its folded corner. */}
          {/* A white page, outlined so it shows inside the white circle (user, 2026-11-29). */}
          <Path d="M3 0.6h8.8l6.6 6.6v14.6a1.6 1.6 0 0 1-1.6 1.6H3a1.6 1.6 0 0 1-1.6-1.6V2.2A1.6 1.6 0 0 1 3 0.6Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth={1.2} />
          <Path d="M11.8 0.6v4.8a1.6 1.6 0 0 0 1.6 1.6h5" fill="none" stroke="#94A3B8" strokeLinejoin="round" strokeWidth={1.2} />
          {pdf ? (
            <>
              <Rect fill="#E5484D" height={7.5} rx={1.6} width={16} x={-1} y={11.5} />
              <SvgText fill="#FFFFFF" fontSize={6.2} fontWeight="bold" textAnchor="middle" x={7} y={17.4}>
                PDF
              </SvgText>
            </>
          ) : (
            <Path d="M5 13h10M5 17h7" stroke="#94A3B8" strokeLinecap="round" strokeWidth={1.8} />
          )}
        </Svg>
      </View>
      {downloaded ? null : (
        // Not downloaded yet: a down arrow at the circle's corner.
        <View
          style={{
            alignItems: "center",
            backgroundColor: downloading ? "#FFFFFF" : color,
            borderColor: "#FFFFFF",
            borderRadius: 999,
            borderWidth: 2,
            bottom: -2,
            height: 18,
            justifyContent: "center",
            position: "absolute",
            right: -2,
            width: 18,
          }}
        >
          {downloading ? (
            // The app's own ring spinner (user, 2026-11-29).
            <RingSpinner size={14} stroke={2.4} />
          ) : (
            <ArrowDown color="#FFFFFF" size={11} strokeWidth={3} />
          )}
        </View>
      )}
    </View>
  );
}
