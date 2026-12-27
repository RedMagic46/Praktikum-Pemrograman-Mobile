import { router } from 'expo-router';
import type * as Notifications from 'expo-notifications';
import type { PaymentMethod, ProductCategory } from '../types/cashier';

export const ALLOWED_NOTIFICATION_ROUTES = [
  '/',
  '/admin',
  '/cart',
  '/inventory',
  '/location',
  '/scanner',
  '/receipt',
  '/transactions',
  '/users',
] as const;

export type AllowedNotificationRoute =
  (typeof ALLOWED_NOTIFICATION_ROUTES)[number];

export type NotificationLifecycleState =
  | 'foreground'
  | 'background'
  | 'cold-start';

export interface NotificationPayloadData {
  screen?: string;
  category?: string;
  method?: string;
  orderId?: string;
  promoCode?: string;
  discount?: number | string;
  productId?: number | string;
  [key: string]: unknown;
}

export interface ResolvedNotificationTarget {
  pathname: AllowedNotificationRoute;
  params?: Record<string, string>;
  isFallback: boolean;
  rawScreen?: string;
  metadata: Record<string, string>;
}

const ROUTE_ALIASES: Record<string, AllowedNotificationRoute> = {
  '/': '/',
  '/admin': '/admin',
  '/dashboard': '/admin',
  '/home': '/',
  '/index': '/',
  '/katalog': '/',
  '/catalog': '/',
  '/cart': '/cart',
  '/keranjang': '/cart',
  '/kasir': '/cart',
  '/inventory': '/inventory',
  '/stok': '/inventory',
  '/location': '/location',
  '/lokasi': '/location',
  '/scanner': '/scanner',
  '/scan': '/scanner',
  '/receipt': '/receipt',
  '/struk': '/receipt',
  '/transactions': '/transactions',
  '/riwayat': '/transactions',
  '/users': '/users',
  '/pengguna': '/users',
};

const VALID_CATEGORIES: Record<string, ProductCategory> = {
  semua: 'Semua',
  makanan: 'Makanan',
  minuman: 'Minuman',
  snack: 'Snack',
  paket: 'Paket',
};

const VALID_PAYMENT_METHODS: Record<string, PaymentMethod> = {
  tunai: 'TUNAI',
  qris: 'QRIS',
  debit: 'DEBIT',
};

const DISPLAY_METADATA_KEYS = [
  'orderId',
  'promoCode',
  'discount',
  'productId',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeScreenInput(screen: string): string {
  const trimmed = screen.trim().toLowerCase();
  if (!trimmed) return '';

  // Strip accidental query string or hash if sent in `screen`
  const pathOnly = trimmed.split(/[?#]/)[0] ?? '';
  if (!pathOnly) return '';

  const withLeadingSlash = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')) {
    return withLeadingSlash.slice(0, -1);
  }
  return withLeadingSlash;
}

function extractSafeMetadata(
  payload: Record<string, unknown>
): Record<string, string> {
  const metadata: Record<string, string> = {};

  for (const key of DISPLAY_METADATA_KEYS) {
    const value = payload[key];
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      const normalized = String(value).trim();
      if (normalized) {
        metadata[key] = normalized;
      }
    }
  }

  return metadata;
}

/**
 * Resolves raw notification `data` payload into a validated KasirKu Expo Router
 * target. Falls back safely to `'/'` (Katalog Menu) whenever `screen` is empty,
 * invalid, or points outside the allowed authenticated routes.
 */
export function resolveNotificationTarget(
  rawData: unknown
): ResolvedNotificationTarget {
  if (!isRecord(rawData)) {
    return {
      pathname: '/',
      isFallback: true,
      metadata: {},
    };
  }

  const rawScreen =
    typeof rawData.screen === 'string' ? rawData.screen.trim() : undefined;
  const normalizedScreen = rawScreen ? normalizeScreenInput(rawScreen) : '';

  const matchedRoute = normalizedScreen
    ? ROUTE_ALIASES[normalizedScreen]
    : undefined;

  const pathname: AllowedNotificationRoute = matchedRoute ?? '/';
  const isFallback = !matchedRoute;

  const params: Record<string, string> = {};

  if (pathname === '/' && typeof rawData.category === 'string') {
    const matchedCategory =
      VALID_CATEGORIES[rawData.category.trim().toLowerCase()];
    if (matchedCategory) {
      params.category = matchedCategory;
    }
  }

  if (pathname === '/cart' && typeof rawData.method === 'string') {
    const matchedMethod =
      VALID_PAYMENT_METHODS[rawData.method.trim().toLowerCase()];
    if (matchedMethod) {
      params.method = matchedMethod;
    }
  }

  return {
    pathname,
    params: Object.keys(params).length > 0 ? params : undefined,
    isFallback,
    rawScreen,
    metadata: extractSafeMetadata(rawData),
  };
}

/**
 * Executes Expo Router navigation for a resolved notification target.
 * Uses `router.replace` when already on the same pathname (or falling back to `'/'`)
 * so the navigation stack never accumulates duplicate screens.
 */
export function navigateToNotificationTarget(
  target: ResolvedNotificationTarget,
  options?: { replace?: boolean; currentPathname?: string }
): void {
  const isSameScreen =
    typeof options?.currentPathname === 'string' &&
    options.currentPathname === target.pathname;

  if (isSameScreen && !target.params) {
    return;
  }

  const shouldReplace =
    Boolean(options?.replace) ||
    isSameScreen ||
    (target.pathname === '/' && !target.params);

  if (target.params) {
    const href = {
      pathname: target.pathname,
      params: target.params,
    };
    if (shouldReplace) {
      router.replace(href);
    } else {
      router.push(href);
    }
    return;
  }

  if (shouldReplace) {
    router.replace(target.pathname);
  } else {
    router.push(target.pathname);
  }
}

/**
 * Convenience helper mirroring Codelab 3 (`routeToMissionScreen`):
 * parses payload data and immediately routes the user to the validated screen
 * (falling back to `'/'` if no valid destination is provided).
 */
export function routeToNotificationScreen(
  rawData: unknown,
  options?: { replace?: boolean; currentPathname?: string }
): ResolvedNotificationTarget {
  const target = resolveNotificationTarget(rawData);
  navigateToNotificationTarget(target, options);
  return target;
}

/**
 * Produces a deterministic deduplication key for a NotificationResponse so
 * Cold-Start (`getLastNotificationResponse`) and tap listeners never route twice.
 */
export function extractNotificationResponseKey(
  response: Notifications.NotificationResponse
): string {
  const identifier = response.notification.request.identifier ?? 'unknown';
  const actionId = response.actionIdentifier ?? 'default';
  return `${identifier}:${actionId}`;
}

export function getRouteDisplayLabel(pathname: AllowedNotificationRoute): string {
  switch (pathname) {
    case '/':
      return 'Katalog Menu';
    case '/admin':
      return 'Dashboard Admin';
    case '/cart':
      return 'Kasir & Pembayaran';
    case '/inventory':
      return 'Inventory Menu';
    case '/location':
      return 'Lokasi Perangkat';
    case '/scanner':
      return 'Scan Barcode';
    case '/receipt':
      return 'Struk Transaksi';
    case '/transactions':
      return 'Riwayat Transaksi';
    case '/users':
      return 'Kelola User';
  }
}