import React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { colors, spacing, radius } from "../constants/theme";
import SeverityBadge from "./SeverityBadge";
import { Report } from "../services/detectionService";

interface ReportViewProps {
  report: Report;
}

export default function ReportView({ report }: ReportViewProps) {
  const { report_data } = report;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{report_data.title}</Text>
      <Text style={styles.date}>
        Generated: {new Date(report_data.generated_at).toLocaleString()}
      </Text>

      {/* Summary Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Summary</Text>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {report_data.summary.total_potholes}
            </Text>
            <Text style={styles.summaryLabel}>Total Potholes</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {report_data.summary.total_volume_m3.toFixed(4)}
            </Text>
            <Text style={styles.summaryLabel}>Total Vol (m³)</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              ₹{report_data.summary.total_cost_estimate_inr.toLocaleString("en-IN")}
            </Text>
            <Text style={styles.summaryLabel}>Est. Cost</Text>
          </View>
        </View>

        <Text style={styles.subTitle}>Severity Breakdown</Text>
        <View style={styles.breakdownRow}>
          {Object.entries(report_data.summary.severity_breakdown).map(
            ([sev, count]) => (
              <View key={sev} style={styles.breakdownItem}>
                <SeverityBadge severity={sev as any} size="small" />
                <Text style={styles.breakdownCount}>{count}</Text>
              </View>
            )
          )}
        </View>
      </View>

      {/* Pothole Details */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Pothole Details</Text>
        {report_data.potholes.map((p) => (
          <View key={p.id} style={styles.potholeRow}>
            <View style={styles.potholeHeader}>
              <Text style={styles.potholeId}>#{p.id}</Text>
              <SeverityBadge severity={p.severity as any} size="small" />
            </View>
            <View style={styles.potholeDetails}>
              <Text style={styles.detail}>Depth: {(p.depth_m * 100).toFixed(1)} cm</Text>
              <Text style={styles.detail}>Volume: {p.volume_m3} m³</Text>
              <Text style={styles.detail}>PDV: {p.pdv}</Text>
              <Text style={styles.detail}>
                Cost: ₹{p.cost_estimate_inr.toLocaleString("en-IN")}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Recommendations */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recommendations</Text>
        {report_data.recommendations.map((rec, i) => (
          <View key={i} style={styles.recItem}>
            <Text style={styles.recBullet}>•</Text>
            <Text style={styles.recText}>{rec}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  date: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  subTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textSecondary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  summaryGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryItem: {
    alignItems: "center",
    flex: 1,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  summaryLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  breakdownRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  breakdownItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  breakdownCount: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  potholeRow: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  potholeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  potholeId: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  potholeDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  detail: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  recItem: {
    flexDirection: "row",
    marginBottom: spacing.sm,
  },
  recBullet: {
    fontSize: 14,
    color: colors.accent,
    marginRight: spacing.sm,
    fontWeight: "700",
  },
  recText: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
});
