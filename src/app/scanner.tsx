import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BarcodeScanningResult,
  BarcodeType,
  CameraType,
  CameraView,
  PermissionStatus,
  useCameraPermissions,
} from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { CashierBottomNav } from '../components/CashierBottomNav';
import { Product } from '../types/cashier';
import { formatCurrency } from '../utils/cashierUtils';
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
  const { isAdmin } = useAuth();
  const { products, cart, addToCart } = useCashier();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [scannedResult, setScannedResult] = useState<ScannedBarcodeData | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoAddStatus, setAutoAddStatus] = useState<
    'added' | 'out-of-stock' | 'max-stock' | 'not-found' | null
  >(null);
  const [lastAddedProduct, setLastAddedProduct] = useState<Product | null>(null);
  const scanLockRef = useRef<boolean>(false);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFocused = useIsFocused();

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearTimeout(cooldownTimerRef.current);
      }
    };
  }, []);

  const matchedProduct = lastAddedProduct;

  const matchedInCartQty = matchedProduct
    ? cart.find((c) => c.product.id === matchedProduct.id)?.quantity ?? 0
    : 0;

  function scheduleUnlock(): void {
    if (cooldownTimerRef.current) {
      clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = setTimeout(() => {
      scanLockRef.current = false;
      setIsScanning(true);
    }, 1500);
  }

  function handleBarcodeScanned(result: BarcodeScanningResult): void {
    if (scanLockRef.current || !isScanning) {
      return;
    }

    scanLockRef.current = true;
    setIsScanning(false);

    const rawCode = result.data.trim();
    setScannedResult({
      data: rawCode,
      type: result.type,
    });

    const found =
      products.find((p) => p.barcode && p.barcode.trim() === rawCode) ?? null;

    setLastAddedProduct(found);

    if (!found) {
      setAutoAddStatus('not-found');
      scheduleUnlock();
      return;
    }

    if (found.stock <= 0) {
      setAutoAddStatus('out-of-stock');
      scheduleUnlock();
      return;
    }

    const currentQty =
      cart.find((c) => c.product.id === found.id)?.quantity ?? 0;
    if (currentQty >= found.stock) {
      setAutoAddStatus('max-stock');
      scheduleUnlock();
      return;
    }

    // Langsung otomatis masuk keranjang tanpa alert, lalu siap scan berikutnya
    addToCart(found);
    setAutoAddStatus('added');
    scheduleUnlock();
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
    <SafeAreaView style={deviceAccessStyles.container} edges={['left', 'right']}>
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
                {isScanning
                  ? 'Posisikan barcode produk di dalam kotak'
                  : 'Barcode terbaca — siap memindai item berikutnya...'}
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

              {matchedProduct ? (
                <View
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor:
                      autoAddStatus === 'added' ? COLORS.primaryMuted : '#FEF3C7',
                    borderWidth: 1,
                    borderColor:
                      autoAddStatus === 'added' ? COLORS.primaryLight : '#FCD34D',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color:
                        autoAddStatus === 'added' ? COLORS.primaryDark : '#92400E',
                    }}
                  >
                    {autoAddStatus === 'added'
                      ? '✓ Otomatis Ditambahkan ke Keranjang'
                      : autoAddStatus === 'out-of-stock'
                        ? 'Stok Produk Habis'
                        : 'Sudah Mencapai Batas Stok di Keranjang'}
                  </Text>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 }}>
                    {matchedProduct.name}
                  </Text>
                  <Text style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 2 }}>
                    {formatCurrency(matchedProduct.price)} · Stok: {matchedProduct.stock}
                    {matchedInCartQty > 0 ? ` · Di keranjang: ${matchedInCartQty}` : ''}
                  </Text>

                  <TouchableOpacity
                    style={[deviceAccessStyles.rescanButton, { marginTop: 10 }]}
                    onPress={() => router.push('/cart')}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="cart-outline" size={16} color={COLORS.textLight} />
                    <Text style={deviceAccessStyles.rescanButtonText}>
                      Lihat Keranjang
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: '#FEF3C7',
                    borderWidth: 1,
                    borderColor: '#FCD34D',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400E' }}>
                    Barcode belum terdaftar pada produk manapun.
                  </Text>
                  {isAdmin && (
                    <TouchableOpacity
                      style={{
                        marginTop: 8,
                        flexDirection: 'row',
                        alignItems: 'center',
                        alignSelf: 'flex-start',
                        gap: 5,
                      }}
                      onPress={() =>
                        router.push({
                          pathname: '/inventory',
                          params: { barcode: scannedResult.data },
                        })
                      }
                      activeOpacity={0.75}
                    >
                      <Ionicons name="cube-outline" size={15} color="#92400E" />
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                        Tambah ke Inventory dengan Barcode Ini
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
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
      <CashierBottomNav />
    </SafeAreaView>
  );
}
