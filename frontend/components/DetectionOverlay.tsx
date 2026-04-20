import React from "react";
import { View, Image, StyleSheet, LayoutChangeEvent } from "react-native";
import Svg, { Rect, Text as SvgText } from "react-native-svg";
import { colors, radius } from "../constants/theme";
import { Pothole } from "../services/detectionService";

interface DetectionOverlayProps {
  imageUri: string;
  potholes: Pothole[];
  imageWidth: number;
  imageHeight: number;
}

const severityColors: Record<string, string> = {
  low: colors.severity.low,
  moderate: colors.severity.moderate,
  severe: colors.severity.severe,
  critical: colors.severity.critical,
};

export default function DetectionOverlay({
  imageUri,
  potholes,
  imageWidth,
  imageHeight,
}: DetectionOverlayProps) {
  const [layout, setLayout] = React.useState({ width: 0, height: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setLayout({ width, height });
  };

  const scaleX = layout.width / (imageWidth || 1);
  const scaleY = layout.height / (imageHeight || 1);

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
      {layout.width > 0 && (
        <Svg style={StyleSheet.absoluteFill}>
          {potholes.map((p) => {
            const [x1, y1, x2, y2] = p.bbox;
            const color = severityColors[p.severity] || "#FFF";
            return (
              <React.Fragment key={p.id}>
                <Rect
                  x={x1 * scaleX}
                  y={y1 * scaleY}
                  width={(x2 - x1) * scaleX}
                  height={(y2 - y1) * scaleY}
                  stroke={color}
                  strokeWidth={2}
                  fill={color + "30"}
                />
                <SvgText
                  x={x1 * scaleX + 4}
                  y={y1 * scaleY - 4}
                  fill={color}
                  fontSize={12}
                  fontWeight="bold"
                >
                  #{p.id} {p.severity}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    aspectRatio: 4 / 3,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  image: {
    width: "100%",
    height: "100%",
  },
});
