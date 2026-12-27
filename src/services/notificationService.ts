import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { LowStockAlertItem, Transaction, UserRole } from '../types/cashier';
import { formatCurrency } from '../utils/cashierUtils';
import { upsertPushTokenInDb } from './supabaseDataService';

export const DEFAULT_ANDROID_CHANNEL_ID = 'kasirku-operational';
const DAILY_CLOSING_TAG = 'daily-closing-reminder';

export interface InAppNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

type InAppBannerListener = (payload: InAppNotificationPayload) => void;
let inAppBannerListener: InAppBannerListener | null = null;

export function setInAppBannerListener(listener: InAppBannerListener | null): void {
  inAppBannerListener = listener;
}

function emitInAppBanner(payload: InAppNotificationPayload): void {
  if (inAppBannerListener) {
    inAppBannerListener(payload);
  }
}

export async function ensureAndroidNotificationChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_ANDROID_CHANNEL_ID, {
      name: 'Notifikasi Operasional KasirKu',
      description: 'Peringatan stok menipis, konfirmasi transaksi, dan pengingat tutup kasir.',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#059669',
      sound: 'default',
    });
    return true;
  } catch (err) {
    console.warn('[Notification] setNotificationChannelAsync skipped:', err);
    return false;
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }

  if (!current.canAskAgain) {
    return false;
  }

  const requested = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return requested.granted;
}

function getExpoProjectId(): string | undefined {
  const extraProjectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof extraProjectId === 'string' && extraProjectId.trim().length > 0) {
    return extraProjectId.trim();
  }

  const easProjectId = Constants.easConfig?.projectId;
  if (typeof easProjectId === 'string' && easProjectId.trim().length > 0) {
    return easProjectId.trim();
  }

  return undefined;
}

/**
 * Mendaftarkan Expo Push Token secara otomatis di background dan menyimpannya
 * ke tabel `public.push_tokens` di Supabase untuk kebutuhan operasional.
 */
export async function syncPushTokenInBackground(params: {
  userId: string;
  role: UserRole;
  branchId: number | null;
}): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await ensureAndroidNotificationChannel();
    const granted = await ensureNotificationPermission();
    if (!granted) {
      return;
    }

    const projectId = getExpoProjectId();
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    if (tokenResponse.data) {
      await upsertPushTokenInDb({
        userId: params.userId,
        expoPushToken: tokenResponse.data,
        role: params.role,
        branchId: params.branchId,
        platform: Platform.OS,
      });
    }
  } catch {
    // Silent fallback untuk emulator / environment tanpa projectId
  }
}

/**
 * Notifikasi lokal instan setelah transaksi berhasil disimpan.
 */
export async function notifyTransactionCompleted(
  transaction: Transaction
): Promise<void> {
  const title = `Transaksi Berhasil (${transaction.invoiceNumber})`;
  const body = `${formatCurrency(transaction.total)} · ${transaction.paymentMethod}${
    transaction.branchName ? ` · ${transaction.branchName}` : ''
  }`;
  const data = {
    screen: '/receipt',
    orderId: transaction.invoiceNumber,
  };

  if (Platform.OS === 'web') {
    emitInAppBanner({ title, body, data });
    return;
  }

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      console.warn('[Notification] Permission not granted:', title);
      emitInAppBanner({ title, body, data });
      return;
    }
    const channelReady = await ensureAndroidNotificationChannel();

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data,
      },
      trigger:
        Platform.OS === 'android' && channelReady
          ? {
              type: SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 1,
              repeats: false,
              channelId: DEFAULT_ANDROID_CHANNEL_ID,
            }
          : null,
    });
  } catch (err) {
    console.warn('[Notification] scheduleNotificationAsync failed:', title, err);
    emitInAppBanner({ title, body, data });
  }
}

/**
 * Notifikasi lokal peringatan stok menipis (<= 10) setelah transaksi / penyesuaian stok.
 */
export async function notifyLowStock(
  items: LowStockAlertItem[],
  branchName?: string,
  isAdmin?: boolean
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const first = items[0];
  const extraCount = items.length - 1;
  const branchLabel = branchName ? ` di ${branchName}` : '';
  const title = 'Peringatan Stok Menipis';
  const body =
    extraCount > 0
      ? `${first.name} (sisa ${first.stock}) dan ${extraCount} menu lainnya hampir habis${branchLabel}.`
      : `Stok ${first.name} tersisa ${first.stock}${branchLabel}. Segera lakukan restok.`;
  const data = {
    screen: isAdmin ? '/inventory' : '/',
    productId: first.productId,
  };

  if (Platform.OS === 'web') {
    emitInAppBanner({ title, body, data });
    return;
  }

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      console.warn('[Notification] Permission not granted:', title);
      emitInAppBanner({ title, body, data });
      return;
    }
    const channelReady = await ensureAndroidNotificationChannel();

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data,
      },
      trigger:
        Platform.OS === 'android' && channelReady
          ? {
              type: SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 1,
              repeats: false,
              channelId: DEFAULT_ANDROID_CHANNEL_ID,
            }
          : null,
    });
  } catch (err) {
    console.warn('[Notification] scheduleNotificationAsync failed:', title, err);
    emitInAppBanner({ title, body, data });
  }
}

/**
 * Menjadwalkan pengingat tutup kasir harian (21:00 waktu lokal) tanpa duplikasi.
 */
export async function ensureDailyClosingReminder(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      return;
    }
    const channelReady = await ensureAndroidNotificationChannel();

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const alreadyScheduled = scheduled.some(
      (req) => req.content.data?.tag === DAILY_CLOSING_TAG
    );

    if (alreadyScheduled) {
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Pengingat Tutup Kasir',
        body: 'Jangan lupa cek ringkasan omzet dan riwayat transaksi hari ini sebelum menutup operasional.',
        sound: 'default',
        data: {
          tag: DAILY_CLOSING_TAG,
          screen: '/transactions',
        },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DAILY,
        hour: 21,
        minute: 0,
        ...(Platform.OS === 'android' && channelReady
          ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
          : {}),
      },
    });
  } catch {
    // Non-blocking
  }
}
