import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { colors, radius, spacing } from "../constants/theme";

interface SeverityBadgeProps {
  severity: "low" | "moderate" | "severe" | "critical";
  size?: "small" | "medium";
}

export default function SeverityBadge({
  severity,
  size = "medium",
}: SeverityBadgeProps) {
  const color = colors.severity[severity] || colors.severity.low;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: color + "18" },
        size === "small" && styles.small,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text
        style={[
          styles.text,
          { color },
          size === "small" && styles.smallText,
        ]}
      >
        {severity.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    alignSelf: "flex-start",
    gap: 5,
  },
  small: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  smallText: {
    fontSize: 9,
  },
});
