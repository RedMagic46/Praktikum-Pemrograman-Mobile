export const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';
export const EXPO_PUSH_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
export const EXPO_PUSH_TOOL_URL = 'https://expo.dev/notifications';

export interface RemotePushPayload {
  to: string;
  title: string;
  body: string;
  sound?: 'default';
  data?: Record<string, unknown>;
}

export interface RemotePushPreset {
  id: string;
  label: string;
  description: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export type ExpoPushTicket =
  | {
      status: 'ok';
      id: string;
    }
  | {
      status: 'error';
      message: string;
      details?: {
        error?: string;
        [key: string]: unknown;
      };
    };

export interface RemotePushSendResult {
  ok: boolean;
  httpStatus: number;
  ticketId?: string;
  statusLabel: 'ok' | 'error';
  message: string;
  errorCode?: string;
  rawResponse: unknown;
  sentAt: string;
  payload: RemotePushPayload;
}

export interface RemotePushReceiptResult {
  ok: boolean;
  httpStatus: number;
  ticketId: string;
  deliveryStatus: 'ok' | 'error' | 'pending';
  message: string;
  errorCode?: string;
  checkedAt: string;
  rawResponse: unknown;
}

export const KASIRKU_REMOTE_PUSH_PRESETS: RemotePushPreset[] = [
  {
    id: 'promo-minuman',
    label: 'Promo Menu',
    description: 'Simulasi promo kategori Minuman ke layar Katalog',
    title: 'Promo Minuman KasirKu!',
    body: 'Diskon 20% untuk semua menu minuman hari ini. Ketuk untuk lihat katalog.',
    data: {
      screen: '/',
      category: 'Minuman',
      promoCode: 'KASIRKU20',
      discount: 20,
    },
  },
  {
    id: 'stok-menipis',
    label: 'Stok Menipis',
    description: 'Peringatan stok produk menuju layar Inventory',
    title: 'Peringatan Stok Menipis',
    body: 'Stok Ayam Bakar Madu tersisa sedikit. Segera periksa halaman Inventory.',
    data: {
      screen: '/inventory',
      productId: 3,
    },
  },
  {
    id: 'pesanan-kasir',
    label: 'Pesanan Masuk',
    description: 'Simulasi order baru menuju layar Kasir & Pembayaran',
    title: 'Pesanan Baru #ORD-771',
    body: 'Pelanggan memilih pembayaran QRIS. Ketuk untuk membuka halaman Kasir.',
    data: {
      screen: '/cart',
      orderId: 'ORD-771',
      method: 'QRIS',
      discount: 10,
    },
  },
];

const EXPO_PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[^\s\]]+\]$/;

export function isValidExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN_PATTERN.test(token.trim());
}

export function parseCustomJsonData(jsonText: string): {
  data?: Record<string, unknown>;
  error: string | null;
} {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return { data: undefined, error: null };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {
        error: 'Data JSON harus berupa objek JSON, contoh: {"screen": "/inventory"}.',
      };
    }
    return {
      data: parsed as Record<string, unknown>,
      error: null,
    };
  } catch {
    return {
      error: 'Format JSON tidak valid. Periksa tanda kutip, koma, dan kurung kurawal.',
    };
  }
}

export function buildRemotePushPayload(params: {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): RemotePushPayload {
  const payload: RemotePushPayload = {
    to: params.to.trim(),
    title: params.title.trim(),
    body: params.body.trim(),
    sound: 'default',
  };

  if (params.data && Object.keys(params.data).length > 0) {
    payload.data = params.data;
  }

  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractTicketFromResponse(rawResponse: unknown): ExpoPushTicket | null {
  if (!isRecord(rawResponse)) {
    return null;
  }

  const candidate = Array.isArray(rawResponse.data)
    ? rawResponse.data[0]
    : rawResponse.data;

  if (!isRecord(candidate)) {
    return null;
  }

  if (candidate.status === 'ok' && typeof candidate.id === 'string') {
    return { status: 'ok', id: candidate.id };
  }

  if (candidate.status === 'error') {
    const details = isRecord(candidate.details)
      ? (candidate.details as { error?: string; [key: string]: unknown })
      : undefined;
    return {
      status: 'error',
      message:
        typeof candidate.message === 'string'
          ? candidate.message
          : 'Expo Push Server menolak permintaan notifikasi.',
      details,
    };
  }

  return null;
}

function extractApiErrorMessage(rawResponse: unknown): string | null {
  if (!isRecord(rawResponse) || !Array.isArray(rawResponse.errors)) {
    return null;
  }
  const firstError = rawResponse.errors[0];
  if (isRecord(firstError) && typeof firstError.message === 'string') {
    return firstError.message;
  }
  return null;
}

function formatTimestampNow(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export async function sendRemotePushNotification(
  payload: RemotePushPayload
): Promise<RemotePushSendResult> {
  const sentAt = formatTimestampNow();

  try {
    const response = await fetch(EXPO_PUSH_SEND_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    let rawResponse: unknown = null;
    try {
      rawResponse = await response.json();
    } catch {
      rawResponse = null;
    }

    const ticket = extractTicketFromResponse(rawResponse);

    if (ticket?.status === 'ok' && response.ok) {
      return {
        ok: true,
        httpStatus: response.status,
        ticketId: ticket.id,
        statusLabel: 'ok',
        message:
          'Permintaan diterima Expo Push Server dan diteruskan ke antrean FCM/APNs.',
        rawResponse,
        sentAt,
        payload,
      };
    }

    if (ticket?.status === 'error') {
      const errorCode =
        typeof ticket.details?.error === 'string' ? ticket.details.error : undefined;
      return {
        ok: false,
        httpStatus: response.status,
        statusLabel: 'error',
        message: ticket.message,
        errorCode,
        rawResponse,
        sentAt,
        payload,
      };
    }

    const fallbackError =
      extractApiErrorMessage(rawResponse) ??
      `Server mengembalikan status HTTP ${response.status} tanpa ticket valid.`;

    return {
      ok: false,
      httpStatus: response.status,
      statusLabel: 'error',
      message: fallbackError,
      rawResponse,
      sentAt,
      payload,
    };
  } catch (error) {
    return {
      ok: false,
      httpStatus: 0,
      statusLabel: 'error',
      message:
        error instanceof Error
          ? `Gagal terhubung ke Expo Push Server: ${error.message}`
          : 'Gagal terhubung ke Expo Push Server. Periksa koneksi internet Anda.',
      rawResponse: null,
      sentAt,
      payload,
    };
  }
}

export async function checkRemotePushReceipt(
  ticketId: string
): Promise<RemotePushReceiptResult> {
  const trimmedId = ticketId.trim();
  const checkedAt = formatTimestampNow();

  try {
    const response = await fetch(EXPO_PUSH_RECEIPTS_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [trimmedId] }),
    });

    let rawResponse: unknown = null;
    try {
      rawResponse = await response.json();
    } catch {
      rawResponse = null;
    }

    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        ticketId: trimmedId,
        deliveryStatus: 'error',
        message:
          extractApiErrorMessage(rawResponse) ??
          `Gagal memeriksa receipt (HTTP ${response.status}).`,
        checkedAt,
        rawResponse,
      };
    }

    const receiptMap =
      isRecord(rawResponse) && isRecord(rawResponse.data)
        ? rawResponse.data
        : null;
    const receipt =
      receiptMap && isRecord(receiptMap[trimmedId])
        ? receiptMap[trimmedId]
        : null;

    if (!receipt) {
      return {
        ok: true,
        httpStatus: response.status,
        ticketId: trimmedId,
        deliveryStatus: 'pending',
        message:
          'Receipt belum tersedia dari FCM/APNs. Tunggu beberapa detik lalu cek ulang.',
        checkedAt,
        rawResponse,
      };
    }

    if (receipt.status === 'ok') {
      return {
        ok: true,
        httpStatus: response.status,
        ticketId: trimmedId,
        deliveryStatus: 'ok',
        message:
          'Berhasil diteruskan ke layanan push perangkat (FCM/APNs mengonfirmasi receipt OK).',
        checkedAt,
        rawResponse,
      };
    }

    const errorCode =
      isRecord(receipt.details) && typeof receipt.details.error === 'string'
        ? receipt.details.error
        : undefined;
    const message =
      typeof receipt.message === 'string'
        ? receipt.message
        : 'Pengiriman push ke perangkat gagal pada layanan FCM/APNs.';

    return {
      ok: false,
      httpStatus: response.status,
      ticketId: trimmedId,
      deliveryStatus: 'error',
      message,
      errorCode,
      checkedAt,
      rawResponse,
    };
  } catch (error) {
    return {
      ok: false,
      httpStatus: 0,
      ticketId: trimmedId,
      deliveryStatus: 'error',
      message:
        error instanceof Error
          ? `Gagal menghubungi endpoint receipt: ${error.message}`
          : 'Gagal menghubungi endpoint receipt. Periksa koneksi internet Anda.',
      checkedAt,
      rawResponse: null,
    };
  }
}
