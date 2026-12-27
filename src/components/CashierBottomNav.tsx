import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../styles/posStyles';

interface NavItem {
  label: string;
  href: '/' | '/scanner' | '/transactions' | '/location';
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}

const CASHIER_NAV_ITEMS: NavItem[] = [
  {
    label: 'Katalog',
    href: '/',
    icon: 'grid-outline',
    iconActive: 'grid',
  },
  {
    label: 'Scan',
    href: '/scanner',
    icon: 'barcode-outline',
    iconActive: 'barcode',
  },
  {
    label: 'Riwayat',
    href: '/transactions',
    icon: 'receipt-outline',
    iconActive: 'receipt',
  },
  {
    label: 'Cabang',
    href: '/location',
    icon: 'map-outline',
    iconActive: 'map',
  },
];

export const CASHIER_NAV_HEIGHT = 64;

export function CashierBottomNav() {
  const { isAdmin } = useAuth();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  // Jangan tampilkan navbar kasir saat berada di Panel Admin
  if (isAdmin) {
    return null;
  }

  function isActive(href: NavItem['href']): boolean {
    if (href === '/') {
      return pathname === '/' || pathname === '/index';
    }
    return pathname === href;
  }

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(insets.bottom, 8), height: CASHIER_NAV_HEIGHT + Math.max(insets.bottom, 8) },
      ]}
    >
      {CASHIER_NAV_ITEMS.map((item) => {
        const active = isActive(item.href);
        return (
          <TouchableOpacity
            key={item.href}
            style={styles.tab}
            activeOpacity={0.75}
            onPress={() => {
              if (!active) {
                router.replace(item.href);
              }
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
          >
            <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
              <Ionicons
                name={active ? item.iconActive : item.icon}
                size={21}
                color={active ? COLORS.primaryDark : COLORS.textMuted}
              />
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
  },
  iconWrapActive: {
    backgroundColor: COLORS.primaryMuted,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  labelActive: {
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
});
