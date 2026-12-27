import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useCashier } from '../../context/CashierContext';
import { Transaction } from '../../types/cashier';
import { formatCurrency } from '../../utils/cashierUtils';
import { buildSalesReportCsv, buildSalesReportHtml } from '../../utils/reportUtils';
import { COLORS } from '../../styles/posStyles';

function isToday(isoDate?: string): boolean {
  if (!isoDate) return false;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function getLast7DaysBuckets(transactions: Transaction[]) {
  const days: { key: string; label: string; total: number }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const label = d.toLocaleDateString('id-ID', { weekday: 'short' });
    days.push({ key, label, total: 0 });
  }
  const map = new Map(days.map((item) => [item.key, item]));
  for (const tx of transactions) {
    if (tx.status === 'VOIDED' || !tx.createdAt) continue;
    const d = new Date(tx.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const bucket = map.get(key);
    if (bucket) bucket.total += tx.total;
  }
  return days;
}

export default function AdminDashboardOverview() {
  const {
    branches,
    activeBranchId,
    activeBranch,
    setActiveBranchId,
    products,
    transactions,
    isLoadingData,
    isLoadingTransactions,
    refreshCatalog,
    refreshTransactions,
    selectTransactionForReceipt,
  } = useCashier();

  const [branchScope, setBranchScope] = useState<number | 'ALL'>('ALL');
  const [isExporting, setIsExporting] = useState(false);

  const loadDashboard = useCallback(async () => {
    await Promise.all([
      refreshCatalog(branchScope === 'ALL' ? activeBranchId : branchScope),
      refreshTransactions(branchScope === 'ALL' ? 'ALL' : branchScope),
    ]);
  }, [refreshCatalog, refreshTransactions, branchScope, activeBranchId]);

  useEffect(() => {
    void refreshTransactions(branchScope === 'ALL' ? 'ALL' : branchScope);
  }, [branchScope, refreshTransactions]);

  const handleSelectBranchScope = (nextScope: number | 'ALL') => {
    setBranchScope(nextScope);
    if (typeof nextScope === 'number') {
      setActiveBranchId(nextScope);
    }
    void refreshTransactions(nextScope === 'ALL' ? 'ALL' : nextScope);
  };

  const paidTransactions = useMemo(
    () => transactions.filter((tx) => tx.status !== 'VOIDED'),
    [transactions]
  );

  const todayTransactions = useMemo(
    () => paidTransactions.filter((tx) => isToday(tx.createdAt)),
    [paidTransactions]
  );

  const todayRevenue = useMemo(
    () => todayTransactions.reduce((sum, tx) => sum + tx.total, 0),
    [todayTransactions]
  );

  const chartDays = useMemo(() => getLast7DaysBuckets(transactions), [transactions]);
  const maxDayTotal = useMemo(
    () => Math.max(...chartDays.map((d) => d.total), 1),
    [chartDays]
  );

  const topMenus = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const tx of paidTransactions) {
      for (const item of tx.items) {
        const existing = map.get(item.name) ?? { name: item.name, qty: 0, revenue: 0 };
        existing.qty += item.quantity;
        existing.revenue += item.subtotal;
        map.set(item.name, existing);
      }
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [paidTransactions]);

  const branchComparison = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of branches) map.set(b.name, 0);
    for (const tx of paidTransactions) {
      const name = tx.branchName || 'Lainnya';
      map.set(name, (map.get(name) ?? 0) + tx.total);
    }
    return [...map.entries()]
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
  }, [branches, paidTransactions]);

  const maxBranchTotal = useMemo(
    () => Math.max(...branchComparison.map((b) => b.total), 1),
    [branchComparison]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 10).sort((a, b) => a.stock - b.stock),
    [products]
  );

  const recentTransactions = useMemo(() => transactions.slice(0, 5), [transactions]);

  const scopeLabel =
    branchScope === 'ALL'
      ? `Semua Cabang (${branches.length})`
      : activeBranch?.name ?? 'Cabang Terpilih';

  async function handleExportPdf() {
    try {
      setIsExporting(true);
      const html = buildSalesReportHtml(transactions, scopeLabel);
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        await Print.printAsync({ html });
        return;
      }
      const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });
      let shareUri = uri;
      if (base64) {
        const file = new File(Paths.cache, `Laporan_KasirKu_${Date.now()}.pdf`);
        if (file.exists) file.delete();
        file.create();
        await file.write(base64, { encoding: 'base64' });
        shareUri = file.uri;
      }
      await Sharing.shareAsync(shareUri, {
        mimeType: 'application/pdf',
        UTI: '.pdf',
        dialogTitle: 'Bagikan Laporan PDF',
      });
    } catch (err) {
      Alert.alert(
        'Gagal Export PDF',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleExportCsv() {
    try {
      setIsExporting(true);
      const csv = buildSalesReportCsv(transactions);
      if (Platform.OS === 'web') {
        Alert.alert('Info', 'Export CSV tersedia langsung di perangkat Android/iOS.');
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Berbagi Tidak Didukung', 'Perangkat tidak mendukung fitur berbagi file.');
        return;
      }
      const file = new File(Paths.cache, `Laporan_KasirKu_${Date.now()}.csv`);
      if (file.exists) file.delete();
      file.create();
      await file.write(csv);
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Bagikan Laporan CSV',
      });
    } catch (err) {
      Alert.alert(
        'Gagal Export CSV',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setIsExporting(false);
    }
  }

  const handleOpenReceipt = (tx: Transaction) => {
    selectTransactionForReceipt(tx);
    router.push('/receipt');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoadingData || isLoadingTransactions}
          onRefresh={() => void loadDashboard()}
          colors={[COLORS.secondary]}
        />
      }
    >
      {/* Filter Cabang + Tombol Export */}
      <View style={styles.topActionRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          <View style={styles.branchRow}>
            <TouchableOpacity
              style={[
                styles.branchChip,
                branchScope === 'ALL' && styles.branchChipActive,
              ]}
              onPress={() => handleSelectBranchScope('ALL')}
            >
              <Text
                style={[
                  styles.branchChipText,
                  branchScope === 'ALL' && styles.branchChipTextActive,
                ]}
              >
                Semua Cabang
              </Text>
            </TouchableOpacity>
            {branches.map((b) => {
              const active = branchScope === b.id;
              return (
                <TouchableOpacity
                  key={b.id}
                  style={[styles.branchChip, active && styles.branchChipActive]}
                  onPress={() => handleSelectBranchScope(b.id)}
                >
                  <Text
                    style={[
                      styles.branchChipText,
                      active && styles.branchChipTextActive,
                    ]}
                  >
                    {b.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <View style={styles.exportRow}>
        <TouchableOpacity
          style={[styles.exportBtn, isExporting && { opacity: 0.6 }]}
          disabled={isExporting}
          onPress={() => void handleExportPdf()}
        >
          {isExporting ? (
            <ActivityIndicator size="small" color={COLORS.secondary} />
          ) : (
            <Ionicons name="document-text-outline" size={16} color={COLORS.secondary} />
          )}
          <Text style={styles.exportBtnText}>Export PDF</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.exportBtn, styles.exportCsvBtn, isExporting && { opacity: 0.6 }]}
          disabled={isExporting}
          onPress={() => void handleExportCsv()}
        >
          <Ionicons name="download-outline" size={16} color={COLORS.primaryDark} />
          <Text style={[styles.exportBtnText, { color: COLORS.primaryDark }]}>Export CSV</Text>
        </TouchableOpacity>
      </View>

      {/* KPI Ringkasan */}
      <Text style={styles.sectionTitle}>Ringkasan Operasional</Text>
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiCard, styles.kpiWide]}>
          <View style={styles.kpiHeader}>
            <Ionicons name="wallet-outline" size={18} color={COLORS.primaryDark} />
            <Text style={styles.kpiLabel}>Omzet Hari Ini (Lunas)</Text>
          </View>
          <Text style={[styles.kpiValue, { color: COLORS.primaryDark }]}>
            {formatCurrency(todayRevenue)}
          </Text>
          <Text style={styles.kpiHint}>
            {todayTransactions.length} transaksi selesai hari ini
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHeader}>
            <Ionicons name="storefront-outline" size={17} color={COLORS.secondary} />
            <Text style={styles.kpiLabel}>Cabang</Text>
          </View>
          <Text style={styles.kpiValueSmall}>{branches.length}</Text>
          <Text style={styles.kpiHint}>Lokasi aktif</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHeader}>
            <Ionicons name="cube-outline" size={17} color={COLORS.primary} />
            <Text style={styles.kpiLabel}>Total Menu</Text>
          </View>
          <Text style={styles.kpiValueSmall}>{products.length}</Text>
          <Text style={styles.kpiHint}>Produk katalog</Text>
        </View>

        <TouchableOpacity
          style={[
            styles.kpiCard,
            styles.kpiWide,
            lowStockProducts.length > 0 && styles.kpiDangerCard,
          ]}
          onPress={() => router.replace('/admin/inventory')}
          activeOpacity={0.8}
        >
          <View style={styles.kpiHeader}>
            <Ionicons
              name="warning-outline"
              size={18}
              color={lowStockProducts.length > 0 ? COLORS.danger : COLORS.textSecondary}
            />
            <Text
              style={[
                styles.kpiLabel,
                lowStockProducts.length > 0 && { color: COLORS.danger },
              ]}
            >
              Peringatan Stok Menipis (≤ 10)
            </Text>
          </View>
          <View style={styles.kpiAlertRow}>
            <Text
              style={[
                styles.kpiValueSmall,
                { color: lowStockProducts.length > 0 ? COLORS.danger : COLORS.textPrimary },
              ]}
            >
              {lowStockProducts.length} Menu
            </Text>
            <Text style={styles.kpiLink}>Kelola Stok →</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Grafik Omzet 7 Hari Terakhir */}
      <Text style={styles.sectionTitle}>Grafik Omzet 7 Hari Terakhir</Text>
      <View style={styles.chartCard}>
        <View style={styles.chartBars}>
          {chartDays.map((day) => {
            const pct = Math.max(4, Math.round((day.total / maxDayTotal) * 100));
            return (
              <View key={day.key} style={styles.barCol}>
                <Text style={styles.barValue}>
                  {day.total >= 1000 ? `${Math.round(day.total / 1000)}k` : day.total}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${pct}%`,
                        backgroundColor:
                          day.total > 0 ? COLORS.secondary : COLORS.border,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barLabel}>{day.label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Perbandingan Cabang */}
      {branchComparison.length > 1 && (
        <>
          <Text style={styles.sectionTitle}>Perbandingan Omzet Cabang</Text>
          <View style={styles.listCard}>
            {branchComparison.map((b, idx) => {
              const pct = Math.max(2, Math.round((b.total / maxBranchTotal) * 100));
              return (
                <View
                  key={b.name}
                  style={[
                    styles.branchBarRow,
                    idx === branchComparison.length - 1 && styles.listRowLast,
                  ]}
                >
                  <View style={styles.branchBarHeader}>
                    <Text style={styles.rowTitle}>{b.name}</Text>
                    <Text style={styles.txAmount}>{formatCurrency(b.total)}</Text>
                  </View>
                  <View style={styles.hBarTrack}>
                    <View style={[styles.hBarFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Top 5 Menu Terlaris */}
      <Text style={styles.sectionTitle}>Top 5 Menu Terlaris</Text>
      <View style={styles.listCard}>
        {topMenus.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={styles.rowSub}>Belum ada data penjualan.</Text>
          </View>
        ) : (
          topMenus.map((menu, idx) => (
            <View
              key={menu.name}
              style={[
                styles.listRow,
                idx === topMenus.length - 1 && styles.listRowLast,
              ]}
            >
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>{idx + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{menu.name}</Text>
                <Text style={styles.rowSub}>{menu.qty} terjual</Text>
              </View>
              <Text style={styles.txAmount}>{formatCurrency(menu.revenue)}</Text>
            </View>
          ))
        )}
      </View>

      {/* Transaksi Terbaru */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Transaksi Terbaru</Text>
        <TouchableOpacity onPress={() => router.replace('/admin/transactions')}>
          <Text style={styles.seeAllText}>Lihat Laporan</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.listCard}>
        {recentTransactions.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={styles.rowSub}>Belum ada transaksi tercatat.</Text>
          </View>
        ) : (
          recentTransactions.map((tx, idx) => (
            <TouchableOpacity
              key={tx.id}
              style={[
                styles.listRow,
                idx === recentTransactions.length - 1 && styles.listRowLast,
              ]}
              onPress={() => handleOpenReceipt(tx)}
              activeOpacity={0.75}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {tx.invoiceNumber} {tx.status === 'VOIDED' ? '(VOID)' : ''}
                </Text>
                <Text style={styles.rowSub}>
                  {tx.date} · {tx.cashierName}
                  {tx.branchName ? ` · ${tx.branchName}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text
                  style={[
                    styles.txAmount,
                    tx.status === 'VOIDED' && {
                      color: COLORS.textMuted,
                      textDecorationLine: 'line-through',
                    },
                  ]}
                >
                  {formatCurrency(tx.total)}
                </Text>
                <Text style={styles.txMethod}>{tx.paymentMethod}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { padding: 16, paddingBottom: 32 },
  topActionRow: { marginBottom: 10 },
  branchRow: { flexDirection: 'row', gap: 8 },
  branchChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  branchChipActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  branchChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  branchChipTextActive: { color: COLORS.textLight },
  exportRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: COLORS.secondaryLight,
  },
  exportCsvBtn: {
    borderColor: COLORS.primaryLight,
    backgroundColor: COLORS.primaryMuted,
  },
  exportBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 10,
    marginTop: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  seeAllText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  kpiCard: {
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiWide: { width: '100%' },
  kpiDangerCard: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  kpiHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  kpiValue: { fontSize: 24, fontWeight: '800', marginTop: 6 },
  kpiValueSmall: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginTop: 6 },
  kpiHint: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  kpiAlertRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  kpiLink: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
  chartCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  chartBars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 150,
    gap: 6,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%' },
  barValue: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, marginBottom: 4 },
  barTrack: {
    flex: 1,
    width: '70%',
    maxWidth: 28,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 6 },
  barLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textSecondary, marginTop: 6 },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 10,
  },
  branchBarRow: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSubtle,
  },
  branchBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  hBarTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: 'hidden',
  },
  hBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.primary,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSubtle,
    gap: 10,
  },
  listRowLast: { borderBottomWidth: 0 },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark },
  rowTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  rowSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  txAmount: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDark },
  txMethod: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, marginTop: 2 },
  emptyRow: { padding: 18, alignItems: 'center' },
});
