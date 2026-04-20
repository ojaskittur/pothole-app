import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, spacing, radius } from "../../constants/theme";
import {
  detectionService,
  Detection,
  Report,
} from "../../services/detectionService";
import DetectionOverlay from "../../components/DetectionOverlay";
import SeverityBadge from "../../components/SeverityBadge";
import ReportView from "../../components/ReportView";
import api from "../../services/api";

export default function DetectionResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detection, setDetection] = useState<Detection | null>(null);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<Report | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (id) {
      detectionService
        .get(id)
        .then(setDetection)
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleGenerateReport = async () => {
    if (!id) return;
    setReportLoading(true);
    try {
      const r = await detectionService.generateReport(id);
      setReport(r);
      setShowReport(true);
    } catch (err) {
      console.error("Report generation failed", err);
    } finally {
      setReportLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!detection) {
    return (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={styles.errorText}>Detection not found</Text>
      </View>
    );
  }

  const potholes = detection.result?.potholes || [];

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Image + Overlay */}
        <DetectionOverlay
          imageUri={
            detection.image_url?.startsWith("http")
              ? detection.image_url
              : `${api.defaults.baseURL}${detection.image_url}`
          }
          potholes={potholes}
          imageWidth={500}
          imageHeight={375}
        />

        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <SummaryItem
              icon="alert-circle"
              value={detection.total_potholes.toString()}
              label="Potholes"
            />
            <SummaryItem
              icon="speedometer"
              value={detection.severity_summary || "—"}
              label="Severity"
              isBadge
              severity={detection.severity_summary}
            />
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRow}>
            <SummaryItem
              icon="cube-outline"
              value={`${detection.result?.total_volume_m3?.toFixed(4) || "—"} m³`}
              label="Total Volume"
            />
            <SummaryItem
              icon="cash"
              value={`₹${detection.total_cost_estimate?.toLocaleString("en-IN") || "—"}`}
              label="Est. Cost"
              accent
            />
          </View>
        </View>

        {/* Per-Pothole List */}
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="road-variant" size={18} color={colors.textPrimary} />
          <Text style={styles.sectionTitle}>Pothole Details</Text>
        </View>
        {potholes.map((p) => (
          <View key={p.id} style={styles.potholeCard}>
            <View style={styles.potholeHeader}>
              <View style={styles.potholeIdWrap}>
                <Ionicons name="location" size={14} color={colors.accent} />
                <Text style={styles.potholeId}>Pothole #{p.id}</Text>
              </View>
              <SeverityBadge severity={p.severity as any} size="small" />
            </View>
            <View style={styles.potholeGrid}>
              <DetailItem icon="resize-outline" label="Depth" value={`${(p.depth_m * 100).toFixed(1)} cm`} />
              <DetailItem icon="cube-outline" label="Volume" value={`${p.volume_m3} m³`} />
              <DetailItem icon="analytics-outline" label="PDV" value={p.pdv.toString()} />
              <DetailItem icon="cash-outline" label="Cost" value={`₹${p.cost_estimate_inr.toLocaleString("en-IN")}`} />
            </View>
          </View>
        ))}

        {/* Generate Report */}
        <TouchableOpacity
          style={styles.reportBtn}
          onPress={handleGenerateReport}
          disabled={reportLoading}
          activeOpacity={0.85}
        >
          {reportLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="document-text" size={18} color="#fff" />
              <Text style={styles.reportBtnText}>Generate Report</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Report Modal */}
      <Modal visible={showReport} animationType="slide">
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={() => setShowReport(false)} style={styles.modalCloseBtn}>
            <Ionicons name="close" size={22} color={colors.accent} />
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
        {report && <ReportView report={report} />}
      </Modal>
    </View>
  );
}

function SummaryItem({
  icon,
  value,
  label,
  accent,
  isBadge,
  severity,
}: {
  icon: string;
  value: string;
  label: string;
  accent?: boolean;
  isBadge?: boolean;
  severity?: string | null;
}) {
  return (
    <View style={styles.summaryItem}>
      <Ionicons name={icon as any} size={20} color={accent ? colors.accent : colors.textSecondary} />
      {isBadge && severity ? (
        <SeverityBadge severity={severity as any} />
      ) : (
        <Text style={[styles.summaryValue, accent && { color: colors.accent }]}>{value}</Text>
      )}
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function DetailItem({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.detailItem}>
      <View style={styles.detailRow}>
        <Ionicons name={icon as any} size={13} color={colors.textMuted} />
        <Text style={styles.detailLabel}>{label}</Text>
      </View>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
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
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  errorText: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: spacing.sm,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  summaryItem: {
    alignItems: "center",
    flex: 1,
    gap: 4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  summaryLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "500",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  potholeCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  potholeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  potholeIdWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  potholeId: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  potholeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  detailItem: {
    width: "50%",
    paddingVertical: spacing.xs,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailLabel: {
    fontSize: 11,
    color: colors.textMuted,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.textPrimary,
    marginTop: 2,
    marginLeft: 17,
  },
  reportBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
    gap: spacing.sm,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  reportBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "flex-end",
    padding: spacing.md,
    paddingTop: 50,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalCloseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  closeText: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "600",
  },
});
