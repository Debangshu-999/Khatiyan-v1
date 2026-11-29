import { Image, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { useIsSkeleton } from "@/components/skeletons/boundary";
import { Skeleton } from "@/components/skeletons/primitives";

import { initialsOf } from "@/features/chat/chat-time";
import { useTheme } from "@/theme/use-theme";

/**
 * Somebody's face, or their initials.
 *
 * <p>Photos are rare — uploading one is declared but not wired — so initials are
 * the case to get right rather than the fallback to tolerate. The circle is
 * drawn either way, so a run of rows keeps its rhythm whether or not anyone has
 * a picture.
 */
export function ChatAvatar({
  name,
  photoUrl,
  size = 40,
  team,
}: {
  name: string;
  photoUrl?: string | null;
  size?: number;
  /**
   * The property's management team rather than a person: marked as a group.
   *
   * <p>A group glyph rather than a building. The tenant is writing to whoever
   * manages the place, several people behind one thread, and a building read
   * as "the property" instead of "the people you are talking to".
   */
  team?: boolean;
}) {
  const { colors } = useTheme();
  const isSkeleton = useIsSkeleton();

  // A plain disc while a list is loading, so sample names never show as initials.
  if (isSkeleton) {
    return <Skeleton height={size} radius={999} width={size} />;
  }

  if (team) {
    return (
      // Their property with a speech bubble, on a white disc (user, 2026-11-15).
      <View
        style={{
          alignItems: "center",
          backgroundColor: "#FFFFFF",
          borderColor: colors.border,
          borderRadius: 999,
          borderWidth: 1,
          height: size,
          justifyContent: "center",
          width: size,
        }}
      >
        <PropertyTeamArt size={Math.round(size * 0.7)} />
      </View>
    );
  }

  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={{
          backgroundColor: colors.surfaceSunken,
          borderRadius: 999,
          height: size,
          width: size,
        }}
      />
    );
  }

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderRadius: 999,
        height: size,
        justifyContent: "center",
        width: size,
      }}
    >
      <Text style={{ color: colors.inkSoft, fontSize: size * 0.32, fontWeight: "700" }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/**
 * The property team's mark (user, 2026-11-15): the tenant's building, windows
 * lit, with an orange speech bubble beside it. Talking to the place, not a person.
 */
export function PropertyTeamArt({ size }: { size: number }) {
  return (
    <Svg height={size} viewBox="0 0 48 48" width={size}>
      <Defs>
        <LinearGradient id="ptBuilding" x1="0" x2="1" y1="0" y2="1">
          <Stop offset="0" stopColor="#5B8CFF" />
          <Stop offset="1" stopColor="#2F5FCC" />
        </LinearGradient>
        <LinearGradient id="ptBubble" x1="0" x2="1" y1="0" y2="1">
          <Stop offset="0" stopColor="#FFB45C" />
          <Stop offset="1" stopColor="#F2801E" />
        </LinearGradient>
      </Defs>
      {/* The building, its roof a shade darker. */}
      <Rect fill="url(#ptBuilding)" height={27} rx={2.5} width={22} x={5} y={16} />
      <Rect fill="#2348A8" height={4} rx={1.5} width={24} x={4} y={14} />
      {[21, 28, 35].map((y) =>
        [9, 14.5, 20].map((x) => <Rect fill={y === 28 && x === 14.5 ? "#FFE08A" : "#DCE7FF"} height={4} key={`${x}-${y}`} rx={0.8} width={3.5} x={x} y={y} />),
      )}
      <Rect fill="#1C3D8F" height={6} rx={1} width={5} x={13.5} y={37} />
      {/* The speech bubble, its tail toward the building. */}
      <Path d="M28 5h13a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5h-7l-5 4.5v-4.5a5 5 0 0 1-6-5V10a5 5 0 0 1 5-5Z" fill="url(#ptBubble)" />
      <Circle cx={30} cy={13.5} fill="#FFFFFF" r={1.7} />
      <Circle cx={34.8} cy={13.5} fill="#FFFFFF" r={1.7} />
      <Circle cx={39.6} cy={13.5} fill="#FFFFFF" r={1.7} />
    </Svg>
  );
}
