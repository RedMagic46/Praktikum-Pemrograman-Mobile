import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import {
  createManagedUser,
  deleteManagedUser,
  listManagedUsers,
  updateManagedUser,
} from '../services/supabaseDataService';
import { ManagedUser, UserRole } from '../types/cashier';
import { COLORS } from '../styles/posStyles';

export default function ManageUsersScreen() {
  const { isAdmin, user: currentUser } = useAuth();
  const { branches } = useCashier();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('kasir');
  const [formBranchId, setFormBranchId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await listManagedUsers();
      setUsers(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar user. Pastikan Edge Function admin-users sudah di-deploy.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  if (!isAdmin) {
    return (
      <SafeAreaView
        edges={['left', 'right', 'bottom']}
        style={[styles.container, styles.centerBox]}
      >
        <View style={styles.lockCircle}>
          <Ionicons name="lock-closed" size={34} color={COLORS.danger} />
        </View>
        <Text style={styles.lockTitle}>Akses Khusus Admin</Text>
        <Text style={styles.lockSub}>
          Halaman Kelola User hanya dapat diakses oleh akun dengan role Admin.
        </Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.replace('/')}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textLight} />
          <Text style={styles.backBtnText}>Kembali ke Katalog</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  function handleOpenCreate() {
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setFormRole('kasir');
    setFormBranchId(branches[0]?.id ?? null);
    setModalVisible(true);
  }

  function handleOpenEdit(target: ManagedUser) {
    setEditingUser(target);
    setFormName(target.name);
    setFormEmail(target.email);
    setFormPassword('');
    setFormRole(target.role);
    setFormBranchId(target.branchId);
    setModalVisible(true);
  }

  async function handleSave() {
    if (!formName.trim() || !formEmail.trim()) {
      Alert.alert('Data Belum Lengkap', 'Nama dan email wajib diisi.');
      return;
    }
    if (!editingUser && formPassword.length < 6) {
      Alert.alert('Password Kurang', 'Password user baru minimal 6 karakter.');
      return;
    }
    if (editingUser && formPassword.length > 0 && formPassword.length < 6) {
      Alert.alert('Password Kurang', 'Password baru minimal 6 karakter.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingUser) {
        await updateManagedUser({
          id: editingUser.id,
          name: formName.trim(),
          email: formEmail.trim(),
          ...(formPassword ? { password: formPassword } : {}),
          role: formRole,
          branchId: formBranchId,
        });
        Alert.alert('Berhasil', `Akun "${formName.trim()}" diperbarui.`);
      } else {
        await createManagedUser({
          name: formName.trim(),
          email: formEmail.trim(),
          password: formPassword,
          role: formRole,
          branchId: formBranchId,
        });
        Alert.alert('Berhasil', `Akun "${formName.trim()}" ditambahkan.`);
      }
      setModalVisible(false);
      await loadUsers();
    } catch (err) {
      Alert.alert(
        'Gagal Menyimpan',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setIsSaving(false);
    }
  }

  function confirmDelete(target: ManagedUser) {
    if (target.id === currentUser?.id) {
      Alert.alert('Tidak Diizinkan', 'Anda tidak dapat menghapus akun sendiri.');
      return;
    }

    Alert.alert(
      'Hapus User',
      `Yakin ingin menghapus akun "${target.name}" (${target.email})?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void deleteManagedUser(target.id)
              .then(() => loadUsers())
              .catch((err: unknown) => {
                Alert.alert(
                  'Gagal Menghapus',
                  err instanceof Error ? err.message : 'Terjadi kesalahan.'
                );
              });
          },
        },
      ]
    );
  }

  function getBranchName(branchId: number | null): string {
    if (branchId === null) return 'Semua / Belum diatur';
    return branches.find((b) => b.id === branchId)?.name ?? `Cabang #${branchId}`;
  }

  function renderUserItem({ item }: { item: ManagedUser }) {
    const isSelf = item.id === currentUser?.id;
    return (
      <View style={styles.userCard}>
        <View style={styles.userTop}>
          <View
            style={[
              styles.avatar,
              {
                backgroundColor:
                  item.role === 'admin' ? COLORS.secondaryLight : COLORS.primaryMuted,
              },
            ]}
          >
            <Ionicons
              name={item.role === 'admin' ? 'shield-checkmark' : 'person'}
              size={20}
              color={item.role === 'admin' ? COLORS.secondary : COLORS.primaryDark}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>
              {item.name} {isSelf ? '(Anda)' : ''}
            </Text>
            <Text style={styles.userEmail}>{item.email}</Text>
            <Text style={styles.userBranch}>Cabang: {getBranchName(item.branchId)}</Text>
          </View>
          <View
            style={[
              styles.roleBadge,
              {
                backgroundColor:
                  item.role === 'admin' ? COLORS.secondaryLight : COLORS.primaryMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.roleBadgeText,
                {
                  color: item.role === 'admin' ? COLORS.secondary : COLORS.primaryDark,
                },
              ]}
            >
              {item.role.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.userActions}>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => handleOpenEdit(item)}
            activeOpacity={0.8}
          >
            <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
          {!isSelf && (
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={() => confirmDelete(item)}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <View style={styles.toolbar}>
        <Text style={styles.headerCount}>{users.length} Akun Terdaftar</Text>
        <TouchableOpacity style={styles.addBtn} onPress={handleOpenCreate} activeOpacity={0.8}>
          <Ionicons name="person-add-outline" size={16} color={COLORS.textLight} />
          <Text style={styles.addBtnText}>Tambah User</Text>
        </TouchableOpacity>
      </View>

      {errorMessage ? (
        <TouchableOpacity style={styles.errorBanner} onPress={() => void loadUsers()}>
          <Ionicons name="warning-outline" size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{errorMessage}</Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        renderItem={renderUserItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => void loadUsers()}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.emptySub}>Memuat daftar pengguna...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={42} color={COLORS.textMuted} />
              <Text style={styles.emptySub}>Belum ada data pengguna.</Text>
            </View>
          )
        }
      />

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
                {editingUser ? 'Edit Akun User' : 'Tambah User Baru'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Nama Lengkap</Text>
              <TextInput
                style={styles.input}
                placeholder="Nama kasir / admin"
                value={formName}
                onChangeText={setFormName}
              />

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="email@kasirku.id"
                keyboardType="email-address"
                autoCapitalize="none"
                value={formEmail}
                onChangeText={setFormEmail}
              />

              <Text style={styles.label}>
                {editingUser ? 'Password Baru (Opsional)' : 'Password'}
              </Text>
              <TextInput
                style={styles.input}
                placeholder={editingUser ? 'Kosongkan jika tidak diganti' : 'Minimal 6 karakter'}
                secureTextEntry
                value={formPassword}
                onChangeText={setFormPassword}
              />

              <Text style={styles.label}>Role</Text>
              <View style={styles.chipRow}>
                {(['kasir', 'admin'] as UserRole[]).map((r) => {
                  const active = formRole === r;
                  return (
                    <TouchableOpacity
                      key={r}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setFormRole(r)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {r === 'admin' ? 'Admin' : 'Kasir'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Cabang Tugas</Text>
              <View style={styles.chipRow}>
                <TouchableOpacity
                  style={[styles.chip, formBranchId === null && styles.chipActive]}
                  onPress={() => setFormBranchId(null)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      formBranchId === null && styles.chipTextActive,
                    ]}
                  >
                    Belum Diatur
                  </Text>
                </TouchableOpacity>
                {branches.map((branch) => {
                  const active = formBranchId === branch.id;
                  return (
                    <TouchableOpacity
                      key={branch.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setFormBranchId(branch.id)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {branch.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, isSaving && { opacity: 0.65 }]}
                  disabled={isSaving}
                  onPress={() => void handleSave()}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color={COLORS.textLight} />
                  ) : (
                    <Text style={styles.saveBtnText}>Simpan</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centerBox: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  lockCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.dangerLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  lockTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  lockSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backBtnText: { color: COLORS.textLight, fontWeight: '700', fontSize: 14 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerCount: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: { color: COLORS.textLight, fontWeight: '700', fontSize: 13 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.dangerLight,
  },
  errorText: { flex: 1, fontSize: 12, color: COLORS.danger },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  userCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  userTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  userEmail: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  userBranch: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  roleBadgeText: { fontSize: 10, fontWeight: '800' },
  userActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.dangerLight,
  },
  emptyBox: { alignItems: 'center', paddingVertical: 48 },
  emptySub: { marginTop: 8, fontSize: 13, color: COLORS.textMuted },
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
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  chipActive: {
    backgroundColor: COLORS.primaryMuted,
    borderColor: COLORS.primary,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.primaryDark },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  saveBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textLight },
});
