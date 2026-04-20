import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors, spacing, radius } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { authService } from "../../services/authService";
import { detectionService } from "../../services/detectionService";
import api from "../../services/api";

export default function ProfileScreen() {
  const { user, logout, setUser } = useAuthStore();
  const router = useRouter();
  const [stats, setStats] = useState({ scans: 0, potholes: 0, cost: 0 });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [localPhotoUri, setLocalPhotoUri] = useState<string | null>(null);
  const [cacheBust, setCacheBust] = useState(Date.now());

  const profilePhotoUri = localPhotoUri
    ? localPhotoUri
    : user?.profile_photo_url
    ? `${api.defaults.baseURL}${user.profile_photo_url}?t=${cacheBust}`
    : null;

  useFocusEffect(
    useCallback(() => {
      const fetchStats = async () => {
        try {
          const data = await detectionService.list(1, 100);
          const totalScans = data.total;
          let totalPotholes = 0;
          let totalCost = 0;
          data.items.forEach((d) => {
            totalPotholes += d.total_potholes || 0;
            totalCost += d.total_cost_estimate || 0;
          });
          setStats({ scans: totalScans, potholes: totalPotholes, cost: totalCost });
        } catch {
        } finally {
          setLoading(false);
        }
      };
      fetchStats();
    }, [])
  );

  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const pickedUri = result.assets[0].uri;
      setLocalPhotoUri(pickedUri);
      setUploading(true);

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const updatedUser = await authService.uploadProfilePhoto(pickedUri);
          setUser(updatedUser);
          setCacheBust(Date.now());
          setLocalPhotoUri(null);
          break;
        } catch (err: any) {
          const isNetworkError = !err.response && err.message === "Network Error";
          if (isNetworkError && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          Alert.alert(
            "Upload Failed",
            err.response?.data?.detail || err.message || "Failed to upload photo."
          );
          break;
        }
      }
      setUploading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          await authService.logout();
          await logout();
          router.replace("/(auth)/login");
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Profile Header */}
      <View style={styles.profileCard}>
        <TouchableOpacity
          style={styles.avatarWrapper}
          onPress={handlePickPhoto}
          disabled={uploading}
          activeOpacity={0.7}
        >
          {profilePhotoUri ? (
            <Image source={{ uri: profilePhotoUri }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user?.username?.charAt(0).toUpperCase() || "?"}
              </Text>
            </View>
          )}
          <View style={styles.cameraBadge}>
            {uploading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="camera" size={13} color="#fff" />
            )}
          </View>
        </TouchableOpacity>
        <Text style={styles.username}>{user?.username || "User"}</Text>
        <View style={styles.emailRow}>
          <Ionicons name="mail-outline" size={13} color={colors.textMuted} />
          <Text style={styles.email}>{user?.email || ""}</Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsCard}>
        <View style={styles.statsHeader}>
          <Ionicons name="stats-chart" size={18} color={colors.accent} />
          <Text style={styles.statsTitle}>Your Statistics</Text>
        </View>
        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} />
        ) : (
          <View style={styles.statsRow}>
            <StatItem icon="scan-circle-outline" value={stats.scans.toString()} label="Scans" />
            <View style={styles.divider} />
            <StatItem icon="alert-circle-outline" value={stats.potholes.toString()} label="Potholes" />
            <View style={styles.divider} />
            <StatItem icon="cash-outline" value={`₹${stats.cost.toLocaleString("en-IN")}`} label="Est. Cost" />
          </View>
        )}
      </View>

      {/* Menu */}
      <View style={styles.menuCard}>
        <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
          <View style={styles.menuLeft}>
            <View style={styles.menuIcon}>
              <Ionicons name="log-out-outline" size={18} color={colors.error} />
            </View>
            <Text style={styles.menuText}>Logout</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function StatItem({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <View style={styles.statItem}>
      <Ionicons name={icon as any} size={20} color={colors.accent} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarWrapper: {
    position: "relative",
    marginBottom: spacing.md,
  },
  avatar: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.accentSoft,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "rgba(227,101,29,0.3)",
  },
  avatarImage: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
    borderColor: "rgba(227,101,29,0.3)",
  },
  avatarText: {
    color: colors.accent,
    fontSize: 30,
    fontWeight: "800",
  },
  cameraBadge: {
    position: "absolute",
    bottom: -1,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: colors.surface,
  },
  username: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  emailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  email: {
    fontSize: 13,
    color: colors.textMuted,
  },
  statsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statsTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "500",
  },
  divider: {
    width: 1,
    height: 44,
    backgroundColor: colors.border,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
  },
  menuLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(117,14,33,0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  menuText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.textPrimary,
  },
});
