import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCashier } from '../../context/CashierContext';
import { DiscountType, Promo } from '../../types/cashier';
import { formatCurrency } from '../../utils/cashierUtils';
import { COLORS } from '../../styles/posStyles';

export default function AdminPromosScreen() {
  const { promos, isMutating, addPromo, updatePromo, deletePromo } = useCashier();

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Promo | null>(null);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENT');
  const [discountValue, setDiscountValue] = useState('');
  const [minPurchase, setMinPurchase] = useState('0');
  const [isActive, setIsActive] = useState(true);

  function openAdd() {
    setEditing(null);
    setCode('');
    setDescription('');
    setDiscountType('PERCENT');
    setDiscountValue('10');
    setMinPurchase('0');
    setIsActive(true);
    setModalVisible(true);
  }

  function openEdit(promo: Promo) {
    setEditing(promo);
    setCode(promo.code);
    setDescription(promo.description);
    setDiscountType(promo.discountType);
    setDiscountValue(promo.discountValue.toString());
    setMinPurchase(promo.minPurchase.toString());
    setIsActive(promo.isActive);
    setModalVisible(true);
  }

  async function handleSave() {
    const val = parseInt(discountValue.replace(/[^0-9]/g, ''), 10) || 0;
    const min = parseInt(minPurchase.replace(/[^0-9]/g, ''), 10) || 0;
    if (!code.trim() || val <= 0) {
      Alert.alert('Data Tidak Valid', 'Kode promo dan nilai diskon wajib diisi (> 0).');
      return;
    }
    if (discountType === 'PERCENT' && val > 100) {
      Alert.alert('Persen Tidak Valid', 'Diskon persen maksimal 100%.');
      return;
    }

    try {
      if (editing) {
        await updatePromo({
          ...editing,
          code: code.trim().toUpperCase(),
          description: description.trim(),
          discountType,
          discountValue: val,
          minPurchase: min,
          isActive,
        });
      } else {
        await addPromo({
          code: code.trim().toUpperCase(),
          description: description.trim(),
          discountType,
          discountValue: val,
          minPurchase: min,
          isActive,
        });
      }
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  function confirmDelete(promo: Promo) {
    Alert.alert('Hapus Promo', `Yakin ingin menghapus kode promo "${promo.code}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          void deletePromo(promo.id).catch((err: unknown) => {
            Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : 'Terjadi kesalahan.');
          });
        },
      },
    ]);
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.count}>{promos.length} Voucher Promo</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Ionicons name="add" size={18} color={COLORS.textLight} />
          <Text style={styles.addBtnText}>Promo Baru</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={promos}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="ticket-outline" size={40} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>Belum ada kode promo.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, !item.isActive && { opacity: 0.65 }]}>
            <View style={styles.topRow}>
              <Text style={styles.code}>{item.code}</Text>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: item.isActive
                      ? COLORS.primaryMuted
                      : COLORS.surfaceSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    { color: item.isActive ? COLORS.primaryDark : COLORS.textMuted },
                  ]}
                >
                  {item.isActive ? 'AKTIF' : 'NONAKTIF'}
                </Text>
              </View>
            </View>
            <Text style={styles.value}>
              {item.discountType === 'PERCENT'
                ? `Diskon ${item.discountValue}%`
                : `Potongan ${formatCurrency(item.discountValue)}`}
              {item.minPurchase > 0 ? ` · Min. ${formatCurrency(item.minPurchase)}` : ''}
            </Text>
            {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
            <View style={styles.cardActions}>
              <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
                <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
                <Text style={styles.editText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteBtn} onPress={() => confirmDelete(item)}>
                <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editing ? 'Edit Promo' : 'Tambah Promo Baru'}
            </Text>

            <Text style={styles.label}>Kode Promo</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: HEMAT15"
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
            />

            <Text style={styles.label}>Jenis Diskon</Text>
            <View style={styles.typeRow}>
              {(['PERCENT', 'FIXED'] as DiscountType[]).map((t) => {
                const active = discountType === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[styles.typeChip, active && styles.typeChipActive]}
                    onPress={() => setDiscountType(t)}
                  >
                    <Text style={[styles.typeText, active && styles.typeTextActive]}>
                      {t === 'PERCENT' ? 'Persen (%)' : 'Nominal (Rp)'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>
                  Nilai ({discountType === 'PERCENT' ? '%' : 'Rp'})
                </Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={discountValue}
                  onChangeText={setDiscountValue}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Min. Belanja (Rp)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={minPurchase}
                  onChangeText={setMinPurchase}
                />
              </View>
            </View>

            <Text style={styles.label}>Deskripsi</Text>
            <TextInput
              style={styles.input}
              placeholder="Keterangan singkat promo..."
              value={description}
              onChangeText={setDescription}
            />

            <View style={styles.switchRow}>
              <Text style={styles.label}>Status Aktif</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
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
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 16, fontWeight: '800', color: COLORS.secondary, letterSpacing: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  value: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginTop: 6 },
  desc: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  cardActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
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
  editText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  deleteBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: COLORS.dangerLight },
  emptyBox: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { marginTop: 8, fontSize: 13, color: COLORS.textMuted },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 18, padding: 20, width: '100%', maxWidth: 380 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 10, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: COLORS.surfaceSubtle,
  },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  typeChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryMuted },
  typeText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  typeTextActive: { color: COLORS.primaryDark },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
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
