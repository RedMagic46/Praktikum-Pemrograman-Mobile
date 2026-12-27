import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { Transaction } from '../types/cashier';
import { formatCurrency } from '../utils/cashierUtils';
import { COLORS } from '../styles/posStyles';

type FilterMode = 'TODAY' | 'ALL';

function isToday(isoDate?: string): boolean {
  if (!isoDate) {
    return true;
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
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
    transactionsError,
    refreshTransactions,
    selectTransactionForReceipt,
  } = useCashier();

  const [filterMode, setFilterMode] = useState<FilterMode>('TODAY');
  const [branchFilter, setBranchFilter] = useState<number | 'ALL'>('ALL');

  useEffect(() => {
    void refreshTransactions(isAdmin ? branchFilter : undefined);
  }, [refreshTransactions, isAdmin, branchFilter]);

  const filteredTransactions = useMemo(() => {
    if (filterMode === 'ALL') {
      return transactions;
    }
    return transactions.filter((tx) => isToday(tx.createdAt));
  }, [transactions, filterMode]);

  const totalRevenue = useMemo(
    () => filteredTransactions.reduce((sum, tx) => sum + tx.total, 0),
    [filteredTransactions]
  );

  const handleOpenReceipt = useCallback(
    (transaction: Transaction) => {
      selectTransactionForReceipt(transaction);
      router.push('/receipt');
    },
    [selectTransactionForReceipt]
  );

  function renderTransactionItem({ item }: { item: Transaction }) {
    const totalQty = item.items.reduce((sum, i) => sum + i.quantity, 0);

    return (
      <TouchableOpacity
        style={styles.txCard}
        onPress={() => handleOpenReceipt(item)}
        activeOpacity={0.75}
      >
        <View style={styles.txTopRow}>
          <View style={styles.txInvoiceRow}>
            <Ionicons name="receipt-outline" size={16} color={COLORS.primary} />
            <Text style={styles.txInvoice}>{item.invoiceNumber}</Text>
          </View>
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

        <Text style={styles.txMeta}>
          {item.date} · Kasir: {item.cashierName}
          {item.branchName ? ` · ${item.branchName}` : ''}
        </Text>

        <View style={styles.txBottomRow}>
          <Text style={styles.txItemCount}>
            {item.items.length} jenis ({totalQty} qty)
          </Text>
          <View style={styles.txTotalRow}>
            <Text style={styles.txTotal}>{formatCurrency(item.total)}</Text>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>
            {filterMode === 'TODAY' ? 'Omzet Hari Ini' : 'Total Omzet'}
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
          style={[
            styles.filterChip,
            filterMode === 'TODAY' && styles.filterChipActive,
          ]}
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
          style={[
            styles.filterChip,
            filterMode === 'ALL' && styles.filterChipActive,
          ]}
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
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingBottom: 8 }}
        >
          <TouchableOpacity
            style={[
              styles.filterChip,
              branchFilter === 'ALL' && styles.filterChipActive,
            ]}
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
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {branch.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {transactionsError ? (
        <TouchableOpacity
          style={styles.errorBanner}
          onPress={() => void refreshTransactions()}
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
            onRefresh={() => void refreshTransactions()}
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
              <Ionicons
                name="receipt-outline"
                size={44}
                color={COLORS.textMuted}
              />
              <Text style={styles.emptyTitle}>
                {filterMode === 'TODAY'
                  ? 'Belum Ada Transaksi Hari Ini'
                  : 'Belum Ada Riwayat Transaksi'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {filterMode === 'TODAY'
                  ? 'Coba ubah filter ke "Semua" atau selesaikan transaksi baru di katalog.'
                  : 'Transaksi yang berhasil dibayar akan tampil di halaman ini.'}
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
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
  summaryItem: {
    flex: 1,
  },
  summaryItemRight: {
    alignItems: 'flex-end',
    paddingLeft: 16,
  },
  summaryDivider: {
    width: 1,
    height: 36,
    backgroundColor: COLORS.border,
  },
  summaryLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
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
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.textLight,
  },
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
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.danger,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  txCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  txTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txInvoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txInvoice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  methodBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  methodCash: {
    backgroundColor: COLORS.primaryMuted,
  },
  methodQris: {
    backgroundColor: COLORS.secondaryLight,
  },
  methodDebit: {
    backgroundColor: '#EDE9FE',
  },
  methodBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  txMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  txBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  txItemCount: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  txTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  txTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 12,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
});
