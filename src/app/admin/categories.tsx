import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCashier } from '../../context/CashierContext';
import { CategoryItem } from '../../types/cashier';
import { COLORS } from '../../styles/posStyles';

const ICON_OPTIONS = [
  'restaurant-outline',
  'cafe-outline',
  'fast-food-outline',
  'sparkles-outline',
  'ice-cream-outline',
  'pizza-outline',
  'beer-outline',
  'apps-outline',
];

export default function AdminCategoriesScreen() {
  const { categories, isMutating, addCategory, updateCategory, deleteCategory } =
    useCashier();

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formIcon, setFormIcon] = useState(ICON_OPTIONS[0]);

  function openAdd() {
    setEditing(null);
    setFormName('');
    setFormIcon(ICON_OPTIONS[0]);
    setModalVisible(true);
  }

  function openEdit(cat: CategoryItem) {
    setEditing(cat);
    setFormName(cat.name);
    setFormIcon(cat.icon || ICON_OPTIONS[0]);
    setModalVisible(true);
  }

  async function handleSave() {
    if (!formName.trim()) {
      Alert.alert('Nama Wajib Diisi', 'Masukkan nama kategori terlebih dahulu.');
      return;
    }
    try {
      if (editing) {
        await updateCategory({ ...editing, name: formName.trim(), icon: formIcon });
      } else {
        await addCategory({
          name: formName.trim(),
          icon: formIcon,
          sortOrder: categories.length + 1,
        });
      }
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  function confirmDelete(cat: CategoryItem) {
    Alert.alert(
      'Hapus Kategori',
      `Yakin ingin menghapus kategori "${cat.name}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void deleteCategory(cat.id).catch((err: unknown) => {
              Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kesalahan.');
            });
          },
        },
      ]
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.count}>{categories.length} Kategori</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Ionicons name="add" size={18} color={COLORS.textLight} />
          <Text style={styles.addBtnText}>Kategori Baru</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={categories}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.iconBox}>
              <Ionicons name={item.icon as any} size={22} color={COLORS.primaryDark} />
            </View>
            <Text style={styles.name}>{item.name}</Text>
            <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
              <Ionicons name="pencil-outline" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteBtn} onPress={() => confirmDelete(item)}>
              <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        )}
      />

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editing ? 'Edit Kategori' : 'Tambah Kategori'}
            </Text>
            <Text style={styles.label}>Nama Kategori</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Dessert"
              value={formName}
              onChangeText={setFormName}
            />
            <Text style={styles.label}>Pilih Ikon</Text>
            <View style={styles.iconGrid}>
              {ICON_OPTIONS.map((icon) => {
                const active = formIcon === icon;
                return (
                  <TouchableOpacity
                    key={icon}
                    style={[styles.iconChoice, active && styles.iconChoiceActive]}
                    onPress={() => setFormIcon(icon)}
                  >
                    <Ionicons
                      name={icon as any}
                      size={22}
                      color={active ? COLORS.secondary : COLORS.textSecondary}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, isMutating && { opacity: 0.6 }]}
                disabled={isMutating}
                onPress={() => void handleSave()}
              >
                {isMutating ? (
                  <ActivityIndicator size="small" color={COLORS.textLight} />
                ) : (
                  <Text style={styles.saveText}>Simpan</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  count: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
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
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  editBtn: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deleteBtn: { padding: 8, borderRadius: 8, backgroundColor: COLORS.dangerLight },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 20,
    width: '100%',
    maxWidth: 360,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.surfaceSubtle,
  },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconChoice: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconChoiceActive: {
    borderColor: COLORS.secondary,
    backgroundColor: COLORS.secondaryLight,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  cancelText: { fontWeight: '700', color: COLORS.textSecondary },
  saveBtn: {
    flex: 1.2,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  saveText: { fontWeight: '700', color: COLORS.textLight },
});
