import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Slot, router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../styles/posStyles';

interface AdminNavItem {
  label: string;
  href:
    | '/admin'
    | '/admin/inventory'
    | '/admin/categories'
    | '/admin/promos'
    | '/admin/stock-logs'
    | '/admin/branches'
    | '/admin/users'
    | '/admin/transactions';
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    label: 'Dashboard',
    href: '/admin',
    icon: 'speedometer-outline',
    iconActive: 'speedometer',
  },
  {
    label: 'Inventory & Barcode',
    href: '/admin/inventory',
    icon: 'cube-outline',
    iconActive: 'cube',
  },
  {
    label: 'Kategori Menu',
    href: '/admin/categories',
    icon: 'pricetags-outline',
    iconActive: 'pricetags',
  },
  {
    label: 'Promo & Voucher',
    href: '/admin/promos',
    icon: 'ticket-outline',
    iconActive: 'ticket',
  },
  {
    label: 'Mutasi & Transfer',
    href: '/admin/stock-logs',
    icon: 'swap-horizontal-outline',
    iconActive: 'swap-horizontal',
  },
  {
    label: 'Cabang & Peta',
    href: '/admin/branches',
    icon: 'map-outline',
    iconActive: 'map',
  },
  {
    label: 'Kelola User',
    href: '/admin/users',
    icon: 'people-outline',
    iconActive: 'people',
  },
  {
    label: 'Laporan Transaksi',
    href: '/admin/transactions',
    icon: 'receipt-outline',
    iconActive: 'receipt',
  },
];

export default function AdminLayout() {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { isAdmin, isLoading, cashierName, cashierEmail, signOut, isSubmitting } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isWide = width >= 768;

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.replace('/');
    }
  }, [isLoading, isAdmin]);

  if (isLoading || !isAdmin) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={COLORS.secondary} />
      </SafeAreaView>
    );
  }

  function isRouteActive(href: AdminNavItem['href']): boolean {
    if (href === '/admin') {
      return pathname === '/admin' || pathname === '/admin/';
    }
    return pathname === href;
  }

  const activeItem =
    ADMIN_NAV_ITEMS.find((item) => isRouteActive(item.href)) ?? ADMIN_NAV_ITEMS[0];

  function handleNavigate(href: AdminNavItem['href']) {
    setDrawerOpen(false);
    if (!isRouteActive(href)) {
      router.replace(href);
    }
  }

  async function handleLogout() {
    setDrawerOpen(false);
    await signOut();
    router.replace('/(auth)/login');
  }

  const renderSidebarContent = () => (
    <View style={styles.sidebarInner}>
      <View style={styles.sidebarBrand}>
        <View style={styles.brandIcon}>
          <Ionicons name="shield-checkmark" size={20} color={COLORS.secondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.brandTitle}>KasirKu</Text>
          <Text style={styles.brandRole}>Panel Admin</Text>
        </View>
        {!isWide && (
          <TouchableOpacity onPress={() => setDrawerOpen(false)} style={styles.closeDrawerBtn}>
            <Ionicons name="close" size={22} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.navScroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.navSectionLabel}>MENU UTAMA</Text>
        {ADMIN_NAV_ITEMS.map((item) => {
          const active = isRouteActive(item.href);
          return (
            <TouchableOpacity
              key={item.href}
              style={[styles.navItem, active && styles.navItemActive]}
              onPress={() => handleNavigate(item.href)}
              activeOpacity={0.75}
            >
              <Ionicons
                name={active ? item.iconActive : item.icon}
                size={19}
                color={active ? COLORS.secondary : COLORS.textSecondary}
              />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.sidebarFooter}>
        <View style={styles.profileBox}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={16} color={COLORS.secondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName} numberOfLines={1}>
              {cashierName}
            </Text>
            {cashierEmail ? (
              <Text style={styles.profileEmail} numberOfLines={1}>
                {cashierEmail}
              </Text>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={styles.logoutBtn}
          disabled={isSubmitting}
          onPress={() => void handleLogout()}
          activeOpacity={0.8}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={COLORS.danger} />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={17} color={COLORS.danger} />
              <Text style={styles.logoutText}>Keluar</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.shell}>
        {/* Persistent Sidebar on Tablet / Web */}
        {isWide && <View style={styles.sidebar}>{renderSidebarContent()}</View>}

        {/* Main Content Area */}
        <View style={styles.main}>
          <View style={styles.topBar}>
            {!isWide && (
              <TouchableOpacity
                style={styles.menuBtn}
                onPress={() => setDrawerOpen(true)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Buka menu sidebar admin"
              >
                <Ionicons name="menu" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            )}
            <Text style={styles.pageTitle}>{activeItem.label}</Text>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>ADMIN</Text>
            </View>
          </View>

          <View style={styles.slotContainer}>
            <Slot />
          </View>
        </View>
      </View>

      {/* Slide-over Sidebar Drawer on Mobile */}
      {!isWide && (
        <Modal
          visible={drawerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setDrawerOpen(false)}
        >
          <View style={styles.drawerOverlay}>
            <SafeAreaView style={styles.drawerPanel} edges={['top', 'bottom', 'left']}>
              {renderSidebarContent()}
            </SafeAreaView>
            <Pressable style={styles.drawerBackdrop} onPress={() => setDrawerOpen(false)} />
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  loadingScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  shell: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 248,
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  sidebarInner: { flex: 1 },
  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.secondaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  brandRole: { fontSize: 11, fontWeight: '700', color: COLORS.secondary },
  closeDrawerBtn: { padding: 4 },
  navScroll: { flex: 1, paddingHorizontal: 12, paddingTop: 14 },
  navSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    marginBottom: 4,
  },
  navItemActive: {
    backgroundColor: COLORS.secondaryLight,
  },
  navLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  navLabelActive: {
    fontWeight: '800',
    color: COLORS.secondary,
  },
  sidebarFooter: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  profileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.secondaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileName: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  profileEmail: { fontSize: 11, color: COLORS.textMuted },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.dangerLight,
  },
  logoutText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
  main: { flex: 1, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuBtn: { padding: 4 },
  pageTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  rolePill: {
    backgroundColor: COLORS.secondaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rolePillText: { fontSize: 10, fontWeight: '800', color: COLORS.secondary },
  slotContainer: { flex: 1 },
  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawerPanel: {
    width: 268,
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
});
