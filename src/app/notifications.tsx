import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type * as Notifications from 'expo-notifications';
import {
  DEFAULT_ANDROID_CHANNEL_ID,
  PushPermissionResult,
  cancelAllScheduledNotifications,
  cancelScheduledNotificationById,
  ensureAndroidNotificationChannel,
  fetchScheduledNotifications,
  getNotificationPermissionStatus,
  registerForPushNotificationsAsync,
  scheduleLocalNotification,
} from '../services/notificationService';
import { notificationStyles } from '../styles/notificationStyles';
import { COLORS } from '../styles/posStyles';

const DELAY_PRESETS = [5, 10, 30];

const TARGET_ROUTE_OPTIONS = [
  { path: '/', label: 'Katalog' },
  { path: '/inventory', label: 'Inventory' },
  { path: '/cart', label: 'Keranjang' },
  { path: '/scanner', label: 'Scanner' },
  { path: '/location', label: 'Lokasi' },
  { path: '/notifications', label: 'Notifikasi' },
];

export default function NotificationsScreen() {
  const [permission, setPermission] = useState<PushPermissionResult | null>(null);
  const [channelReady, setChannelReady] = useState<boolean>(Platform.OS !== 'android');
  const [expoPushToken, setExpoPushToken] = useState<string>('');
  const [tokenFeedback, setTokenFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [isRegistering, setIsRegistering] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('Pengingat Stok KasirKu');
  const [body, setBody] = useState<string>(
    'Periksa ketersediaan menu terlaris sebelum jam ramai dimulai.'
  );
  const [targetRoute, setTargetRoute] = useState<string>('/inventory');
  const [delaySecondsText, setDelaySecondsText] = useState<string>('5');
  const [isScheduling, setIsScheduling] = useState<boolean>(false);
  const [localFeedback, setLocalFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [scheduledList, setScheduledList] = useState<
    Notifications.NotificationRequest[]
  >([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);

  const refreshScheduled = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const items = await fetchScheduledNotifications();
      setScheduledList(items);
    } catch {
      setScheduledList([]);
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      const perm = await getNotificationPermissionStatus();
      if (!active) return;
      setPermission(perm);

      if (Platform.OS === 'android') {
        try {
          const ok = await ensureAndroidNotificationChannel();
          if (active) setChannelReady(ok);
        } catch {
          if (active) setChannelReady(false);
        }
      }

      if (active) {
        await refreshScheduled();
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [refreshScheduled]);

  async function handleRegisterPushToken(): Promise<void> {
    setIsRegistering(true);
    setTokenFeedback(null);
    try {
      const result = await registerForPushNotificationsAsync();
      setChannelReady(Platform.OS !== 'android' || result.channelConfigured);
      const updatedPerm = await getNotificationPermissionStatus();
      setPermission(updatedPerm);

      if (result.ok && result.token) {
        setExpoPushToken(result.token);
        setTokenFeedback({ type: 'success', text: result.message });
      } else {
        setTokenFeedback({ type: 'error', text: result.message });
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat mendaftarkan token notifikasi.';
      setTokenFeedback({ type: 'error', text: message });
    } finally {
      setIsRegistering(false);
    }
  }

  async function handleShareToken(): Promise<void> {
    if (!expoPushToken) return;
    try {
      await Share.share({
        message: expoPushToken,
        title: 'ExponentPushToken KasirKu',
      });
    } catch {
      Alert.alert('Gagal Membagikan', 'Tidak dapat membuka dialog berbagi token.');
    }
  }

  function handleOpenPushTestWithToken(): void {
    if (expoPushToken) {
      router.push({ pathname: '/push-test', params: { token: expoPushToken } });
    } else {
      router.push('/push-test');
    }
  }

  async function handleSendLocal(delaySeconds: number): Promise<void> {
    setLocalFeedback(null);

    if (!title.trim()) {
      setLocalFeedback({ type: 'error', text: 'Judul notifikasi wajib diisi.' });
      return;
    }

    if (!body.trim()) {
      setLocalFeedback({ type: 'error', text: 'Isi pesan notifikasi wajib diisi.' });
      return;
    }

    setIsScheduling(true);
    try {
      const id = await scheduleLocalNotification({
        title,
        body,
        delaySeconds,
        data: {
          screen: targetRoute,
          source: delaySeconds <= 0 ? 'local-instant' : 'local-scheduled',
        },
      });

      const updatedPerm = await getNotificationPermissionStatus();
      setPermission(updatedPerm);

      if (delaySeconds <= 0) {
        setLocalFeedback({
          type: 'success',
          text: `Notifikasi lokal instan dikirim (ID: ${id.slice(0, 8)}...).`,
        });
      } else {
        setLocalFeedback({
          type: 'success',
          text: `Notifikasi dijadwalkan dalam ${delaySeconds} detik (ID: ${id.slice(0, 8)}...).`,
        });
        await refreshScheduled();
      }
    } catch (error) {
      setLocalFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Gagal menjadwalkan notifikasi lokal.',
      });
    } finally {
      setIsScheduling(false);
    }
  }

  function handleScheduleDelayedPress(): void {
    const parsed = parseInt(delaySecondsText.replace(/[^0-9]/g, ''), 10);
    if (!parsed || parsed < 1) {
      setLocalFeedback({
        type: 'error',
        text: 'Masukkan waktu tunda minimal 1 detik.',
      });
      return;
    }
    void handleSendLocal(parsed);
  }

  async function handleCancelOne(identifier: string): Promise<void> {
    await cancelScheduledNotificationById(identifier);
    await refreshScheduled();
  }

  function handleCancelAll(): void {
    Alert.alert(
      'Batalkan Semua Notifikasi',
      'Yakin ingin membatalkan seluruh notifikasi lokal yang sedang terjadwal?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Batalkan Semua',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await cancelAllScheduledNotifications();
              await refreshScheduled();
            })();
          },
        },
      ]
    );
  }

  const permissionLabel = !permission
    ? 'Memeriksa...'
    : permission.status === 'unavailable-web'
      ? 'Web (Tidak Didukung)'
      : permission.granted
        ? 'Diizinkan'
        : permission.canAskAgain
          ? 'Belum Diizinkan'
          : 'Ditolak Permanen';

  const permissionColor = permission?.granted
    ? COLORS.primaryDark
    : permission?.status === 'unavailable-web'
      ? COLORS.textMuted
      : COLORS.danger;

  return (
    <SafeAreaView style={notificationStyles.container} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={notificationStyles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={notificationStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Bagian 1: Pendaftaran Token Push */}
          <View style={notificationStyles.card}>
            <View style={notificationStyles.heroHeader}>
              <View style={notificationStyles.heroIconBox}>
                <Ionicons name="notifications" size={22} color={COLORS.primary} />
              </View>
              <View style={notificationStyles.heroTitleWrapper}>
                <Text style={notificationStyles.heroTitle}>
                  Pendaftaran Token Push
                </Text>
                <Text style={notificationStyles.heroSubtitle}>
                  Izin notifikasi, Android Channel &amp; ExponentPushToken
                </Text>
              </View>
            </View>

            <View style={notificationStyles.statusGrid}>
              <View style={notificationStyles.statusBox}>
                <Text style={notificationStyles.statusLabel}>Izin Notifikasi</Text>
                <Text style={[notificationStyles.statusValue, { color: permissionColor }]}>
                  {permissionLabel}
                </Text>
              </View>
              <View style={notificationStyles.statusBox}>
                <Text style={notificationStyles.statusLabel}>Android Channel</Text>
                <Text style={notificationStyles.statusValue}>
                  {Platform.OS === 'android'
                    ? channelReady
                      ? DEFAULT_ANDROID_CHANNEL_ID
                      : 'Belum Siap'
                    : 'Tidak Perlu (Non-Android)'}
                </Text>
              </View>
            </View>

            {tokenFeedback && (
              <View
                style={[
                  notificationStyles.noticeBox,
                  tokenFeedback.type === 'success' && notificationStyles.noticeBoxSuccess,
                  tokenFeedback.type === 'error' && notificationStyles.noticeBoxError,
                ]}
              >
                <Ionicons
                  name={
                    tokenFeedback.type === 'success'
                      ? 'checkmark-circle'
                      : 'alert-circle'
                  }
                  size={17}
                  color={
                    tokenFeedback.type === 'success'
                      ? COLORS.primaryDark
                      : COLORS.danger
                  }
                />
                <Text
                  style={[
                    notificationStyles.noticeText,
                    tokenFeedback.type === 'error' && { color: COLORS.danger },
                    tokenFeedback.type === 'success' && { color: COLORS.primaryDark },
                  ]}
                >
                  {tokenFeedback.text}
                </Text>
              </View>
            )}

            {expoPushToken ? (
              <View style={notificationStyles.tokenBox}>
                <Text style={notificationStyles.tokenLabel}>EXPONENT PUSH TOKEN</Text>
                <Text style={notificationStyles.tokenText} selectable>
                  {expoPushToken}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                notificationStyles.primaryButton,
                isRegistering && notificationStyles.primaryButtonDisabled,
              ]}
              onPress={() => void handleRegisterPushToken()}
              disabled={isRegistering}
              activeOpacity={0.8}
            >
              {isRegistering ? (
                <>
                  <ActivityIndicator size="small" color={COLORS.textLight} />
                  <Text style={notificationStyles.primaryButtonText}>
                    Mendaftarkan Token...
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons name="key-outline" size={18} color={COLORS.textLight} />
                  <Text style={notificationStyles.primaryButtonText}>
                    {expoPushToken ? 'Perbarui Token Push' : 'Daftarkan & Ambil Token'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View style={notificationStyles.rowActions}>
              {expoPushToken ? (
                <TouchableOpacity
                  style={notificationStyles.secondaryButton}
                  onPress={() => void handleShareToken()}
                  activeOpacity={0.75}
                >
                  <Ionicons name="share-outline" size={16} color={COLORS.textPrimary} />
                  <Text style={notificationStyles.secondaryButtonText}>
                    Bagikan Token
                  </Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={notificationStyles.secondaryButton}
                onPress={handleOpenPushTestWithToken}
                activeOpacity={0.75}
              >
                <Ionicons name="paper-plane-outline" size={16} color={COLORS.secondary} />
                <Text
                  style={[
                    notificationStyles.secondaryButtonText,
                    { color: COLORS.secondary },
                  ]}
                >
                  Uji di Push Test
                </Text>
              </TouchableOpacity>
            </View>

            {permission && !permission.granted && !permission.canAskAgain && Platform.OS !== 'web' && (
              <TouchableOpacity
                style={[notificationStyles.secondaryButton, { marginTop: 8 }]}
                onPress={() => void Linking.openSettings()}
                activeOpacity={0.75}
              >
                <Ionicons name="settings-outline" size={16} color={COLORS.textPrimary} />
                <Text style={notificationStyles.secondaryButtonText}>
                  Buka Pengaturan Perangkat
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Bagian 2: Pemberitahuan Lokal & Terjadwal */}
          <View style={notificationStyles.card}>
            <Text style={notificationStyles.sectionTitle}>
              Pemberitahuan Lokal &amp; Terjadwal
            </Text>
            <Text style={notificationStyles.sectionSubtitle}>
              Kirim notifikasi lokal instan atau jadwalkan dengan jeda waktu dan
              payload rute tujuan.
            </Text>

            <View style={notificationStyles.formGroup}>
              <Text style={notificationStyles.label}>Judul Notifikasi</Text>
              <TextInput
                style={notificationStyles.input}
                placeholder="Contoh: Pengingat Stok KasirKu"
                placeholderTextColor={COLORS.textMuted}
                value={title}
                onChangeText={setTitle}
              />
            </View>

            <View style={notificationStyles.formGroup}>
              <Text style={notificationStyles.label}>Isi Pesan</Text>
              <TextInput
                style={[notificationStyles.input, notificationStyles.inputMultiline]}
                placeholder="Tulis isi pesan notifikasi..."
                placeholderTextColor={COLORS.textMuted}
                value={body}
                onChangeText={setBody}
                multiline
              />
            </View>

            <View style={notificationStyles.formGroup}>
              <Text style={notificationStyles.label}>
                Tujuan Saat Diketuk (Payload data.screen)
              </Text>
              <View style={notificationStyles.chipRow}>
                {TARGET_ROUTE_OPTIONS.map((opt) => {
                  const isActive = targetRoute === opt.path;
                  return (
                    <TouchableOpacity
                      key={opt.path}
                      style={[
                        notificationStyles.chip,
                        isActive && notificationStyles.chipActive,
                      ]}
                      onPress={() => setTargetRoute(opt.path)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          notificationStyles.chipText,
                          isActive && notificationStyles.chipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={notificationStyles.formGroup}>
              <Text style={notificationStyles.label}>Waktu Tunda (Detik)</Text>
              <View style={notificationStyles.delayRow}>
                {DELAY_PRESETS.map((sec) => {
                  const isActive = delaySecondsText === String(sec);
                  return (
                    <TouchableOpacity
                      key={sec}
                      style={[
                        notificationStyles.chip,
                        isActive && notificationStyles.chipActive,
                      ]}
                      onPress={() => setDelaySecondsText(String(sec))}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          notificationStyles.chipText,
                          isActive && notificationStyles.chipTextActive,
                        ]}
                      >
                        {sec} dtk
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TextInput
                  style={[notificationStyles.input, notificationStyles.delayInput]}
                  keyboardType="numeric"
                  placeholder="Detik"
                  placeholderTextColor={COLORS.textMuted}
                  value={delaySecondsText}
                  onChangeText={(text) =>
                    setDelaySecondsText(text.replace(/[^0-9]/g, ''))
                  }
                />
              </View>
            </View>

            {localFeedback && (
              <View
                style={[
                  notificationStyles.noticeBox,
                  localFeedback.type === 'success'
                    ? notificationStyles.noticeBoxSuccess
                    : notificationStyles.noticeBoxError,
                ]}
              >
                <Ionicons
                  name={
                    localFeedback.type === 'success'
                      ? 'checkmark-circle'
                      : 'alert-circle'
                  }
                  size={17}
                  color={
                    localFeedback.type === 'success'
                      ? COLORS.primaryDark
                      : COLORS.danger
                  }
                />
                <Text
                  style={[
                    notificationStyles.noticeText,
                    {
                      color:
                        localFeedback.type === 'success'
                          ? COLORS.primaryDark
                          : COLORS.danger,
                    },
                  ]}
                >
                  {localFeedback.text}
                </Text>
              </View>
            )}

            <View style={notificationStyles.rowActions}>
              <TouchableOpacity
                style={[
                  notificationStyles.primaryButton,
                  { flex: 1 },
                  isScheduling && notificationStyles.primaryButtonDisabled,
                ]}
                onPress={() => void handleSendLocal(0)}
                disabled={isScheduling}
                activeOpacity={0.8}
              >
                <Ionicons name="flash-outline" size={17} color={COLORS.textLight} />
                <Text style={notificationStyles.primaryButtonText}>
                  Kirim Instan
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  notificationStyles.primaryButton,
                  notificationStyles.primaryButtonSecondary,
                  { flex: 1 },
                  isScheduling && notificationStyles.primaryButtonDisabled,
                ]}
                onPress={handleScheduleDelayedPress}
                disabled={isScheduling}
                activeOpacity={0.8}
              >
                <Ionicons name="time-outline" size={17} color={COLORS.textLight} />
                <Text style={notificationStyles.primaryButtonText}>
                  Jadwalkan ({delaySecondsText || '0'}s)
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Bagian 3: Daftar Notifikasi Terjadwal */}
          <View style={[notificationStyles.card, { marginBottom: 0 }]}>
            <View style={notificationStyles.sectionHeaderRow}>
              <Text style={notificationStyles.sectionTitle}>
                Notifikasi Terjadwal ({scheduledList.length})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  style={notificationStyles.inlineLinkBtn}
                  onPress={() => void refreshScheduled()}
                  activeOpacity={0.7}
                >
                  <Ionicons name="refresh" size={15} color={COLORS.secondary} />
                  <Text
                    style={[
                      notificationStyles.inlineLinkText,
                      { color: COLORS.secondary },
                    ]}
                  >
                    Muat Ulang
                  </Text>
                </TouchableOpacity>
                {scheduledList.length > 0 && (
                  <TouchableOpacity
                    style={notificationStyles.inlineLinkBtn}
                    onPress={handleCancelAll}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                    <Text style={notificationStyles.inlineLinkText}>Batal Semua</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {isLoadingList ? (
              <View style={notificationStyles.emptyBox}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={notificationStyles.emptyText}>
                  Memuat daftar notifikasi terjadwal...
                </Text>
              </View>
            ) : scheduledList.length === 0 ? (
              <View style={notificationStyles.emptyBox}>
                <Ionicons
                  name="notifications-off-outline"
                  size={30}
                  color={COLORS.textMuted}
                />
                <Text style={notificationStyles.emptyText}>
                  Belum ada notifikasi lokal yang sedang terjadwal.
                </Text>
              </View>
            ) : (
              scheduledList.map((item) => {
                const routeParam =
                  typeof item.content.data?.screen === 'string'
                    ? item.content.data.screen
                    : '/';
                return (
                  <View
                    key={item.identifier}
                    style={notificationStyles.scheduledItem}
                  >
                    <View style={notificationStyles.scheduledTopRow}>
                      <Text style={notificationStyles.scheduledTitle}>
                        {item.content.title ?? 'Notifikasi Tanpa Judul'}
                      </Text>
                      <TouchableOpacity
                        style={notificationStyles.cancelOneBtn}
                        onPress={() => void handleCancelOne(item.identifier)}
                        activeOpacity={0.75}
                      >
                        <Ionicons name="close" size={13} color={COLORS.danger} />
                        <Text style={notificationStyles.cancelOneBtnText}>
                          Batalkan
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {item.content.body ? (
                      <Text style={notificationStyles.scheduledBody}>
                        {item.content.body}
                      </Text>
                    ) : null}
                    <Text style={notificationStyles.scheduledMeta}>
                      ID: {item.identifier.slice(0, 12)}... · Rute: {routeParam}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
