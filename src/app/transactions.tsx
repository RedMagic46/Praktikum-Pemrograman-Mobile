import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { CashierBottomNav } from '../components/CashierBottomNav';
import { Transaction } from '../types/cashier';
import { formatCurrency } from '../utils/cashierUtils';
import { COLORS } from '../styles/posStyles';

type FilterMode = 'TODAY' | 'ALL';

function isToday(isoDate?: string): boolean {
  if (!isoDate) return true;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export default function TransactionsScreen() {
  const { isAdmin } = useAuth();
  const {
    branches,
    transactions,
    isLoadingTransactions,
    isMutating,
    transactionsError,
    refreshTransactions,
    voidTransaction,
    selectTransactionForReceipt,
  } = useCashier();

  const [filterMode, setFilterMode] = useState<FilterMode>('TODAY');
  const [branchFilter, setBranchFilter] = useState<number | 'ALL'>('ALL');
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState<string>('');

  useEffect(() => {
    void refreshTransactions(isAdmin ? branchFilter : undefined);
  }, [refreshTransactions, isAdmin, branchFilter]);

  const filteredTransactions = useMemo(() => {
    if (filterMode === 'ALL') return transactions;
    return transactions.filter((tx) => isToday(tx.createdAt));
  }, [transactions, filterMode]);

  const totalRevenue = useMemo(
    () =>
      filteredTransactions
        .filter((tx) => tx.status !== 'VOIDED')
        .reduce((sum, tx) => sum + tx.total, 0),
    [filteredTransactions]
  );

  const handleOpenReceipt = useCallback(
    (transaction: Transaction) => {
      selectTransactionForReceipt(transaction);
      router.push('/receipt');
    },
    [selectTransactionForReceipt]
  );

  async function handleConfirmVoid() {
    if (!voidTarget) return;
    try {
      await voidTransaction(voidTarget.id, voidReason.trim());
      setVoidTarget(null);
      setVoidReason('');
      Alert.alert(
        'Transaksi Di-Void',
        `Transaksi ${voidTarget.invoiceNumber} dibatalkan dan stok cabang telah dikembalikan.`
      );
    } catch (err) {
      Alert.alert(
        'Gagal Void Transaksi',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    }
  }

  function renderTransactionItem({ item }: { item: Transaction }) {
    const totalQty = item.items.reduce((sum, i) => sum + i.quantity, 0);
    const isVoided = item.status === 'VOIDED';

    return (
      <TouchableOpacity
        style={[styles.txCard, isVoided && styles.txCardVoided]}
        onPress={() => handleOpenReceipt(item)}
        activeOpacity={0.75}
      >
        <View style={styles.txTopRow}>
          <View style={styles.txInvoiceRow}>
            <Ionicons
              name={isVoided ? 'close-circle-outline' : 'receipt-outline'}
              size={16}
              color={isVoided ? COLORS.danger : COLORS.primary}
            />
            <Text style={[styles.txInvoice, isVoided && styles.textStrike]}>
              {item.invoiceNumber}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {isVoided && (
              <View style={[styles.methodBadge, { backgroundColor: COLORS.dangerLight }]}>
                <Text style={[styles.methodBadgeText, { color: COLORS.danger }]}>VOID</Text>
              </View>
            )}
            <View
              style={[
                styles.methodBadge,
                item.paymentMethod === 'TUNAI'
                  ? styles.methodCash
                  : item.paymentMethod === 'QRIS'
                    ? styles.methodQris
                    : styles.methodDebit,
              ]}
            >
              <Text
                style={[
                  styles.methodBadgeText,
                  item.paymentMethod === 'TUNAI'
                    ? { color: COLORS.primaryDark }
                    : item.paymentMethod === 'QRIS'
                      ? { color: COLORS.secondary }
                      : { color: '#6D28D9' },
                ]}
              >
                {item.paymentMethod}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.txMeta}>
          {item.date} · Kasir: {item.cashierName}
          {item.branchName ? ` · ${item.branchName}` : ''}
        </Text>
        {(item.customerName || item.tableNumber) && (
          <Text style={styles.txMetaSub}>
            {item.customerName ? `Pelanggan: ${item.customerName}` : ''}
            {item.customerName && item.tableNumber ? ' · ' : ''}
            {item.tableNumber ? `Meja: ${item.tableNumber}` : ''}
          </Text>
        )}

        <View style={styles.txBottomRow}>
          <Text style={styles.txItemCount}>
            {item.items.length} jenis ({totalQty} qty)
            {(item.discountAmount ?? 0) > 0
              ? ` · Diskon ${formatCurrency(item.discountAmount ?? 0)}`
              : ''}
          </Text>
          <View style={styles.txTotalRow}>
            <Text style={[styles.txTotal, isVoided && styles.textStrike]}>
              {formatCurrency(item.total)}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </View>
        </View>

        {isAdmin && !isVoided && (
          <View style={styles.adminActionRow}>
            <TouchableOpacity
              style={styles.voidBtn}
              onPress={() => {
                setVoidTarget(item);
                setVoidReason('');
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="return-up-back-outline" size={14} color={COLORS.danger} />
              <Text style={styles.voidBtnText}>Void / Refund</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>
            {filterMode === 'TODAY' ? 'Omzet Bersih Hari Ini' : 'Total Omzet Bersih'}
          </Text>
          <Text style={styles.summaryValueRevenue}>
            {formatCurrency(totalRevenue)}
          </Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItemRight}>
          <Text style={styles.summaryLabel}>Transaksi</Text>
          <Text style={styles.summaryValueCount}>
            {filteredTransactions.length}
          </Text>
        </View>
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, filterMode === 'TODAY' && styles.filterChipActive]}
          onPress={() => setFilterMode('TODAY')}
          activeOpacity={0.75}
        >
          <Text
            style={[
              styles.filterChipText,
              filterMode === 'TODAY' && styles.filterChipTextActive,
            ]}
          >
            Hari Ini
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, filterMode === 'ALL' && styles.filterChipActive]}
          onPress={() => setFilterMode('ALL')}
          activeOpacity={0.75}
        >
          <Text
            style={[
              styles.filterChipText,
              filterMode === 'ALL' && styles.filterChipTextActive,
            ]}
          >
            Semua ({transactions.length})
          </Text>
        </TouchableOpacity>
      </View>

      {isAdmin && branches.length > 0 && (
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
              style={[styles.filterChip, branchFilter === 'ALL' && styles.filterChipActive]}
              onPress={() => setBranchFilter('ALL')}
            >
              <Text
                style={[
                  styles.filterChipText,
                  branchFilter === 'ALL' && styles.filterChipTextActive,
                ]}
              >
                Semua Cabang
              </Text>
            </TouchableOpacity>
            {branches.map((branch) => {
              const active = branchFilter === branch.id;
              return (
                <TouchableOpacity
                  key={branch.id}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setBranchFilter(branch.id)}
                >
                  <Text
                    style={[styles.filterChipText, active && styles.filterChipTextActive]}
                  >
                    {branch.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {transactionsError ? (
        <TouchableOpacity
          style={styles.errorBanner}
          onPress={() => void refreshTransactions(isAdmin ? branchFilter : undefined)}
          activeOpacity={0.8}
        >
          <Ionicons name="warning-outline" size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>
            {transactionsError} Ketuk untuk coba lagi.
          </Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        renderItem={renderTransactionItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingTransactions}
            onRefresh={() => void refreshTransactions(isAdmin ? branchFilter : undefined)}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={
          isLoadingTransactions ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.emptySubtitle}>
                Memuat riwayat transaksi dari Supabase...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={44} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>
                {filterMode === 'TODAY'
                  ? 'Belum Ada Transaksi Hari Ini'
                  : 'Belum Ada Riwayat Transaksi'}
              </Text>
              <Text style={styles.emptySubtitle}>
                Transaksi yang berhasil dibayar akan tampil di halaman ini.
              </Text>
            </View>
          )
        }
      />

      {/* Modal Konfirmasi Void / Refund (Admin) */}
      <Modal
        visible={Boolean(voidTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setVoidTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Void / Refund Transaksi</Text>
            <Text style={styles.modalSub}>
              Faktur {voidTarget?.invoiceNumber} ({formatCurrency(voidTarget?.total ?? 0)}) akan dibatalkan dan seluruh stok produk otomatis dikembalikan.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Alasan pembatalan (contoh: salah input pesanan)"
              value={voidReason}
              onChangeText={setVoidReason}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setVoidTarget(null)}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalVoidBtn, isMutating && { opacity: 0.6 }]}
                disabled={isMutating}
                onPress={() => void handleConfirmVoid()}
              >
                {isMutating ? (
                  <ActivityIndicator size="small" color={COLORS.textLight} />
                ) : (
                  <Text style={styles.modalVoidText}>Konfirmasi Void</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <CashierBottomNav />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryItem: { flex: 1 },
  summaryItemRight: { alignItems: 'flex-end', paddingLeft: 16 },
  summaryDivider: { width: 1, height: 36, backgroundColor: COLORS.border },
  summaryLabel: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  summaryValueRevenue: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginTop: 4,
  },
  summaryValueCount: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  filterChipTextActive: { color: COLORS.textLight },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.dangerLight,
    gap: 7,
  },
  errorText: { flex: 1, fontSize: 12, color: COLORS.danger },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  txCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  txCardVoided: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', opacity: 0.85 },
  textStrike: { textDecorationLine: 'line-through', color: COLORS.textMuted },
  txTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  txInvoiceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txInvoice: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  methodBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  methodCash: { backgroundColor: COLORS.primaryMuted },
  methodQris: { backgroundColor: COLORS.secondaryLight },
  methodDebit: { backgroundColor: '#EDE9FE' },
  methodBadgeText: { fontSize: 10, fontWeight: '800' },
  txMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6 },
  txMetaSub: { fontSize: 11, color: COLORS.primaryDark, fontWeight: '600', marginTop: 2 },
  txBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  txItemCount: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600', flex: 1 },
  txTotalRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txTotal: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  adminActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  voidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.dangerLight,
  },
  voidBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  emptyBox: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: COLORS.textMuted, marginTop: 6, textAlign: 'center' },
  modalOverlay: {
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
  modalSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6, marginBottom: 12 },
  modalInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: COLORS.surfaceSubtle,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  modalVoidBtn: {
    flex: 1.2,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
  },
  modalVoidText: { fontSize: 13, fontWeight: '700', color: COLORS.textLight },
});
