import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { colors, spacing, radius } from "../../constants/theme";
import { detectionService } from "../../services/detectionService";
import { useDetectionStore } from "../../store/detectionStore";
import CameraCapture from "../../components/CameraCapture";

export default function HomeScreen() {
  const [showCamera, setShowCamera] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const { prependDetection } = useDetectionStore();
  const router = useRouter();

  const handleCapture = async (uri: string) => {
    setShowCamera(false);
    setAnalysing(true);

    try {
      let lat: number | undefined;
      let lng: number | undefined;

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const loc = await Promise.race([
            Location.getCurrentPositionAsync({}),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("Location timeout")), 3000)
            ),
          ]);
          lat = loc.coords.latitude;
          lng = loc.coords.longitude;
        }
      } catch {
        // Location not available
      }

      let lastError: any;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const detection = await detectionService.upload(uri, lat, lng);
          prependDetection(detection);
          router.push(`/detection/${detection.id}`);
          return;
        } catch (err: any) {
          lastError = err;
          const isNetworkError = !err.response && err.message === "Network Error";
          if (isNetworkError && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          throw err;
        }
      }
    } catch (err: any) {
      console.error("Upload error:", err);
      Alert.alert(
        "Analysis Failed",
        err.response?.data?.detail || err.message || "Failed to analyze image. Please try again."
      );
    } finally {
      setAnalysing(false);
    }
  };

  const handleGalleryPick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.9,
    });

    if (!result.canceled && result.assets[0]) {
      handleCapture(result.assets[0].uri);
    }
  };

  if (showCamera) {
    return (
      <CameraCapture
        onCapture={handleCapture}
        onClose={() => setShowCamera(false)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Modal visible={analysing} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.analysingCard}>
            <View style={styles.analysingPulse}>
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
            <Text style={styles.analysingText}>Analysing Image</Text>
            <Text style={styles.analysingSubtext}>
              Detecting potholes and estimating severity...
            </Text>
          </View>
        </View>
      </Modal>

      <View style={styles.content}>
        <View style={styles.heroIcon}>
          <MaterialCommunityIcons name="road-variant" size={44} color={colors.accent} />
        </View>
        <Text style={styles.title}>Scan Road Surface</Text>
        <Text style={styles.subtitle}>
          Capture a photo of the road to detect potholes, measure depth, and estimate repair costs
        </Text>

        <View style={styles.features}>
          <FeatureItem icon="camera-outline" text="AI-powered detection" />
          <FeatureItem icon="speedometer-outline" text="Severity analysis" />
          <FeatureItem icon="cash-outline" text="Cost estimation" />
        </View>

        <View style={styles.buttonGroup}>
          <TouchableOpacity
            style={styles.scanButton}
            onPress={() => setShowCamera(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="scan" size={22} color="#fff" />
            <Text style={styles.scanText}>Start Scanning</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.galleryButton}
            onPress={handleGalleryPick}
            activeOpacity={0.85}
          >
            <Ionicons name="images-outline" size={20} color={colors.accent} />
            <Text style={styles.galleryText}>Upload from Gallery</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function FeatureItem({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.featureItem}>
      <View style={styles.featureDot}>
        <Ionicons name={icon as any} size={16} color={colors.accent} />
      </View>
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  heroIcon: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: colors.accentSoft,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: "rgba(227,101,29,0.2)",
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: spacing.xl,
    maxWidth: 300,
  },
  features: {
    marginBottom: spacing.xl * 1.5,
    gap: 14,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  featureDot: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    justifyContent: "center",
    alignItems: "center",
  },
  featureText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: "500",
  },
  buttonGroup: {
    alignItems: "center",
    gap: spacing.md,
  },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.accent,
    paddingHorizontal: 36,
    paddingVertical: 16,
    borderRadius: radius.full,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
    gap: spacing.sm,
  },
  scanText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  galleryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.sm,
  },
  galleryText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
  },
  analysingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 36,
    alignItems: "center",
    width: 260,
    borderWidth: 1,
    borderColor: colors.border,
  },
  analysingPulse: {
    marginBottom: spacing.md,
  },
  analysingText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  analysingSubtext: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: "center",
    lineHeight: 18,
  },
});
