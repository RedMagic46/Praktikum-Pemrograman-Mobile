import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  SafeAreaView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  BarcodeScanningResult,
  BarcodeType,
  CameraType,
  CameraView,
  PermissionStatus,
  useCameraPermissions,
} from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../styles/posStyles';
import { deviceAccessStyles } from '../styles/deviceAccessStyles';

const SUPPORTED_BARCODE_TYPES: BarcodeType[] = [
  'ean13',
  'ean8',
  'upc_a',
  'code128',
];

const BARCODE_FORMAT_LABELS: Record<string, string> = {
  ean13: 'EAN-13',
  ean8: 'EAN-8',
  upc_a: 'UPC-A',
  code128: 'Code 128',
};

interface ScannedBarcodeData {
  data: string;
  type: string;
}

function formatBarcodeType(type: string): string {
  const normalized = type.toLowerCase();
  return BARCODE_FORMAT_LABELS[normalized] ?? type.toUpperCase();
}

export default function BarcodeScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [scannedResult, setScannedResult] = useState<ScannedBarcodeData | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scanLockRef = useRef<boolean>(false);
  const isFocused = useIsFocused();

  function handleBarcodeScanned(result: BarcodeScanningResult): void {
    if (scanLockRef.current || !isScanning) {
      return;
    }

    scanLockRef.current = true;
    setIsScanning(false);
    setScannedResult({
      data: result.data,
      type: result.type,
    });
  }

  function handleRescan(): void {
    scanLockRef.current = false;
    setScannedResult(null);
    setCameraError(null);
    setIsScanning(true);
  }

  function toggleCameraFacing(): void {
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  }

  if (!permission) {
    return (
      <SafeAreaView style={deviceAccessStyles.container}>
        <View style={deviceAccessStyles.centeredState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={[deviceAccessStyles.emptySubtitle, { marginTop: 12 }]}>
            Memeriksa izin kamera...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    const isDenied = permission.status === PermissionStatus.DENIED;

    return (
      <SafeAreaView style={deviceAccessStyles.container}>
        <View style={deviceAccessStyles.centeredState}>
          <View style={deviceAccessStyles.permissionCard}>
            <View style={deviceAccessStyles.permissionIconCircle}>
              <Ionicons
                name={isDenied ? 'videocam-off-outline' : 'camera-outline'}
                size={30}
                color={isDenied ? COLORS.danger : COLORS.primary}
              />
            </View>
            <Text style={deviceAccessStyles.permissionTitle}>
              {isDenied ? 'Izin Kamera Ditolak' : 'Butuh Akses Kamera'}
            </Text>
            <Text style={deviceAccessStyles.permissionDescription}>
              {isDenied
                ? permission.canAskAgain
                  ? 'Akses kamera ditolak. KasirKu memerlukan izin kamera untuk memindai barcode produk. Silakan coba berikan izin kembali.'
                  : 'Akses kamera dinonaktifkan pada pengaturan perangkat. Aktifkan izin kamera melalui Pengaturan agar scanner dapat digunakan.'
                : 'KasirKu membutuhkan izin akses kamera belakang perangkat untuk memindai barcode produk.'}
            </Text>

            {permission.canAskAgain ? (
              <TouchableOpacity
                style={[
                  deviceAccessStyles.primaryButton,
                  deviceAccessStyles.permissionActionFull,
                ]}
                onPress={() => void requestPermission()}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Izinkan akses kamera"
              >
                <Ionicons name="camera" size={18} color={COLORS.textLight} />
                <Text style={deviceAccessStyles.primaryButtonText}>
                  Izinkan Akses Kamera
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[
                    deviceAccessStyles.primaryButton,
                    deviceAccessStyles.permissionActionFull,
                  ]}
                  onPress={() => void Linking.openSettings()}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="settings-outline"
                    size={18}
                    color={COLORS.textLight}
                  />
                  <Text style={deviceAccessStyles.primaryButtonText}>
                    Buka Pengaturan Perangkat
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    deviceAccessStyles.secondaryButton,
                    deviceAccessStyles.permissionActionFull,
                  ]}
                  onPress={() => void requestPermission()}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={16}
                    color={COLORS.textPrimary}
                  />
                  <Text style={deviceAccessStyles.secondaryButtonText}>
                    Periksa Izin Lagi
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={deviceAccessStyles.container}>
      <View style={deviceAccessStyles.scannerScreenBody}>
        <View style={deviceAccessStyles.scannerHeaderCard}>
          <View style={deviceAccessStyles.scannerHeaderTop}>
            <Text style={deviceAccessStyles.scannerTitle}>Scan Barcode</Text>
            <View
              style={[
                deviceAccessStyles.statusBadge,
                scannedResult
                  ? deviceAccessStyles.statusBadgeSuccess
                  : deviceAccessStyles.statusBadgeScanning,
              ]}
            >
              <Ionicons
                name={scannedResult ? 'checkmark-circle' : 'scan-outline'}
                size={14}
                color={scannedResult ? COLORS.primaryDark : COLORS.secondary}
              />
              <Text
                style={[
                  deviceAccessStyles.statusBadgeText,
                  scannedResult
                    ? deviceAccessStyles.statusBadgeTextSuccess
                    : deviceAccessStyles.statusBadgeTextScanning,
                ]}
              >
                {scannedResult ? 'Berhasil Dipindai' : 'Scanner Aktif'}
              </Text>
            </View>
          </View>
          <Text style={deviceAccessStyles.scannerDescription}>
            Arahkan kamera belakang ke barcode produk di dalam kotak panduan untuk
            membaca kode barcode secara otomatis.
          </Text>
        </View>

        {cameraError && (
          <View
            style={[
              deviceAccessStyles.alertBanner,
              deviceAccessStyles.alertBannerDanger,
              { marginBottom: 0 },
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
                Kamera Tidak Dapat Dimuat
              </Text>
              <Text style={deviceAccessStyles.alertMessage}>{cameraError}</Text>
            </View>
          </View>
        )}

        <View style={deviceAccessStyles.cameraContainer}>
          {isFocused && (
            <CameraView
              style={deviceAccessStyles.cameraView}
              facing={facing}
              barcodeScannerSettings={{
                barcodeTypes: SUPPORTED_BARCODE_TYPES,
              }}
              onBarcodeScanned={isScanning ? handleBarcodeScanned : undefined}
              onMountError={(event) => {
                setCameraError(
                  event.message || 'Gagal menginisialisasi pratinjau kamera.'
                );
              }}
            />
          )}

          <View style={deviceAccessStyles.scannerOverlay} pointerEvents="none">
            <View
              style={[
                deviceAccessStyles.scanFrame,
                scannedResult && deviceAccessStyles.scanFrameSuccess,
              ]}
            >
              {isScanning && <View style={deviceAccessStyles.scanLine} />}
            </View>
            <View style={deviceAccessStyles.scanGuideLabel}>
              <Text style={deviceAccessStyles.scanGuideText}>
                {scannedResult
                  ? 'Barcode terbaca — tekan Scan Ulang untuk memindai lagi'
                  : 'Posisikan barcode produk di dalam kotak'}
              </Text>
            </View>
          </View>

          <View style={deviceAccessStyles.cameraControlsBar}>
            <View style={deviceAccessStyles.cameraFacingBadge}>
              <Ionicons name="videocam-outline" size={14} color={COLORS.textLight} />
              <Text style={deviceAccessStyles.cameraFacingBadgeText}>
                {facing === 'back' ? 'Kamera Belakang' : 'Kamera Depan'}
              </Text>
            </View>

            <TouchableOpacity
              style={deviceAccessStyles.flipCameraButton}
              onPress={toggleCameraFacing}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Ganti kamera depan atau belakang"
            >
              <Ionicons
                name="camera-reverse-outline"
                size={16}
                color={COLORS.textLight}
              />
              <Text style={deviceAccessStyles.flipCameraButtonText}>
                Ganti Kamera
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={deviceAccessStyles.barcodeResultCard}>
          <View style={deviceAccessStyles.resultHeader}>
            <Text style={deviceAccessStyles.resultSectionTitle}>
              Hasil Pemindaian
            </Text>
            {scannedResult && (
              <View
                style={[
                  deviceAccessStyles.statusBadge,
                  deviceAccessStyles.statusBadgeSuccess,
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={13}
                  color={COLORS.primaryDark}
                />
                <Text
                  style={[
                    deviceAccessStyles.statusBadgeText,
                    deviceAccessStyles.statusBadgeTextSuccess,
                  ]}
                >
                  Berhasil Dipindai
                </Text>
              </View>
            )}
          </View>

          {scannedResult ? (
            <>
              <View style={deviceAccessStyles.barcodeResultGrid}>
                <View style={deviceAccessStyles.barcodeDataBox}>
                  <Text style={deviceAccessStyles.metricLabel}>Kode Barcode</Text>
                  <Text style={[deviceAccessStyles.metricValue, { marginTop: 4 }]} selectable>
                    {scannedResult.data}
                  </Text>
                </View>

                <View style={deviceAccessStyles.barcodeTypeBox}>
                  <Text style={deviceAccessStyles.metricLabel}>Jenis Barcode</Text>
                  <Text style={[deviceAccessStyles.metricValue, { marginTop: 4 }]}>
                    {formatBarcodeType(scannedResult.type)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={deviceAccessStyles.rescanButton}
                onPress={handleRescan}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Scan ulang barcode"
              >
                <Ionicons name="refresh" size={18} color={COLORS.textLight} />
                <Text style={deviceAccessStyles.rescanButtonText}>Scan Ulang</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View>
              <Text style={deviceAccessStyles.scannerDescription}>
                Menunggu barcode produk terdeteksi oleh kamera. Format yang
                didukung:
              </Text>
              <View style={deviceAccessStyles.supportedFormatsRow}>
                {SUPPORTED_BARCODE_TYPES.map((type) => (
                  <View key={type} style={deviceAccessStyles.formatChip}>
                    <Text style={deviceAccessStyles.formatChipText}>
                      {formatBarcodeType(type)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
