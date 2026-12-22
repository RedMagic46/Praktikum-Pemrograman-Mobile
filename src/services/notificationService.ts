import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';

export const DEFAULT_ANDROID_CHANNEL_ID = 'kasirku-default';

export interface PushPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

export interface PushTokenRegistrationResult {
  ok: boolean;
  token?: string;
  projectId?: string;
  channelConfigured: boolean;
  message: string;
}

export interface ScheduleLocalNotificationInput {
  title: string;
  body: string;
  delaySeconds: number;
  data?: Record<string, unknown>;
}

export async function ensureAndroidNotificationChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_ANDROID_CHANNEL_ID, {
      name: 'Notifikasi KasirKu',
      description: 'Saluran utama untuk pengingat lokal dan push notification KasirKu.',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#059669',
    });
    return true;
  } catch (firstError) {
    console.warn(
      'Pengaturan channel notifikasi lengkap gagal, mencoba konfigurasi minimal:',
      firstError
    );
    try {
      await Notifications.setNotificationChannelAsync(DEFAULT_ANDROID_CHANNEL_ID, {
        name: 'Notifikasi KasirKu',
        importance: AndroidImportance.MAX,
      });
      return true;
    } catch (fallbackError) {
      console.warn(
        'Gagal membuat channel notifikasi Android (kemungkinan keterbatasan versi Expo Go):',
        fallbackError
      );
      return false;
    }
  }
}

export async function getNotificationPermissionStatus(): Promise<PushPermissionResult> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      canAskAgain: false,
      status: 'unavailable-web',
    };
  }

  const settings = await Notifications.getPermissionsAsync();
  return {
    granted: settings.granted,
    canAskAgain: settings.canAskAgain,
    status: settings.status,
  };
}

export async function requestNotificationPermission(): Promise<PushPermissionResult> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      canAskAgain: false,
      status: 'unavailable-web',
    };
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return {
      granted: true,
      canAskAgain: current.canAskAgain,
      status: current.status,
    };
  }

  const requested = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return {
    granted: requested.granted,
    canAskAgain: requested.canAskAgain,
    status: requested.status,
  };
}

export function getExpoProjectId(): string | undefined {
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

export async function registerForPushNotificationsAsync(): Promise<PushTokenRegistrationResult> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      channelConfigured: false,
      message:
        'Pendaftaran ExponentPushToken tidak didukung di browser web. Gunakan perangkat fisik Android/iOS melalui Expo Go atau Development Build.',
    };
  }

  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    return {
      ok: false,
      channelConfigured: Platform.OS !== 'android',
      message: permission.canAskAgain
        ? 'Izin notifikasi belum diberikan. Silakan izinkan notifikasi agar perangkat dapat menerima push notification.'
        : 'Izin notifikasi ditolak permanen. Aktifkan izin melalui Pengaturan perangkat.',
    };
  }

  const channelConfigured = await ensureAndroidNotificationChannel();

  const projectId = getExpoProjectId();

  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    return {
      ok: true,
      token: tokenResponse.data,
      projectId,
      channelConfigured,
      message: 'ExponentPushToken berhasil diperoleh dari layanan Expo Push.',
    };
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Gagal mengambil Expo Push Token.';

    const hints: string[] = [];
    if (!projectId) {
      hints.push('EAS projectId belum dikonfigurasi di app.json (extra.eas.projectId).');
    }
    if (Platform.OS === 'android') {
      hints.push(
        'Pada Expo Go Android (SDK 53+), remote push token dibatasi dan memerlukan Development Build dengan konfigurasi FCM.'
      );
    }

    const hintText = hints.length > 0 ? ` ${hints.join(' ')}` : '';

    return {
      ok: false,
      projectId,
      channelConfigured,
      message: `${detail}${hintText}`,
    };
  }
}

export async function scheduleLocalNotification(
  input: ScheduleLocalNotificationInput
): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error(
      'Penjadwalan notifikasi lokal tidak didukung di browser web. Uji fitur ini di perangkat Android atau iOS.'
    );
  }

  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    throw new Error(
      permission.canAskAgain
        ? 'Izin notifikasi diperlukan sebelum menjadwalkan notifikasi lokal.'
        : 'Izin notifikasi ditolak permanen. Aktifkan melalui Pengaturan perangkat.'
    );
  }

  await ensureAndroidNotificationChannel();

  const cleanDelay = Math.max(0, Math.floor(input.delaySeconds));
  const trigger: Notifications.NotificationTriggerInput =
    cleanDelay <= 0
      ? null
      : {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: cleanDelay,
          repeats: false,
          ...(Platform.OS === 'android'
            ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
            : {}),
        };

  return Notifications.scheduleNotificationAsync({
    content: {
      title: input.title.trim(),
      body: input.body.trim(),
      sound: 'default',
      data: input.data ?? {},
    },
    trigger,
  });
}

export async function fetchScheduledNotifications(): Promise<
  Notifications.NotificationRequest[]
> {
  if (Platform.OS === 'web') {
    return [];
  }

  return Notifications.getAllScheduledNotificationsAsync();
}

export async function cancelScheduledNotificationById(
  identifier: string
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  await Notifications.cancelScheduledNotificationAsync(identifier);
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  await Notifications.cancelAllScheduledNotificationsAsync();
}
