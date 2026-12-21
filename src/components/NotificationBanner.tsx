import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSegments } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useNotificationReceiver } from '../context/NotificationReceiverContext';
import { getRouteDisplayLabel } from '../utils/notificationRouting';
import { COLORS } from '../styles/posStyles';
//notif
const AUTO_DISMISS_MS = 7000;

export function NotificationBanner() {
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const { session, user, cashierEmail } = useAuth();
  const { activeBanner, dismissBanner, openBannerTarget } =
    useNotificationReceiver();

  const isAuthenticated = Boolean(session || user || cashierEmail);
  const inAuthGroup = segments[0] === '(auth)';

  useEffect(() => {
    if (!activeBanner) return;
    const timer = setTimeout(() => {
      dismissBanner();
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [activeBanner, dismissBanner]);

  if (!activeBanner || !isAuthenticated || inAuthGroup) {
    return null;
  }

  const routeLabel = getRouteDisplayLabel(activeBanner.target.pathname);
  const metadataEntries = Object.entries(activeBanner.target.metadata);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { top: Math.max(insets.top + 8, 16) }]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={openBannerTarget}
        style={styles.card}
      >
        <View style={styles.iconBadge}>
          <Ionicons name="notifications" size={20} color={COLORS.primary} />
        </View>

        <View style={styles.content}>
          <View style={styles.metaRow}>
            <View style={styles.lifecyclePill}>
              <Text style={styles.lifecycleText}>NOTIFIKASI MASUK</Text>
            </View>
            <View style={styles.routePill}>
              <Text style={styles.routeText} numberOfLines={1}>
                → {routeLabel}
              </Text>
            </View>
          </View>

          <Text style={styles.title} numberOfLines={1}>
            {activeBanner.title}
          </Text>

          {activeBanner.body ? (
            <Text style={styles.body} numberOfLines={2}>
              {activeBanner.body}
            </Text>
          ) : null}

          {metadataEntries.length > 0 ? (
            <View style={styles.payloadRow}>
              {metadataEntries.slice(0, 3).map(([key, value]) => (
                <View key={key} style={styles.payloadChip}>
                  <Text style={styles.payloadChipText} numberOfLines={1}>
                    {key}: {value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <Text style={styles.tapHint}>Ketuk untuk buka {routeLabel}</Text>
        </View>

        <TouchableOpacity
          onPress={dismissBanner}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.closeButton}
          accessibilityLabel="Tutup notifikasi"
        >
          <Ionicons name="close" size={18} color={COLORS.textSecondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    ...(COLORS.floatingShadow ?? {}),
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  content: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  lifecyclePill: {
    backgroundColor: COLORS.primaryMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lifecycleText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryDark,
    letterSpacing: 0.4,
  },
  routePill: {
    backgroundColor: COLORS.secondaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 150,
  },
  routeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.secondary,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  body: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  payloadRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
  },
  payloadChip: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  payloadChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 6,
  },
  closeButton: {
    padding: 4,
    marginLeft: 6,
  },
});