import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { Branch } from '../types/cashier';
import { COLORS } from '../styles/posStyles';

interface BranchMapViewProps {
  branches: Branch[];
  userLocation?: { latitude: number; longitude: number } | null;
  focusedCoords?: { latitude: number; longitude: number } | null;
  pickMode?: boolean;
  pickedCoords?: { latitude: number; longitude: number } | null;
  height?: number;
  onPickCoords?: (coords: { latitude: number; longitude: number }) => void;
}

const DEFAULT_CENTER = { latitude: -7.9325, longitude: 112.6075 };

export function BranchMapView({
  branches,
  userLocation,
  focusedCoords,
  pickMode = false,
  pickedCoords,
  height = 290,
  onPickCoords,
}: BranchMapViewProps) {
  const html = useMemo(() => {
    const center =
      focusedCoords ??
      pickedCoords ??
      (branches.length > 0
        ? { latitude: branches[0].latitude, longitude: branches[0].longitude }
        : userLocation ?? DEFAULT_CENTER);

    const payload = JSON.stringify({
      center,
      branches,
      userLocation: userLocation ?? null,
      pickMode,
      pickedCoords: pickedCoords ?? null,
    });

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e2e8f0; }
    .popup-title { font-weight: 700; font-size: 13px; color: #0f172a; margin-bottom: 2px; }
    .popup-sub { font-size: 11px; color: #475569; }
    .pick-banner {
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 999;
      background: rgba(15, 23, 42, 0.85);
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 11px;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 999px;
      pointer-events: none;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  ${pickMode ? '<div class="pick-banner">Ketuk peta untuk memilih titik cabang</div>' : ''}
  <script>
    const data = ${payload};
    const map = L.map('map', { zoomControl: true }).setView([data.center.latitude, data.center.longitude], 13);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const bounds = [];

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    (data.branches || []).forEach(function (b) {
      if (typeof b.latitude !== 'number' || typeof b.longitude !== 'number') return;
      const marker = L.marker([b.latitude, b.longitude]).addTo(map);
      marker.bindPopup(
        '<div class="popup-title">' + escapeHtml(b.name) + '</div>' +
        '<div class="popup-sub">' + escapeHtml(b.address || '-') + '</div>' +
        (b.phone ? '<div class="popup-sub">Telp: ' + escapeHtml(b.phone) + '</div>' : '')
      );
      bounds.push([b.latitude, b.longitude]);
    });

    if (data.userLocation) {
      const userMarker = L.circleMarker(
        [data.userLocation.latitude, data.userLocation.longitude],
        { radius: 8, color: '#0284c7', fillColor: '#38bdf8', fillOpacity: 0.9, weight: 2 }
      ).addTo(map);
      userMarker.bindPopup('<div class="popup-title">Lokasi Perangkat Anda</div>');
      bounds.push([data.userLocation.latitude, data.userLocation.longitude]);
    }

    let pickedMarker = null;
    if (data.pickedCoords) {
      pickedMarker = L.circleMarker(
        [data.pickedCoords.latitude, data.pickedCoords.longitude],
        { radius: 9, color: '#059669', fillColor: '#10b981', fillOpacity: 0.85, weight: 3 }
      ).addTo(map);
    }

    if (!data.pickMode && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    if (data.pickMode) {
      map.on('click', function (e) {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        if (pickedMarker) {
          pickedMarker.setLatLng([lat, lng]);
        } else {
          pickedMarker = L.circleMarker([lat, lng], {
            radius: 9, color: '#059669', fillColor: '#10b981', fillOpacity: 0.85, weight: 3
          }).addTo(map);
        }
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pick', latitude: lat, longitude: lng }));
        }
      });
    }
  </script>
</body>
</html>`;
  }, [branches, userLocation, focusedCoords, pickMode, pickedCoords]);

  function handleMessage(event: WebViewMessageEvent) {
    if (!onPickCoords) return;
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg?.type === 'pick' && typeof msg.latitude === 'number' && typeof msg.longitude === 'number') {
        onPickCoords({ latitude: msg.latitude, longitude: msg.longitude });
      }
    } catch {
      // Ignore malformed message
    }
  }

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.webFallback, { height }]}>
        <Ionicons name="map-outline" size={32} color={COLORS.secondary} />
        <Text style={styles.webFallbackTitle}>Peta OpenStreetMap</Text>
        <Text style={styles.webFallbackSub}>
          Buka di Expo Go (Android/iOS) untuk melihat peta interaktif Leaflet dengan {branches.length} pin cabang.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#E2E8F0',
  },
  webview: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  webFallback: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.secondaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  webFallbackTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 8,
  },
  webFallbackSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
});
