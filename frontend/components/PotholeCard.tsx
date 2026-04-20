import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { format } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius } from "../constants/theme";
import SeverityBadge from "./SeverityBadge";
import { Detection } from "../services/detectionService";
import api from "../services/api";

interface PotholeCardProps {
  detection: Detection;
  onPress: () => void;
}

export default function PotholeCard({ detection, onPress }: PotholeCardProps) {
  const formattedDate = format(
    new Date(detection.created_at),
    "MMM dd, yyyy · h:mm a"
  );

  const imageUri = detection.image_url?.startsWith("http")
    ? detection.image_url
    : `${api.defaults.baseURL}${detection.image_url}`;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Image
        source={{ uri: imageUri }}
        style={styles.thumbnail}
        defaultSource={require("../assets/placeholder.png")}
      />
      <View style={styles.content}>
        <View style={styles.dateRow}>
          <Ionicons name="time-outline" size={12} color={colors.textMuted} />
          <Text style={styles.date}>{formattedDate}</Text>
        </View>
        <View style={styles.row}>
          <View style={styles.chip}>
            <Ionicons name="alert-circle" size={12} color={colors.accentLight} />
            <Text style={styles.chipText}>
              {detection.total_potholes} pothole
              {detection.total_potholes !== 1 ? "s" : ""}
            </Text>
          </View>
          {detection.severity_summary && (
            <SeverityBadge
              severity={detection.severity_summary as any}
              size="small"
            />
          )}
        </View>
        {detection.total_cost_estimate != null && (
          <View style={styles.costRow}>
            <Ionicons name="cash-outline" size={13} color={colors.accent} />
            <Text style={styles.cost}>
              ₹{detection.total_cost_estimate.toLocaleString("en-IN")}
            </Text>
          </View>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={styles.arrow} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    marginHorizontal: spacing.md,
    marginVertical: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumbnail: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceLight,
  },
  content: {
    flex: 1,
    marginLeft: spacing.md,
    justifyContent: "center",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: spacing.xs,
  },
  date: {
    fontSize: 11,
    color: colors.textMuted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    gap: 4,
  },
  chipText: {
    fontSize: 11,
    color: colors.accentLight,
    fontWeight: "600",
  },
  costRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cost: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.accent,
  },
  arrow: {
    marginLeft: spacing.sm,
  },
});
