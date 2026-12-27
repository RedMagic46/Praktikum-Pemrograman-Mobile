import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { Branch } from '../types/cashier';
import { BranchMapView } from '../components/BranchMapView';
import { CashierBottomNav } from '../components/CashierBottomNav';
import { COLORS } from '../styles/posStyles';
import { deviceAccessStyles } from '../styles/deviceAccessStyles';

export default function LocationBranchesScreen() {
  const { isAdmin } = useAuth();
  const {
    branches,
    activeBranchId,
    isMutating,
    addBranch,
    updateBranch,
    deleteBranch,
    refreshBranches,
  } = useCashier();

  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(
    null
  );
  const [focusedCoords, setFocusedCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [formName, setFormName] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');

  async function handleGetLocation(): Promise<void> {
    setIsLoadingLocation(true);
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
      const coords = {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      };
      setUserCoords(coords);
      setFocusedCoords(coords);
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'Gagal mengambil lokasi perangkat. Pastikan GPS aktif.'
      );
    } finally {
      setIsLoadingLocation(false);
    }
  }

  function handleOpenAddBranch() {
    setEditingBranch(null);
    setFormName('');
    setFormAddress('');
    setFormPhone('');
    setFormLat(userCoords ? userCoords.latitude.toFixed(6) : '-7.932500');
    setFormLng(userCoords ? userCoords.longitude.toFixed(6) : '112.607500');
    setModalVisible(true);
  }

  function handleOpenEditBranch(branch: Branch) {
    setEditingBranch(branch);
    setFormName(branch.name);
    setFormAddress(branch.address);
    setFormPhone(branch.phone);
    setFormLat(branch.latitude.toString());
    setFormLng(branch.longitude.toString());
    setModalVisible(true);
  }

  async function handleSaveBranch() {
    if (!formName.trim()) {
      Alert.alert('Nama Wajib Diisi', 'Masukkan nama cabang terlebih dahulu.');
      return;
    }

    const latitude = Number(formLat.replace(',', '.'));
    const longitude = Number(formLng.replace(',', '.'));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      Alert.alert('Koordinat Tidak Valid', 'Masukkan latitude & longitude berupa angka.');
      return;
    }

    try {
      if (editingBranch) {
        await updateBranch({
          ...editingBranch,
          name: formName.trim(),
          address: formAddress.trim(),
          phone: formPhone.trim(),
          latitude,
          longitude,
        });
        Alert.alert('Berhasil', `Cabang "${formName.trim()}" diperbarui.`);
      } else {
        await addBranch({
          name: formName.trim(),
          address: formAddress.trim(),
          phone: formPhone.trim(),
          latitude,
          longitude,
        });
        Alert.alert('Berhasil', `Cabang "${formName.trim()}" ditambahkan.`);
      }
      setFocusedCoords({ latitude, longitude });
      setModalVisible(false);
    } catch (error) {
      Alert.alert(
        'Gagal Menyimpan Cabang',
        error instanceof Error ? error.message : 'Terjadi kesalahan.'
      );
    }
  }

  function confirmDeleteBranch(branch: Branch) {
    Alert.alert(
      'Hapus Cabang',
      `Yakin ingin menghapus cabang "${branch.name}" beserta catatan stok cabangnya?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void deleteBranch(branch.id).catch((error: unknown) => {
              Alert.alert(
                'Gagal Menghapus',
                error instanceof Error ? error.message : 'Terjadi kesalahan.'
              );
            });
          },
        },
      ]
    );
  }

  const parsedFormCoords = (() => {
    const lat = Number(formLat.replace(',', '.'));
    const lng = Number(formLng.replace(',', '.'));
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { latitude: lat, longitude: lng };
    }
    return null;
  })();

  return (
    <SafeAreaView style={deviceAccessStyles.container} edges={['left', 'right']}>
      <ScrollView
        contentContainerStyle={deviceAccessStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <BranchMapView
          branches={branches}
          userLocation={userCoords}
          focusedCoords={focusedCoords}
          height={290}
        />

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[
              deviceAccessStyles.primaryButton,
              styles.flexBtn,
              isLoadingLocation && deviceAccessStyles.primaryButtonDisabled,
            ]}
            onPress={() => void handleGetLocation()}
            disabled={isLoadingLocation}
            activeOpacity={0.8}
          >
            {isLoadingLocation ? (
              <ActivityIndicator size="small" color={COLORS.textLight} />
            ) : (
              <Ionicons name="locate-outline" size={18} color={COLORS.textLight} />
            )}
            <Text style={deviceAccessStyles.primaryButtonText}>
              {isLoadingLocation ? 'Mencari...' : 'Lokasi Saya'}
            </Text>
          </TouchableOpacity>

          {isAdmin && (
            <TouchableOpacity
              style={[deviceAccessStyles.primaryButton, styles.addBranchBtn]}
              onPress={handleOpenAddBranch}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={18} color={COLORS.textLight} />
              <Text style={deviceAccessStyles.primaryButtonText}>Tambah Cabang</Text>
            </TouchableOpacity>
          )}
        </View>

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
                  ? 'Izinkan akses lokasi agar posisi perangkat Anda tampil di peta.'
                  : 'Izin lokasi dinonaktifkan permanen. Aktifkan melalui Pengaturan perangkat.'}
              </Text>
              {!canAskAgain && (
                <TouchableOpacity
                  style={deviceAccessStyles.secondaryButton}
                  onPress={() => void Linking.openSettings()}
                >
                  <Text style={deviceAccessStyles.secondaryButtonText}>
                    Buka Pengaturan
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
              <Text style={deviceAccessStyles.alertMessage}>{errorMessage}</Text>
            </View>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Daftar Cabang ({branches.length})</Text>
          <TouchableOpacity
            onPress={() => void refreshBranches()}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons name="refresh" size={15} color={COLORS.secondary} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.secondary }}>
              Muat Ulang
            </Text>
          </TouchableOpacity>
        </View>

        {branches.length === 0 ? (
          <View style={deviceAccessStyles.emptyCard}>
            <Ionicons name="storefront-outline" size={30} color={COLORS.textMuted} />
            <Text style={deviceAccessStyles.emptyTitle}>Belum Ada Data Cabang</Text>
            <Text style={deviceAccessStyles.emptySubtitle}>
              {isAdmin
                ? 'Tekan "Tambah Cabang" untuk menambahkan lokasi cabang baru.'
                : 'Admin belum menambahkan lokasi cabang.'}
            </Text>
          </View>
        ) : (
          branches.map((branch) => {
            const isActive = branch.id === activeBranchId;
            return (
              <TouchableOpacity
                key={branch.id}
                style={[styles.branchCard, isActive && styles.branchCardActive]}
                onPress={() =>
                  setFocusedCoords({
                    latitude: branch.latitude,
                    longitude: branch.longitude,
                  })
                }
                activeOpacity={0.8}
              >
                <View style={styles.branchTopRow}>
                  <View style={styles.branchIcon}>
                    <Ionicons
                      name="storefront"
                      size={18}
                      color={isActive ? COLORS.primaryDark : COLORS.secondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.branchName}>{branch.name}</Text>
                    <Text style={styles.branchAddress}>
                      {branch.address || 'Alamat belum diisi'}
                    </Text>
                    {branch.phone ? (
                      <Text style={styles.branchCoords}>Telp: {branch.phone}</Text>
                    ) : null}
                    <Text style={styles.branchCoords}>
                      {branch.latitude.toFixed(5)}, {branch.longitude.toFixed(5)}
                    </Text>
                  </View>
                </View>

                {isAdmin && (
                  <View style={styles.branchActions}>
                    <TouchableOpacity
                      style={styles.smallEditBtn}
                      onPress={() => handleOpenEditBranch(branch)}
                    >
                      <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
                      <Text style={styles.smallEditText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.smallDeleteBtn}
                      onPress={() => confirmDeleteBranch(branch)}
                    >
                      <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Modal Form Tambah / Edit Cabang (Admin) */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingBranch ? 'Edit Cabang' : 'Tambah Cabang Baru'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Ketuk Peta untuk Pilih Koordinat</Text>
              <BranchMapView
                branches={branches}
                pickMode
                pickedCoords={parsedFormCoords}
                height={180}
                onPickCoords={(coords) => {
                  setFormLat(coords.latitude.toFixed(6));
                  setFormLng(coords.longitude.toFixed(6));
                }}
              />

              <Text style={[styles.label, { marginTop: 12 }]}>Nama Cabang</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: KasirKu Cabang Dinoyo"
                value={formName}
                onChangeText={setFormName}
              />

              <Text style={styles.label}>Alamat</Text>
              <TextInput
                style={styles.input}
                placeholder="Alamat lengkap cabang..."
                value={formAddress}
                onChangeText={setFormAddress}
              />

              <Text style={styles.label}>Nomor Telepon (Opsional)</Text>
              <TextInput
                style={styles.input}
                placeholder="(0341) 123456"
                keyboardType="phone-pad"
                value={formPhone}
                onChangeText={setFormPhone}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Latitude</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numbers-and-punctuation"
                    value={formLat}
                    onChangeText={setFormLat}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Longitude</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numbers-and-punctuation"
                    value={formLng}
                    onChangeText={setFormLng}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TouchableOpacity
                  style={[deviceAccessStyles.secondaryButton, { flex: 1, justifyContent: 'center' }]}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={deviceAccessStyles.secondaryButtonText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    deviceAccessStyles.primaryButton,
                    { flex: 1.3 },
                    isMutating && { opacity: 0.6 },
                  ]}
                  disabled={isMutating}
                  onPress={() => void handleSaveBranch()}
                >
                  {isMutating ? (
                    <ActivityIndicator size="small" color={COLORS.textLight} />
                  ) : (
                    <Text style={deviceAccessStyles.primaryButtonText}>Simpan</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <CashierBottomNav />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  flexBtn: {
    flex: 1,
    marginBottom: 0,
  },
  addBranchBtn: {
    flex: 1.2,
    backgroundColor: COLORS.secondary,
    marginBottom: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  branchCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  branchCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryMuted,
  },
  branchTopRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  branchIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSubtle,
    justifyContent: 'center',
    alignItems: 'center',
  },
  branchName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  branchAddress: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  branchCoords: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  branchActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  smallEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  smallEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  smallDeleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.dangerLight,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surfaceSubtle,
  },
});
