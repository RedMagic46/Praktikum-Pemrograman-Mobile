import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  SafeAreaView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../styles/posStyles';
import { deviceAccessStyles } from '../styles/deviceAccessStyles';

export default function LocationScreen() {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);
  const [canAskAgain, setCanAskAgain] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleGetLocation(): Promise<void> {
    setIsLoading(true);
    setErrorMessage(null);
    setPermissionDenied(false);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setPermissionDenied(true);
        setCanAskAgain(permission.canAskAgain);
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({});
      setLocation(currentLocation);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Gagal mengambil lokasi perangkat. Pastikan layanan GPS/Lokasi aktif.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  }

  function formatAccuracy(accuracy: number | null): string {
    if (accuracy === null || Number.isNaN(accuracy)) {
      return 'Tidak tersedia';
    }
    return `${accuracy.toFixed(2)} meter`;
  }

  return (
    <SafeAreaView style={deviceAccessStyles.container}>
      <ScrollView
        contentContainerStyle={deviceAccessStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={deviceAccessStyles.heroCard}>
          <View style={deviceAccessStyles.heroHeader}>
            <View style={deviceAccessStyles.heroIconBox}>
              <Ionicons name="location" size={24} color={COLORS.primary} />
            </View>
            <View style={deviceAccessStyles.heroTitleWrapper}>
              <Text style={deviceAccessStyles.heroTitle}>Lokasi Perangkat Kasir</Text>
              <Text style={deviceAccessStyles.heroSubtitle}>
                Akses GPS / Location menggunakan Expo Location
              </Text>
            </View>
          </View>

          <View style={deviceAccessStyles.infoNotice}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={COLORS.secondary}
            />
            <Text style={deviceAccessStyles.infoNoticeText}>
              Fitur ini membutuhkan izin akses lokasi (foreground) pada perangkat untuk
              membaca titik koordinat latitude, longitude, dan tingkat akurasi saat ini.
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            deviceAccessStyles.primaryButton,
            isLoading && deviceAccessStyles.primaryButtonDisabled,
          ]}
          onPress={handleGetLocation}
          disabled={isLoading}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Ambil lokasi perangkat saat ini"
        >
          {isLoading ? (
            <>
              <ActivityIndicator size="small" color={COLORS.textLight} />
              <Text style={deviceAccessStyles.primaryButtonText}>
                Mengambil Lokasi...
              </Text>
            </>
          ) : (
            <>
              <Ionicons name="locate-outline" size={20} color={COLORS.textLight} />
              <Text style={deviceAccessStyles.primaryButtonText}>
                {location ? 'Perbarui Lokasi Saat Ini' : 'Ambil Lokasi Saat Ini'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {permissionDenied && (
          <View
            style={[
              deviceAccessStyles.alertBanner,
              deviceAccessStyles.alertBannerWarning,
            ]}
          >
            <Ionicons name="shield-outline" size={20} color="#92400E" />
            <View style={deviceAccessStyles.alertContent}>
              <Text
                style={[
                  deviceAccessStyles.alertTitle,
                  deviceAccessStyles.alertTitleWarning,
                ]}
              >
                Izin Lokasi Ditolak
              </Text>
              <Text style={deviceAccessStyles.alertMessage}>
                {canAskAgain
                  ? 'Aplikasi memerlukan izin lokasi agar dapat membaca koordinat GPS perangkat. Tekan tombol di atas untuk memberikan izin.'
                  : 'Izin lokasi dinonaktifkan secara permanen. Silakan aktifkan izin lokasi melalui pengaturan perangkat.'}
              </Text>
              {!canAskAgain && (
                <TouchableOpacity
                  style={deviceAccessStyles.secondaryButton}
                  onPress={() => void Linking.openSettings()}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="settings-outline"
                    size={16}
                    color={COLORS.textPrimary}
                  />
                  <Text style={deviceAccessStyles.secondaryButtonText}>
                    Buka Pengaturan Perangkat
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {errorMessage && (
          <View
            style={[
              deviceAccessStyles.alertBanner,
              deviceAccessStyles.alertBannerDanger,
            ]}
          >
            <Ionicons name="alert-circle-outline" size={20} color={COLORS.danger} />
            <View style={deviceAccessStyles.alertContent}>
              <Text
                style={[
                  deviceAccessStyles.alertTitle,
                  deviceAccessStyles.alertTitleDanger,
                ]}
              >
                Gagal Mengambil Lokasi
              </Text>
              <Text style={deviceAccessStyles.alertMessage}>{errorMessage}</Text>
            </View>
          </View>
        )}

        {location ? (
          <View style={deviceAccessStyles.resultCard}>
            <View style={deviceAccessStyles.resultHeader}>
              <Text style={deviceAccessStyles.resultSectionTitle}>
                Hasil Koordinat Perangkat
              </Text>
              <View
                style={[
                  deviceAccessStyles.statusBadge,
                  deviceAccessStyles.statusBadgeSuccess,
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={COLORS.primaryDark}
                />
                <Text
                  style={[
                    deviceAccessStyles.statusBadgeText,
                    deviceAccessStyles.statusBadgeTextSuccess,
                  ]}
                >
                  Tersedia
                </Text>
              </View>
            </View>

            <View style={deviceAccessStyles.metricItem}>
              <View style={deviceAccessStyles.metricLabelRow}>
                <Ionicons name="compass-outline" size={15} color={COLORS.primary} />
                <Text style={deviceAccessStyles.metricLabel}>Latitude</Text>
              </View>
              <Text style={deviceAccessStyles.metricValue}>
                {location.coords.latitude}
              </Text>
            </View>

            <View style={deviceAccessStyles.metricItem}>
              <View style={deviceAccessStyles.metricLabelRow}>
                <Ionicons name="globe-outline" size={15} color={COLORS.primary} />
                <Text style={deviceAccessStyles.metricLabel}>Longitude</Text>
              </View>
              <Text style={deviceAccessStyles.metricValue}>
                {location.coords.longitude}
              </Text>
            </View>

            <View
              style={[
                deviceAccessStyles.metricItem,
                deviceAccessStyles.metricItemLast,
              ]}
            >
              <View style={deviceAccessStyles.metricLabelRow}>
                <Ionicons name="radio-outline" size={15} color={COLORS.primary} />
                <Text style={deviceAccessStyles.metricLabel}>Accuracy</Text>
              </View>
              <Text style={deviceAccessStyles.metricValue}>
                {formatAccuracy(location.coords.accuracy)}
              </Text>
            </View>
          </View>
        ) : (
          !isLoading && (
            <View style={deviceAccessStyles.emptyCard}>
              <View style={deviceAccessStyles.emptyIconCircle}>
                <Ionicons name="location-outline" size={28} color={COLORS.textMuted} />
              </View>
              <Text style={deviceAccessStyles.emptyTitle}>
                Belum Ada Data Lokasi
              </Text>
              <Text style={deviceAccessStyles.emptySubtitle}>
                Tekan tombol &quot;Ambil Lokasi Saat Ini&quot; untuk meminta izin dan
                menampilkan koordinat GPS perangkat Anda.
              </Text>
            </View>
          )
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
