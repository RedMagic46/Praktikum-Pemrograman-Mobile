import React, { useEffect } from 'react';
import { TouchableOpacity, View, ActivityIndicator, Text } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CashierProvider } from '../context/CashierContext';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { NotificationReceiverProvider } from '../context/NotificationReceiverContext';
import { NotificationBanner } from '../components/NotificationBanner';
import { COLORS } from '../styles/posStyles';

function RootNavigationLayout() {
  const { session, user, isAdmin, isLoading } = useAuth();
  const segments = useSegments();

  // Guard routing otomatis
  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const isAuthenticated = Boolean(session || user);

    if (!isAuthenticated && !inAuthGroup) {
      // Belum terautentikasi -> paksa ke halaman login
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      // Admin diarahkan ke Dashboard Admin, Kasir ke Katalog Kasir
      router.replace(isAdmin ? '/admin' : '/');
    }
  }, [session, user, isAdmin, segments, isLoading]);

  const handleBackNavigation = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAdmin ? '/admin' : '/');
    }
  };

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: COLORS.background,
        }}
      >
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text
          style={{
            marginTop: 14,
            fontSize: 14,
            fontWeight: '600',
            color: COLORS.textSecondary,
          }}
        >
          Memeriksa sesi kasir...
        </Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: COLORS.surface,
          },
          headerTintColor: COLORS.textPrimary,
          headerTitleStyle: {
            fontWeight: '800',
            fontSize: 17,
          },
          headerShadowVisible: false,
          contentStyle: {
            backgroundColor: COLORS.background,
          },
        }}
      >
        <Stack.Screen
          name="(auth)"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="admin"
          options={{
            title: 'Dashboard Admin',
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="index"
          options={{
            title: 'Katalog Menu',
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="cart"
          options={{
            title: 'Kasir & Pembayaran',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="inventory"
          options={{
            title: 'Kelola Inventory Menu',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="location"
          options={{
            title: 'Peta & Cabang',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="scanner"
          options={{
            title: 'Scan Barcode',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="users"
          options={{
            title: 'Kelola User',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="transactions"
          options={{
            title: 'Riwayat Transaksi',
            headerBackTitle: 'Katalog',
            headerLeft: () => (
              <TouchableOpacity
                onPress={handleBackNavigation}
                style={{ marginRight: 12, padding: 4 }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            ),
          }}
        />

        <Stack.Screen
          name="receipt"
          options={{
            title: 'Struk Transaksi',
            headerBackVisible: false,
          }}
        />
      </Stack>
      <NotificationBanner />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CashierProvider>
          <NotificationReceiverProvider>
            <RootNavigationLayout />
          </NotificationReceiverProvider>
        </CashierProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}