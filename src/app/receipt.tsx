import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { Transaction } from '../types/cashier';
import { formatCurrency } from '../utils/cashierUtils';
import { receiptStyles } from '../styles/receiptStyles';
import { COLORS } from '../styles/posStyles';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildReceiptHtml(transaction: Transaction): string {
  const itemsHtml = transaction.items
    .map(
      (item) => `
        <div class="item-row">
          <div>
            <div class="item-name">${escapeHtml(item.name)}</div>
            <div class="item-calc">${escapeHtml(formatCurrency(item.price))} x ${item.quantity}</div>
            ${item.notes ? `<div class="item-calc">Catatan: ${escapeHtml(item.notes)}</div>` : ''}
          </div>
          <div class="item-total">${escapeHtml(formatCurrency(item.subtotal))}</div>
        </div>
      `
    )
    .join('');

  const cashDetailsHtml =
    transaction.paymentMethod === 'TUNAI'
      ? `
        <div class="row">
          <span>Tunai Diterima</span>
          <span>${escapeHtml(formatCurrency(transaction.cashPaid))}</span>
        </div>
        <div class="row change">
          <span>Kembalian</span>
          <span>${escapeHtml(formatCurrency(transaction.change))}</span>
        </div>
      `
      : '';

  return `
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            color: #0f172a;
            padding: 24px;
            max-width: 380px;
            margin: 0 auto;
          }
          .header {
            text-align: center;
            margin-bottom: 14px;
          }
          .title {
            font-size: 20px;
            font-weight: 800;
            letter-spacing: 0.5px;
            margin: 0;
          }
          .sub {
            font-size: 12px;
            color: #475569;
            margin: 4px 0 0;
          }
          .divider {
            border-top: 1px dashed #94a3b8;
            margin: 14px 0;
          }
          .row {
            display: flex;
            justify-content: space-between;
            font-size: 13px;
            margin-bottom: 6px;
          }
          .label {
            color: #64748b;
          }
          .value {
            font-weight: 600;
          }
          .item-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 10px;
          }
          .item-name {
            font-size: 13px;
            font-weight: 700;
          }
          .item-calc {
            font-size: 12px;
            color: #64748b;
            margin-top: 2px;
          }
          .item-total {
            font-size: 13px;
            font-weight: 700;
            white-space: nowrap;
            margin-left: 12px;
          }
          .grand-total {
            display: flex;
            justify-content: space-between;
            font-size: 16px;
            font-weight: 800;
            margin: 10px 0;
          }
          .change {
            font-weight: 700;
            color: #0284c7;
          }
          .footer {
            text-align: center;
            margin-top: 16px;
          }
          .barcode {
            font-family: monospace;
            letter-spacing: 2px;
            font-size: 16px;
            margin-bottom: 8px;
          }
          .thanks {
            font-size: 13px;
            font-weight: 700;
            margin: 0 0 4px;
          }
          .notice {
            font-size: 11px;
            color: #64748b;
            margin: 0;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <p class="title">KASIRKU STORE</p>
          <p class="sub">Jl. Raya Tlogomas No. 246, Kota Malang</p>
          <p class="sub">Telp: (0341) 464318 | KasirKu POS</p>
        </div>

        <div class="divider"></div>

        <div class="row">
          <span class="label">No. Faktur</span>
          <span class="value">${escapeHtml(transaction.invoiceNumber)}</span>
        </div>
        <div class="row">
          <span class="label">Waktu</span>
          <span class="value">${escapeHtml(transaction.date)}</span>
        </div>
        <div class="row">
          <span class="label">Kasir</span>
          <span class="value">${escapeHtml(transaction.cashierName)}</span>
        </div>
        <div class="row">
          <span class="label">Pembayaran</span>
          <span class="value">${escapeHtml(transaction.paymentMethod)}</span>
        </div>
        ${transaction.customerName ? `<div class="row"><span class="label">Pelanggan</span><span class="value">${escapeHtml(transaction.customerName)}</span></div>` : ''}
        ${transaction.tableNumber ? `<div class="row"><span class="label">No. Meja</span><span class="value">${escapeHtml(transaction.tableNumber)}</span></div>` : ''}
        ${transaction.status === 'VOIDED' ? `<div class="row"><span class="label">Status</span><span class="value">VOID / REFUND</span></div>` : ''}

        <div class="divider"></div>

        ${itemsHtml}

        <div class="divider"></div>

        <div class="row">
          <span class="label">Subtotal</span>
          <span>${escapeHtml(formatCurrency(transaction.subtotal))}</span>
        </div>
        ${(transaction.discountAmount ?? 0) > 0 ? `<div class="row"><span class="label">Diskon ${escapeHtml(transaction.promoCode ? `(${transaction.promoCode})` : '')}</span><span>-${escapeHtml(formatCurrency(transaction.discountAmount ?? 0))}</span></div>` : ''}
        <div class="row">
          <span class="label">PPN (11%)</span>
          <span>${escapeHtml(formatCurrency(transaction.tax))}</span>
        </div>

        <div class="grand-total">
          <span>TOTAL AKHIR</span>
          <span>${escapeHtml(formatCurrency(transaction.total))}</span>
        </div>

        ${cashDetailsHtml}

        <div class="divider"></div>

        <div class="footer">
          <div class="barcode">||| ||| || |||| ||| | |||</div>
          <p class="thanks">Terima Kasih Atas Kunjungan Anda!</p>
          <p class="notice">Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan.</p>
        </div>
      </body>
    </html>
  `;
}

export default function ReceiptScreen() {
  const { isAdmin } = useAuth();
  const { lastTransaction, resetTransaction } = useCashier();
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState<boolean>(false);

  if (!lastTransaction) {
    return (
      <SafeAreaView
        edges={['left', 'right', 'bottom']}
        style={[
          receiptStyles.container,
          { justifyContent: 'center', alignItems: 'center', padding: 24 },
        ]}
      >
        <Ionicons name="receipt-outline" size={64} color={COLORS.textMuted} />
        <Text
          style={{
            fontSize: 18,
            fontWeight: '700',
            color: COLORS.textPrimary,
            marginTop: 16,
          }}
        >
          Belum Ada Data Struk
        </Text>
        <TouchableOpacity
          style={[
            receiptStyles.newTransactionBtn,
            { paddingHorizontal: 24, marginTop: 16 },
          ]}
          onPress={() => router.replace('/')}
        >
          <Text style={receiptStyles.newTransactionBtnText}>
            Kembali ke Katalog Kasir
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  function handleNewTransaction(): void {
    resetTransaction();
    router.replace(isAdmin ? '/admin/transactions' : '/');
  }

  async function handlePrintReceipt(): Promise<void> {
    if (!lastTransaction || isPrinting) return;

    try {
      setIsPrinting(true);
      const html = buildReceiptHtml(lastTransaction);
      await Print.printAsync({ html });
    } catch (error) {
      Alert.alert(
        'Gagal Mencetak Struk',
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat membuka dialog cetak.'
      );
    } finally {
      setIsPrinting(false);
    }
  }

  async function handleShareReceiptPdf(): Promise<void> {
    if (!lastTransaction || isSharing) return;

    try {
      setIsSharing(true);
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert(
          'Berbagi Tidak Didukung',
          'Perangkat ini tidak mendukung fitur berbagi file.'
        );
        return;
      }

      const html = buildReceiptHtml(lastTransaction);
      const { uri, base64 } = await Print.printToFileAsync({
        html,
        base64: true,
      });

      let shareUri = uri;

      if (base64) {
        const safeInvoice = lastTransaction.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
        const pdfFile = new File(Paths.cache, `Struk_${safeInvoice}.pdf`);

        if (pdfFile.exists) {
          pdfFile.delete();
        }
        pdfFile.create();
        await pdfFile.write(base64, { encoding: 'base64' });
        shareUri = pdfFile.uri;
      }

      await Sharing.shareAsync(shareUri, {
        mimeType: 'application/pdf',
        UTI: '.pdf',
        dialogTitle: `Bagikan Struk ${lastTransaction.invoiceNumber}`,
      });
    } catch (error) {
      Alert.alert(
        'Gagal Membagikan Struk',
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat membuat atau membagikan PDF struk.'
      );
    } finally {
      setIsSharing(false);
    }
  }

  return (
    <SafeAreaView style={receiptStyles.container} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={receiptStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            receiptStyles.successBanner,
            lastTransaction.status === 'VOIDED' && { backgroundColor: COLORS.dangerLight },
          ]}
        >
          <Ionicons
            name={lastTransaction.status === 'VOIDED' ? 'close-circle' : 'checkmark-circle'}
            size={20}
            color={lastTransaction.status === 'VOIDED' ? COLORS.danger : COLORS.primaryDark}
          />
          <Text
            style={[
              receiptStyles.successBannerText,
              lastTransaction.status === 'VOIDED' && { color: COLORS.danger },
            ]}
          >
            {lastTransaction.status === 'VOIDED'
              ? `Transaksi Dibatalkan / VOID${lastTransaction.voidReason ? `: ${lastTransaction.voidReason}` : ''}`
              : 'Transaksi Berhasil & Lunas'}
          </Text>
        </View>

        <View style={receiptStyles.receiptPaper}>
          <View style={receiptStyles.storeHeader}>
            <View style={receiptStyles.storeLogoBox}>
              <Ionicons name="storefront" size={24} color={COLORS.primary} />
            </View>
            <Text style={receiptStyles.storeTitle}>KASIRKU STORE</Text>
            <Text style={receiptStyles.storeAddress}>
              Jl. Raya Tlogomas No. 246, Kota Malang
            </Text>
            <Text style={receiptStyles.storeContact}>
              Telp: (0341) 464318 | KasirKu POS
            </Text>
          </View>

          <View style={receiptStyles.dashedLine} />

          <View style={receiptStyles.metaRow}>
            <Text style={receiptStyles.metaLabel}>No. Faktur</Text>
            <Text style={receiptStyles.metaValue}>
              {lastTransaction.invoiceNumber}
            </Text>
          </View>
          <View style={receiptStyles.metaRow}>
            <Text style={receiptStyles.metaLabel}>Waktu</Text>
            <Text style={receiptStyles.metaValue}>{lastTransaction.date}</Text>
          </View>
          <View style={receiptStyles.metaRow}>
            <Text style={receiptStyles.metaLabel}>Kasir</Text>
            <Text style={receiptStyles.metaValue}>
              {lastTransaction.cashierName}
            </Text>
          </View>
          <View style={receiptStyles.metaRow}>
            <Text style={receiptStyles.metaLabel}>Pembayaran</Text>
            <Text style={receiptStyles.metaValue}>
              {lastTransaction.paymentMethod}
            </Text>
          </View>
          {lastTransaction.customerName ? (
            <View style={receiptStyles.metaRow}>
              <Text style={receiptStyles.metaLabel}>Pelanggan</Text>
              <Text style={receiptStyles.metaValue}>{lastTransaction.customerName}</Text>
            </View>
          ) : null}
          {lastTransaction.tableNumber ? (
            <View style={receiptStyles.metaRow}>
              <Text style={receiptStyles.metaLabel}>No. Meja</Text>
              <Text style={receiptStyles.metaValue}>{lastTransaction.tableNumber}</Text>
            </View>
          ) : null}

          <View style={receiptStyles.dashedLine} />

          {lastTransaction.items.map((item, index) => (
            <View key={item.id.toString() + '-' + index} style={receiptStyles.itemRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={receiptStyles.itemName}>{item.name}</Text>
                <Text style={receiptStyles.itemCalc}>
                  {formatCurrency(item.price)} x {item.quantity}
                </Text>
                {item.notes ? (
                  <Text style={[receiptStyles.itemCalc, { fontStyle: 'italic' }]}>
                    Catatan: {item.notes}
                  </Text>
                ) : null}
              </View>
              <Text style={receiptStyles.itemPriceTotal}>
                {formatCurrency(item.subtotal)}
              </Text>
            </View>
          ))}

          <View style={receiptStyles.dashedLine} />

          <View style={receiptStyles.summaryRow}>
            <Text style={receiptStyles.summaryLabel}>Subtotal</Text>
            <Text style={receiptStyles.summaryValue}>
              {formatCurrency(lastTransaction.subtotal)}
            </Text>
          </View>

          {(lastTransaction.discountAmount ?? 0) > 0 && (
            <View style={receiptStyles.summaryRow}>
              <Text style={[receiptStyles.summaryLabel, { color: COLORS.primaryDark }]}>
                Diskon {lastTransaction.promoCode ? `(${lastTransaction.promoCode})` : ''}
              </Text>
              <Text style={[receiptStyles.summaryValue, { color: COLORS.primaryDark }]}>
                -{formatCurrency(lastTransaction.discountAmount ?? 0)}
              </Text>
            </View>
          )}

          <View style={receiptStyles.summaryRow}>
            <Text style={receiptStyles.summaryLabel}>PPN (11%)</Text>
            <Text style={receiptStyles.summaryValue}>
              {formatCurrency(lastTransaction.tax)}
            </Text>
          </View>

          <View style={receiptStyles.grandTotalRow}>
            <Text style={receiptStyles.grandTotalLabel}>TOTAL AKHIR</Text>
            <Text style={receiptStyles.grandTotalValue}>
              {formatCurrency(lastTransaction.total)}
            </Text>
          </View>

          {lastTransaction.paymentMethod === 'TUNAI' && (
            <>
              <View style={receiptStyles.summaryRow}>
                <Text style={receiptStyles.summaryLabel}>Tunai Diterima</Text>
                <Text style={receiptStyles.summaryValue}>
                  {formatCurrency(lastTransaction.cashPaid)}
                </Text>
              </View>
              <View style={receiptStyles.summaryRow}>
                <Text style={receiptStyles.summaryLabel}>Kembalian</Text>
                <Text
                  style={[
                    receiptStyles.summaryValue,
                    { color: COLORS.secondary, fontWeight: '800' },
                  ]}
                >
                  {formatCurrency(lastTransaction.change)}
                </Text>
              </View>
            </>
          )}

          <View style={receiptStyles.dashedLine} />

          <View style={receiptStyles.footerSection}>
            <View style={receiptStyles.barcodeBox}>
              <Text style={receiptStyles.barcodeText}>
                ||| ||| || |||| ||| | |||
              </Text>
            </View>
            <Text style={receiptStyles.thankYouText}>
              Terima Kasih Atas Kunjungan Anda!
            </Text>
            <Text style={receiptStyles.noticeText}>
              Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan.
            </Text>
          </View>
        </View>

        <View style={receiptStyles.actionGroup}>
          <TouchableOpacity
            style={receiptStyles.newTransactionBtn}
            onPress={handleNewTransaction}
            activeOpacity={0.8}
          >
            <Ionicons name="cart" size={18} color={COLORS.textLight} />
            <Text style={receiptStyles.newTransactionBtnText}>
              {isAdmin ? 'Kembali ke Laporan' : 'Mulai Transaksi Baru'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={receiptStyles.secondaryBtn}
            onPress={handlePrintReceipt}
            disabled={isPrinting}
            activeOpacity={0.8}
          >
            {isPrinting ? (
              <ActivityIndicator size="small" color={COLORS.textSecondary} />
            ) : (
              <Ionicons name="print-outline" size={18} color={COLORS.textSecondary} />
            )}
            <Text style={receiptStyles.secondaryBtnText}>
              {isPrinting ? 'Menyiapkan Cetak...' : 'Cetak Struk'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={receiptStyles.secondaryBtn}
            onPress={handleShareReceiptPdf}
            disabled={isSharing}
            activeOpacity={0.8}
          >
            {isSharing ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <Ionicons name="share-social-outline" size={18} color={COLORS.primary} />
            )}
            <Text style={[receiptStyles.secondaryBtnText, { color: COLORS.primary }]}>
              {isSharing ? 'Membuat PDF...' : 'Bagikan Struk (PDF)'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}