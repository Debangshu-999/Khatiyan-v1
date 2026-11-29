import { useId, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from "react-native-svg";

/**
 * One line of text filled with a left-to-right gradient (user, 2026-11-15),
 * drawn with react-native-svg so no native masking library is needed. The words
 * are measured by an invisible copy first, so the drawing is exactly as wide.
 */
export function GradientText({
  children,
  colors,
  fontFamily,
  fontSize,
}: {
  children: string;
  colors: [string, string, ...string[]];
  fontFamily: string;
  fontSize: number;
}) {
  const id = `gradient-text-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [width, setWidth] = useState(0);
  const height = Math.round(fontSize * 1.4);

  return (
    <View accessible accessibilityLabel={children} style={{ height, justifyContent: "center" }}>
      {/* The measuring copy, never seen. */}
      <Text
        numberOfLines={1}
        onLayout={(event) => setWidth(Math.ceil(event.nativeEvent.layout.width))}
        style={{ fontFamily, fontSize, opacity: 0, position: width ? "absolute" : "relative" }}
      >
        {children}
      </Text>
      {width ? (
        <Svg height={height} width={width + 1}>
          <Defs>
            <LinearGradient id={id} x1="0" x2="1" y1="0" y2="0">
              {colors.map((color, index) => (
                <Stop key={color + index} offset={index / (colors.length - 1)} stopColor={color} />
              ))}
            </LinearGradient>
          </Defs>
          <SvgText
            fill={`url(#${id})`}
            fontFamily={fontFamily}
            fontSize={fontSize}
            x={0}
            y={height / 2 + fontSize * 0.35}
          >
            {children}
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
