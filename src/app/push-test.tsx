import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  EXPO_PUSH_SEND_URL,
  EXPO_PUSH_TOOL_URL,
  KASIRKU_REMOTE_PUSH_PRESETS,
  RemotePushPreset,
  RemotePushReceiptResult,
  RemotePushSendResult,
  buildRemotePushPayload,
  checkRemotePushReceipt,
  isValidExpoPushToken,
  parseCustomJsonData,
  sendRemotePushNotification,
} from '../services/remotePushTestService';
import { pushTestStyles } from '../styles/pushTestStyles';
import { COLORS } from '../styles/posStyles';

const MAX_HISTORY_ITEMS = 5;

const EXPO_PUSH_TOOL_STEPS = [
  'Buka aplikasi KasirKu di perangkat fisik menggunakan Expo Go atau Development Build.',
  'Salin ExponentPushToken[...] dari fitur Pendaftaran Token Push.',
  'Buka https://expo.dev/notifications melalui tombol di bawah ini.',
  'Tempel token tujuan, isi judul, isi pesan, dan data JSON (contoh: {"screen": "/inventory", "productId": 3}).',
  'Tekan "Send a Notification" lalu periksa notifikasi yang masuk di perangkat.',
];

export default function RemotePushTestScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const defaultPreset = KASIRKU_REMOTE_PUSH_PRESETS[0];

  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    defaultPreset.id
  );
  const [expoPushToken, setExpoPushToken] = useState<string>(
    typeof params.token === 'string' ? params.token : ''
  );

  useEffect(() => {
    if (typeof params.token === 'string' && params.token.trim().length > 0) {
      setExpoPushToken(params.token.trim());
    }
  }, [params.token]);
  const [title, setTitle] = useState<string>(defaultPreset.title);
  const [body, setBody] = useState<string>(defaultPreset.body);
  const [jsonDataText, setJsonDataText] = useState<string>(
    JSON.stringify(defaultPreset.data, null, 2)
  );
  const [showHttpPreview, setShowHttpPreview] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isCheckingReceipt, setIsCheckingReceipt] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<RemotePushSendResult | null>(
    null
  );
  const [latestReceipt, setLatestReceipt] =
    useState<RemotePushReceiptResult | null>(null);
  const [history, setHistory] = useState<RemotePushSendResult[]>([]);

  const trimmedToken = expoPushToken.trim();
  const hasTokenInput = trimmedToken.length > 0;
  const isTokenValid = hasTokenInput && isValidExpoPushToken(trimmedToken);

  const parsedJson = useMemo(
    () => parseCustomJsonData(jsonDataText),
    [jsonDataText]
  );

  const previewPayload = useMemo(
    () =>
      buildRemotePushPayload({
        to: trimmedToken || 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
        title: title || 'Judul Notifikasi',
        body: body || 'Isi pesan notifikasi',
        data: parsedJson.data,
      }),
    [trimmedToken, title, body, parsedJson.data]
  );

  function handleApplyPreset(preset: RemotePushPreset): void {
    setSelectedPresetId(preset.id);
    setTitle(preset.title);
    setBody(preset.body);
    setJsonDataText(JSON.stringify(preset.data, null, 2));
    setValidationError(null);
  }

  async function handleSendTest(): Promise<void> {
    setValidationError(null);

    if (!isTokenValid) {
      setValidationError(
        'Masukkan ExponentPushToken yang valid, contoh: ExponentPushToken[xxxxxx].'
      );
      return;
    }

    if (!title.trim()) {
      setValidationError('Judul notifikasi wajib diisi.');
      return;
    }

    if (!body.trim()) {
      setValidationError('Isi pesan notifikasi wajib diisi.');
      return;
    }

    if (parsedJson.error) {
      setValidationError(parsedJson.error);
      return;
    }

    const payload = buildRemotePushPayload({
      to: trimmedToken,
      title,
      body,
      data: parsedJson.data,
    });

    setIsSending(true);
    setLatestReceipt(null);
    try {
      const result = await sendRemotePushNotification(payload);
      setLatestResult(result);
      setHistory((prev) => [result, ...prev].slice(0, MAX_HISTORY_ITEMS));
    } finally {
      setIsSending(false);
    }
  }

  async function handleCheckReceipt(): Promise<void> {
    if (!latestResult?.ticketId || isCheckingReceipt) {
      return;
    }

    setIsCheckingReceipt(true);
    try {
      const receipt = await checkRemotePushReceipt(latestResult.ticketId);
      setLatestReceipt(receipt);
    } finally {
      setIsCheckingReceipt(false);
    }
  }

  async function handleOpenPushTool(): Promise<void> {
    try {
      await Linking.openURL(EXPO_PUSH_TOOL_URL);
    } catch {
      setValidationError(
        `Tidak dapat membuka browser. Silakan kunjungi ${EXPO_PUSH_TOOL_URL} secara manual.`
      );
    }
  }

  return (
    <SafeAreaView style={pushTestStyles.container} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={pushTestStyles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={pushTestStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Hero / Penjelasan Ruang Lingkup */}
          <View style={pushTestStyles.card}>
            <View style={pushTestStyles.heroHeader}>
              <View style={pushTestStyles.heroIconBox}>
                <Ionicons name="paper-plane" size={22} color={COLORS.secondary} />
              </View>
              <View style={pushTestStyles.heroTitleWrapper}>
                <Text style={pushTestStyles.heroTitle}>
                  Pengujian Push Jarak Jauh
                </Text>
                <Text style={pushTestStyles.heroSubtitle}>
                  Simulasi HTTP POST ke Expo Push Service (Modul 6)
                </Text>
              </View>
            </View>

            <View style={pushTestStyles.infoNotice}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={COLORS.secondary}
              />
              <Text style={pushTestStyles.infoNoticeText}>
                Halaman ini mensimulasikan pengiriman notifikasi jarak jauh dari
                backend ke endpoint Expo Push API. Tempel{' '}
                <Text style={{ fontWeight: '700', color: COLORS.textPrimary }}>
                  ExponentPushToken[...]
                </Text>{' '}
                yang diperoleh dari layar pendaftaran token di perangkat fisik.
              </Text>
            </View>
          </View>

          {/* Preset Skenario Uji KasirKu */}
          <View style={pushTestStyles.card}>
            <Text style={pushTestStyles.sectionTitle}>
              Preset Skenario Uji KasirKu
            </Text>
            <Text style={pushTestStyles.sectionHint}>
              Pilih skenario untuk mengisi judul, isi pesan, dan payload JSON
              secara otomatis.
            </Text>

            <View style={pushTestStyles.presetRow}>
              {KASIRKU_REMOTE_PUSH_PRESETS.map((preset) => {
                const isActive = selectedPresetId === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    style={[
                      pushTestStyles.presetChip,
                      isActive && pushTestStyles.presetChipActive,
                    ]}
                    onPress={() => handleApplyPreset(preset)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Gunakan preset ${preset.label}`}
                  >
                    <Ionicons
                      name={
                        preset.id === 'promo-minuman'
                          ? 'pricetag-outline'
                          : preset.id === 'stok-menipis'
                            ? 'cube-outline'
                            : 'receipt-outline'
                      }
                      size={14}
                      color={isActive ? COLORS.secondary : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        pushTestStyles.presetChipText,
                        isActive && pushTestStyles.presetChipTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Form Pengujian Push Jarak Jauh */}
          <View style={pushTestStyles.card}>
            <Text style={[pushTestStyles.sectionTitle, { marginBottom: 12 }]}>
              Form Payload Pengujian
            </Text>

            {/* Token Input */}
            <View style={pushTestStyles.formGroup}>
              <View style={pushTestStyles.labelRow}>
                <Text style={pushTestStyles.label}>ExponentPushToken Tujuan</Text>
                {hasTokenInput && (
                  <View
                    style={[
                      pushTestStyles.badge,
                      isTokenValid
                        ? pushTestStyles.badgeSuccess
                        : pushTestStyles.badgeError,
                    ]}
                  >
                    <Ionicons
                      name={isTokenValid ? 'checkmark-circle' : 'alert-circle'}
                      size={12}
                      color={isTokenValid ? COLORS.primaryDark : COLORS.danger}
                    />
                    <Text
                      style={[
                        pushTestStyles.badgeText,
                        isTokenValid
                          ? pushTestStyles.badgeTextSuccess
                          : pushTestStyles.badgeTextError,
                      ]}
                    >
                      {isTokenValid ? 'Format Valid' : 'Format Token Belum Sesuai'}
                    </Text>
                  </View>
                )}
              </View>

              <View
                style={[
                  pushTestStyles.inputRow,
                  hasTokenInput &&
                    (isTokenValid
                      ? pushTestStyles.inputRowValid
                      : pushTestStyles.inputRowError),
                ]}
              >
                <TextInput
                  style={[pushTestStyles.input, pushTestStyles.inputMonospace]}
                  placeholder="ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"
                  placeholderTextColor={COLORS.textMuted}
                  value={expoPushToken}
                  onChangeText={(text) => {
                    setExpoPushToken(text);
                    if (validationError) setValidationError(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {hasTokenInput && (
                  <TouchableOpacity
                    style={pushTestStyles.clearIconBtn}
                    onPress={() => setExpoPushToken('')}
                    accessibilityLabel="Hapus token"
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Title Input */}
            <View style={pushTestStyles.formGroup}>
              <Text style={[pushTestStyles.label, { marginBottom: 6 }]}>
                Judul Notifikasi (title)
              </Text>
              <TextInput
                style={pushTestStyles.inputStandalone}
                placeholder="Contoh: Promo Minuman KasirKu!"
                placeholderTextColor={COLORS.textMuted}
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  setSelectedPresetId(null);
                  if (validationError) setValidationError(null);
                }}
              />
            </View>

            {/* Body Input */}
            <View style={pushTestStyles.formGroup}>
              <Text style={[pushTestStyles.label, { marginBottom: 6 }]}>
                Isi Pesan (body)
              </Text>
              <TextInput
                style={[
                  pushTestStyles.inputStandalone,
                  pushTestStyles.inputMultiline,
                ]}
                placeholder="Tulis isi pesan notifikasi jarak jauh..."
                placeholderTextColor={COLORS.textMuted}
                value={body}
                onChangeText={(text) => {
                  setBody(text);
                  setSelectedPresetId(null);
                  if (validationError) setValidationError(null);
                }}
                multiline
              />
            </View>

            {/* JSON Data Input */}
            <View style={[pushTestStyles.formGroup, { marginBottom: 0 }]}>
              <View style={pushTestStyles.labelRow}>
                <Text style={pushTestStyles.label}>Data Payload (JSON)</Text>
                <View
                  style={[
                    pushTestStyles.badge,
                    parsedJson.error
                      ? pushTestStyles.badgeError
                      : pushTestStyles.badgeSuccess,
                  ]}
                >
                  <Text
                    style={[
                      pushTestStyles.badgeText,
                      parsedJson.error
                        ? pushTestStyles.badgeTextError
                        : pushTestStyles.badgeTextSuccess,
                    ]}
                  >
                    {parsedJson.error ? 'JSON Tidak Valid' : 'JSON Valid'}
                  </Text>
                </View>
              </View>

              <TextInput
                style={[
                  pushTestStyles.inputStandalone,
                  pushTestStyles.inputMultiline,
                  pushTestStyles.inputMonospace,
                  { minHeight: 92 },
                  parsedJson.error && pushTestStyles.inputRowError,
                ]}
                placeholder='{"screen": "/inventory", "productId": 3}'
                placeholderTextColor={COLORS.textMuted}
                value={jsonDataText}
                onChangeText={(text) => {
                  setJsonDataText(text);
                  setSelectedPresetId(null);
                  if (validationError) setValidationError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                multiline
              />

              {parsedJson.error && (
                <Text style={pushTestStyles.helperError}>{parsedJson.error}</Text>
              )}
            </View>
          </View>

          {/* Pratinjau Muatan HTTP POST */}
          <View style={pushTestStyles.card}>
            <View style={[pushTestStyles.sectionHeaderRow, { marginBottom: showHttpPreview ? 10 : 0 }]}>
              <Text style={pushTestStyles.sectionTitle}>
                Pratinjau Muatan HTTP POST
              </Text>
              <TouchableOpacity
                style={pushTestStyles.toggleLink}
                onPress={() => setShowHttpPreview((prev) => !prev)}
                activeOpacity={0.7}
              >
                <Text style={pushTestStyles.toggleLinkText}>
                  {showHttpPreview ? 'Sembunyikan' : 'Tampilkan'}
                </Text>
                <Ionicons
                  name={showHttpPreview ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={COLORS.secondary}
                />
              </TouchableOpacity>
            </View>

            {showHttpPreview && (
              <View style={pushTestStyles.codeBlock}>
                <Text style={pushTestStyles.codeMethodLine}>
                  POST {EXPO_PUSH_SEND_URL}
                </Text>
                <Text style={pushTestStyles.codeBody} selectable>
                  {JSON.stringify(previewPayload, null, 2)}
                </Text>
              </View>
            )}
          </View>

          {validationError && (
            <View
              style={[
                pushTestStyles.infoNotice,
                {
                  backgroundColor: COLORS.dangerLight,
                  borderColor: '#FCA5A5',
                  marginBottom: 14,
                },
              ]}
            >
              <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
              <Text
                style={[
                  pushTestStyles.infoNoticeText,
                  { color: COLORS.danger, fontWeight: '600' },
                ]}
              >
                {validationError}
              </Text>
            </View>
          )}

          {/* Tombol Kirim */}
          <TouchableOpacity
            style={[
              pushTestStyles.primaryButton,
              isSending && pushTestStyles.primaryButtonDisabled,
            ]}
            onPress={() => void handleSendTest()}
            disabled={isSending}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Kirim Push Jarak Jauh"
          >
            {isSending ? (
              <>
                <ActivityIndicator size="small" color={COLORS.textLight} />
                <Text style={pushTestStyles.primaryButtonText}>
                  Mengirim ke Expo Push Server...
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="send" size={18} color={COLORS.textLight} />
                <Text style={pushTestStyles.primaryButtonText}>
                  Kirim Push Jarak Jauh
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* Hasil Pengujian & Receipt */}
          {latestResult && (
            <View style={pushTestStyles.card}>
              <View style={pushTestStyles.sectionHeaderRow}>
                <Text style={pushTestStyles.sectionTitle}>
                  Hasil Pengujian Terakhir
                </Text>
                <View
                  style={[
                    pushTestStyles.badge,
                    latestResult.ok
                      ? pushTestStyles.badgeSuccess
                      : pushTestStyles.badgeError,
                  ]}
                >
                  <Ionicons
                    name={latestResult.ok ? 'checkmark-circle' : 'close-circle'}
                    size={12}
                    color={latestResult.ok ? COLORS.primaryDark : COLORS.danger}
                  />
                  <Text
                    style={[
                      pushTestStyles.badgeText,
                      latestResult.ok
                        ? pushTestStyles.badgeTextSuccess
                        : pushTestStyles.badgeTextError,
                    ]}
                  >
                    {latestResult.ok
                      ? 'Terkirim ke Expo Push Server'
                      : 'Gagal'}
                  </Text>
                </View>
              </View>

              <View style={pushTestStyles.metricRow}>
                <Text style={pushTestStyles.metricLabel}>
                  HTTP Status · Waktu Kirim
                </Text>
                <Text style={pushTestStyles.metricValue}>
                  {latestResult.httpStatus || 'NETWORK_ERROR'} · {latestResult.sentAt}
                </Text>
              </View>

              {latestResult.ticketId && (
                <View style={pushTestStyles.metricRow}>
                  <Text style={pushTestStyles.metricLabel}>Ticket ID</Text>
                  <Text style={pushTestStyles.metricValue} selectable>
                    {latestResult.ticketId}
                  </Text>
                </View>
              )}

              {latestResult.errorCode && (
                <View style={pushTestStyles.metricRow}>
                  <Text style={pushTestStyles.metricLabel}>Kode Error</Text>
                  <Text
                    style={[
                      pushTestStyles.metricValue,
                      { color: COLORS.danger },
                    ]}
                  >
                    {latestResult.errorCode}
                  </Text>
                </View>
              )}

              <Text style={pushTestStyles.resultMessage}>
                {latestResult.message}
              </Text>

              {latestResult.ticketId && (
                <>
                  <TouchableOpacity
                    style={pushTestStyles.secondaryButton}
                    onPress={() => void handleCheckReceipt()}
                    disabled={isCheckingReceipt}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Cek Receipt Pengiriman FCM atau APNs"
                  >
                    {isCheckingReceipt ? (
                      <ActivityIndicator size="small" color={COLORS.textPrimary} />
                    ) : (
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={16}
                        color={COLORS.textPrimary}
                      />
                    )}
                    <Text style={pushTestStyles.secondaryButtonText}>
                      {isCheckingReceipt
                        ? 'Memeriksa Receipt...'
                        : 'Cek Receipt Pengiriman (FCM/APNs)'}
                    </Text>
                  </TouchableOpacity>

                  {latestReceipt && (
                    <View style={pushTestStyles.receiptBox}>
                      <View style={pushTestStyles.receiptHeader}>
                        <Text style={pushTestStyles.receiptTitle}>
                          Status Receipt ({latestReceipt.checkedAt})
                        </Text>
                        <View
                          style={[
                            pushTestStyles.badge,
                            latestReceipt.deliveryStatus === 'ok'
                              ? pushTestStyles.badgeSuccess
                              : latestReceipt.deliveryStatus === 'pending'
                                ? pushTestStyles.badgeWarning
                                : pushTestStyles.badgeError,
                          ]}
                        >
                          <Text
                            style={[
                              pushTestStyles.badgeText,
                              latestReceipt.deliveryStatus === 'ok'
                                ? pushTestStyles.badgeTextSuccess
                                : latestReceipt.deliveryStatus === 'pending'
                                  ? pushTestStyles.badgeTextWarning
                                  : pushTestStyles.badgeTextError,
                            ]}
                          >
                            {latestReceipt.deliveryStatus.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={pushTestStyles.historyMeta}>
                        {latestReceipt.message}
                        {latestReceipt.errorCode
                          ? ` (${latestReceipt.errorCode})`
                          : ''}
                      </Text>
                    </View>
                  )}
                </>
              )}
            </View>
          )}

          {/* Riwayat Uji Ringkas */}
          {history.length > 0 && (
            <View style={pushTestStyles.card}>
              <View style={pushTestStyles.sectionHeaderRow}>
                <Text style={pushTestStyles.sectionTitle}>
                  Riwayat Uji ({history.length})
                </Text>
                <TouchableOpacity
                  style={pushTestStyles.toggleLink}
                  onPress={() => setHistory([])}
                  activeOpacity={0.7}
                >
                  <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                  <Text
                    style={[
                      pushTestStyles.toggleLinkText,
                      { color: COLORS.danger },
                    ]}
                  >
                    Hapus Riwayat
                  </Text>
                </TouchableOpacity>
              </View>

              {history.map((item, idx) => (
                <View
                  key={`${item.sentAt}-${item.ticketId ?? idx}-${idx}`}
                  style={[
                    pushTestStyles.historyItem,
                    idx === history.length - 1 && pushTestStyles.historyItemLast,
                  ]}
                >
                  <View style={pushTestStyles.historyTopRow}>
                    <Text style={pushTestStyles.historyTitle} numberOfLines={1}>
                      {item.payload.title}
                    </Text>
                    <View
                      style={[
                        pushTestStyles.badge,
                        item.ok
                          ? pushTestStyles.badgeSuccess
                          : pushTestStyles.badgeError,
                      ]}
                    >
                      <Text
                        style={[
                          pushTestStyles.badgeText,
                          item.ok
                            ? pushTestStyles.badgeTextSuccess
                            : pushTestStyles.badgeTextError,
                        ]}
                      >
                        {item.statusLabel.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={pushTestStyles.historyMeta}>
                    {item.sentAt} · HTTP {item.httpStatus || 'ERR'}
                    {item.ticketId ? ` · ID: ${item.ticketId}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Panduan Uji via Expo Push Tool (Web) */}
          <View style={[pushTestStyles.card, { marginBottom: 0 }]}>
            <Text style={[pushTestStyles.sectionTitle, { marginBottom: 10 }]}>
              Panduan Uji via Expo Push Tool (Web)
            </Text>

            {EXPO_PUSH_TOOL_STEPS.map((stepText, idx) => (
              <View key={stepText} style={pushTestStyles.guideStepRow}>
                <View style={pushTestStyles.guideStepNumber}>
                  <Text style={pushTestStyles.guideStepNumberText}>
                    {idx + 1}
                  </Text>
                </View>
                <Text style={pushTestStyles.guideStepText}>{stepText}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={pushTestStyles.secondaryButton}
              onPress={() => void handleOpenPushTool()}
              activeOpacity={0.75}
              accessibilityRole="link"
              accessibilityLabel="Buka expo.dev/notifications"
            >
              <Ionicons
                name="open-outline"
                size={16}
                color={COLORS.secondary}
              />
              <Text
                style={[
                  pushTestStyles.secondaryButtonText,
                  { color: COLORS.secondary },
                ]}
              >
                Buka expo.dev/notifications
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
