import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCashier } from '../../context/CashierContext';
import { formatTransactionDate } from '../../utils/cashierUtils';
import { COLORS } from '../../styles/posStyles';

export default function AdminStockLogsScreen() {
  const {
    branches,
    products,
    stockLogs,
    isLoadingStockLogs,
    isMutating,
    refreshStockLogs,
    transferStock,
  } = useCashier();

  const [branchFilter, setBranchFilter] = useState<number | 'ALL'>('ALL');
  const [transferModal, setTransferModal] = useState(false);
  const [fromBranchId, setFromBranchId] = useState<number | null>(null);
  const [toBranchId, setToBranchId] = useState<number | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [qtyText, setQtyText] = useState('1');
  const [note, setNote] = useState('');

  useEffect(() => {
    void refreshStockLogs(branchFilter);
  }, [branchFilter, refreshStockLogs]);

  function openTransfer() {
    setFromBranchId(branches[0]?.id ?? null);
    setToBranchId(branches[1]?.id ?? branches[0]?.id ?? null);
    setProductId(products[0]?.id ?? null);
    setQtyText('1');
    setNote('');
    setTransferModal(true);
  }

  async function handleTransfer() {
    const qty = parseInt(qtyText.replace(/[^0-9]/g, ''), 10) || 0;
    if (!fromBranchId || !toBranchId || !productId || qty <= 0) {
      Alert.alert('Data Belum Lengkap', 'Pilih cabang asal, tujuan, produk, dan jumlah > 0.');
      return;
    }
    if (fromBranchId === toBranchId) {
      Alert.alert('Cabang Sama', 'Cabang asal dan tujuan harus berbeda.');
      return;
    }

    try {
      await transferStock({
        fromBranchId,
        toBranchId,
        productId,
        qty,
        note: note.trim() || undefined,
      });
      setTransferModal(false);
      Alert.alert('Transfer Berhasil', `Berhasil memindahkan ${qty} stok antar cabang.`);
    } catch (err) {
      Alert.alert('Transfer Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.count}>{stockLogs.length} Riwayat Mutasi</Text>
        <TouchableOpacity style={styles.transferBtn} onPress={openTransfer}>
          <Ionicons name="swap-horizontal" size={16} color={COLORS.textLight} />
          <Text style={styles.transferBtnText}>Transfer Stok</Text>
        </TouchableOpacity>
      </View>

      {branches.length > 0 && (
        <View style={{ flexShrink: 0, marginBottom: 10 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              gap: 8,
              alignItems: 'center',
              paddingVertical: 2,
            }}
          >
            <TouchableOpacity
              style={[styles.chip, branchFilter === 'ALL' && styles.chipActive]}
              onPress={() => setBranchFilter('ALL')}
            >
              <Text style={[styles.chipText, branchFilter === 'ALL' && styles.chipTextActive]}>
                Semua Cabang
              </Text>
            </TouchableOpacity>
            {branches.map((b) => {
              const active = branchFilter === b.id;
              return (
                <TouchableOpacity
                  key={b.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setBranchFilter(b.id)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{b.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={stockLogs}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingStockLogs}
            onRefresh={() => void refreshStockLogs(branchFilter)}
            colors={[COLORS.secondary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="swap-horizontal-outline" size={40} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>Belum ada riwayat mutasi stok.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const isPositive = item.delta >= 0;
          return (
            <View style={styles.card}>
              <View style={styles.rowTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.productName}>{item.productName}</Text>
                  <Text style={styles.meta}>
                    {item.branchName ?? 'Global'} · {formatTransactionDate(new Date(item.createdAt))}
                  </Text>
                </View>
                <View
                  style={[
                    styles.deltaBadge,
                    {
                      backgroundColor: isPositive
                        ? COLORS.primaryMuted
                        : COLORS.dangerLight,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.deltaText,
                      { color: isPositive ? COLORS.primaryDark : COLORS.danger },
                    ]}
                  >
                    {isPositive ? `+${item.delta}` : item.delta}
                  </Text>
                </View>
              </View>
              <Text style={styles.reason}>
                {item.reason} · Sisa: {item.newStock} · Oleh: {item.actorName}
              </Text>
              {item.note ? <Text style={styles.note}>{item.note}</Text> : null}
            </View>
          );
        }}
      />

      <Modal visible={transferModal} transparent animationType="slide" onRequestClose={() => setTransferModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Transfer Stok Antar Cabang</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Dari Cabang</Text>
              <View style={styles.chipWrap}>
                {branches.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chip, fromBranchId === b.id && styles.chipActive]}
                    onPress={() => setFromBranchId(b.id)}
                  >
                    <Text style={[styles.chipText, fromBranchId === b.id && styles.chipTextActive]}>
                      {b.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Ke Cabang</Text>
              <View style={styles.chipWrap}>
                {branches.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chip, toBranchId === b.id && styles.chipActive]}
                    onPress={() => setToBranchId(b.id)}
                  >
                    <Text style={[styles.chipText, toBranchId === b.id && styles.chipTextActive]}>
                      {b.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Pilih Produk</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {products.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chip, productId === p.id && styles.chipActive]}
                      onPress={() => setProductId(p.id)}
                    >
                      <Text style={[styles.chipText, productId === p.id && styles.chipTextActive]}>
                        {p.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.label}>Jumlah Transfer</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={qtyText}
                onChangeText={setQtyText}
              />

              <Text style={styles.label}>Catatan (Opsional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Alasan transfer..."
                value={note}
                onChangeText={setNote}
              />

              <View style={styles.actions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setTransferModal(false)}>
                  <Text style={styles.cancelText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, isMutating && { opacity: 0.6 }]}
                  disabled={isMutating}
                  onPress={() => void handleTransfer()}
                >
                  {isMutating ? (
                    <ActivityIndicator size="small" color={COLORS.textLight} />
                  ) : (
                    <Text style={styles.saveText}>Kirim Stok</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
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
    paddingBottom: 10,
  },
  count: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  transferBtnText: { color: COLORS.textLight, fontWeight: '700', fontSize: 13 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.textLight },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  productName: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  meta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  deltaBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  deltaText: { fontSize: 13, fontWeight: '800' },
  reason: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginTop: 8 },
  note: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { marginTop: 8, fontSize: 13, color: COLORS.textMuted },
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '88%',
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
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  cancelText: { fontWeight: '700', color: COLORS.textSecondary },
  saveBtn: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
  },
  saveText: { fontWeight: '700', color: COLORS.textLight },
});
