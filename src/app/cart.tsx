import React, { useState, useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  TextInput,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useCashier } from '../context/CashierContext';
import { useAuth } from '../context/AuthContext';
import { CartItem, PaymentMethod, Promo } from '../types/cashier';
import {
  formatCurrency,
  calculateSubtotal,
  calculateDiscount,
  calculateTax,
  calculateGrandTotal,
  calculateChange,
} from '../utils/cashierUtils';
import { cartStyles } from '../styles/cartStyles';
import { COLORS } from '../styles/posStyles';
import { processPaymentTransaction } from '../services/paymentService';

export default function CartCheckoutScreen() {
  const {
    cart,
    promos,
    updateQuantity,
    updateItemNote,
    clearCart,
    completeCheckout,
  } = useCashier();
  const { cashierName } = useAuth();

  const params = useLocalSearchParams<{ method?: PaymentMethod }>();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    params.method || 'TUNAI'
  );
  const [cashInput, setCashInput] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [tableNumber, setTableNumber] = useState<string>('');
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [selectedPromo, setSelectedPromo] = useState<Promo | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const activePromos = useMemo(() => promos.filter((p) => p.isActive), [promos]);

  const subtotal: number = calculateSubtotal(cart);
  const discountAmount: number = calculateDiscount(subtotal, selectedPromo);
  const subtotalAfterDiscount: number = Math.max(0, subtotal - discountAmount);
  const tax: number = calculateTax(subtotalAfterDiscount, 0.11);
  const grandTotal: number = calculateGrandTotal(subtotalAfterDiscount, tax);

  const cashPaidAmount: number =
    paymentMethod === 'TUNAI'
      ? parseFloat(cashInput.replace(/[^0-9]/g, '')) || 0
      : grandTotal;

  const changeAmount: number = calculateChange(cashPaidAmount, grandTotal);
  const isPaymentValid: boolean =
    cart.length > 0 && (paymentMethod !== 'TUNAI' || cashPaidAmount >= grandTotal);

  useEffect(() => {
    if (paymentMethod !== 'TUNAI') {
      setCashInput(grandTotal > 0 ? grandTotal.toString() : '');
    }
  }, [paymentMethod, grandTotal]);

  function handleApplyPromoCode(): void {
    setPromoError(null);
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      setSelectedPromo(null);
      return;
    }

    const found = activePromos.find((p) => p.code.toUpperCase() === code);
    if (!found) {
      setPromoError(`Kode promo "${code}" tidak ditemukan atau nonaktif.`);
      setSelectedPromo(null);
      return;
    }
    if (subtotal < found.minPurchase) {
      setPromoError(
        `Minimal belanja ${formatCurrency(found.minPurchase)} untuk kode ${found.code}.`
      );
      setSelectedPromo(null);
      return;
    }
    setSelectedPromo(found);
  }

  function handleTogglePromoChip(promo: Promo): void {
    setPromoError(null);
    if (selectedPromo?.id === promo.id) {
      setSelectedPromo(null);
      setPromoCodeInput('');
      return;
    }
    if (subtotal < promo.minPurchase) {
      setPromoError(
        `Minimal belanja ${formatCurrency(promo.minPurchase)} untuk kode ${promo.code}.`
      );
      return;
    }
    setSelectedPromo(promo);
    setPromoCodeInput(promo.code);
  }

  function handleGoBack(): void {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  function handleAddMoreItems(): void {
    router.push('/');
  }

  function handleSelectPaymentMethod(method: PaymentMethod): void {
    setPaymentMethod(method);
    router.setParams({ method });
  }

  function handleProcessCheckout(): void {
    if (cart.length === 0) {
      Alert.alert('Keranjang Kosong', 'Silakan pilih menu terlebih dahulu sebelum bayar.');
      return;
    }

    setIsProcessing(true);

    processPaymentTransaction(paymentMethod, cashPaidAmount, grandTotal)
      .then(async () => {
        await completeCheckout(paymentMethod, cashPaidAmount, cashierName, {
          promo: discountAmount > 0 ? selectedPromo : null,
          customerName,
          tableNumber,
        });
        router.replace('/receipt');
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error
            ? error.message
            : 'Terjadi kegagalan saat otorisasi pembayaran.';
        Alert.alert('Transaksi Ditolak', message);
      })
      .finally(() => {
        setIsProcessing(false);
      });
  }

  function setQuickCash(amount: number): void {
    setCashInput(amount.toString());
  }

  function renderCartItem({ item }: { item: CartItem }) {
    const itemSubtotal = item.product.price * item.quantity;

    return (
      <View style={[cartStyles.cartItemCard, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={cartStyles.itemIconWrapper}>
            {item.product.imageUri ? (
              <Image
                source={{ uri: item.product.imageUri }}
                style={{ width: 36, height: 36, borderRadius: 6 }}
                resizeMode="cover"
                accessibilityLabel={item.product.name}
              />
            ) : (
              <Ionicons
                name={item.product.iconName as any}
                size={24}
                color={COLORS.primary}
              />
            )}
          </View>

          <View style={cartStyles.itemInfo}>
            <Text style={cartStyles.itemName}>{item.product.name}</Text>
            <Text style={cartStyles.itemPrice}>
              {formatCurrency(item.product.price)} x {item.quantity}
            </Text>
            <Text style={cartStyles.itemSubtotal}>
              {formatCurrency(itemSubtotal)}
            </Text>
          </View>

          <View style={cartStyles.qtyControlRow}>
            <TouchableOpacity
              style={cartStyles.qtyButton}
              onPress={() => updateQuantity(item.product.id, -1)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={item.quantity === 1 ? 'trash-outline' : 'remove'}
                size={16}
                color={item.quantity === 1 ? COLORS.danger : COLORS.textPrimary}
              />
            </TouchableOpacity>

            <Text style={cartStyles.qtyText}>{item.quantity}</Text>

            <TouchableOpacity
              style={cartStyles.qtyButton}
              onPress={() => updateQuantity(item.product.id, 1)}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={16} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>

        <TextInput
          style={{
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 6,
            fontSize: 12,
            color: COLORS.textPrimary,
            backgroundColor: COLORS.surfaceSubtle,
          }}
          placeholder="Catatan item (contoh: es sedikit, tidak pedas)..."
          placeholderTextColor={COLORS.textMuted}
          value={item.note ?? ''}
          onChangeText={(text) => updateItemNote(item.product.id, text)}
        />
      </View>
    );
  }

  if (cart.length === 0) {
    return (
      <View
        style={[
          cartStyles.container,
          { justifyContent: 'center', alignItems: 'center', padding: 24 },
        ]}
      >
        <Ionicons name="cart-outline" size={72} color={COLORS.textMuted} />
        <Text
          style={{
            fontSize: 18,
            fontWeight: '700',
            color: COLORS.textPrimary,
            marginTop: 16,
          }}
        >
          Keranjang Masih Kosong
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: COLORS.textMuted,
            textAlign: 'center',
            marginTop: 6,
            marginBottom: 24,
          }}
        >
          Belum ada item pesanan yang dipilih. Kembali ke katalog untuk menambahkan menu.
        </Text>
        <TouchableOpacity
          style={[
            cartStyles.payButton,
            { paddingHorizontal: 28, width: 'auto' },
          ]}
          onPress={handleGoBack}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textLight} />
          <Text style={cartStyles.payButtonText}>Kembali ke Katalog</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={cartStyles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={cartStyles.headerSummary}>
        <View>
          <Text style={cartStyles.headerSummaryTitle}>
            Pesanan Pelanggan ({cart.length} Jenis Menu)
          </Text>
          <TouchableOpacity
            onPress={handleAddMoreItems}
            style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 4 }}
            activeOpacity={0.7}
          >
            <Ionicons name="add-circle-outline" size={15} color={COLORS.primary} />
            <Text style={{ fontSize: 12, color: COLORS.primary, fontWeight: '700' }}>
              Tambah Menu
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={clearCart}>
          <Text style={cartStyles.clearCartText}>Reset Keranjang</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Voucher / Promo Card (selalu terlihat di atas tanpa perlu scroll jauh) */}
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 12,
            marginBottom: 4,
            padding: 12,
            borderRadius: 14,
            backgroundColor: COLORS.surface,
            borderWidth: 1,
            borderColor: selectedPromo ? COLORS.primary : COLORS.border,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="ticket-outline" size={16} color={COLORS.secondary} />
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.textPrimary }}>
                Voucher / Kode Promo
              </Text>
            </View>
            {selectedPromo && (
              <TouchableOpacity
                onPress={() => {
                  setSelectedPromo(null);
                  setPromoCodeInput('');
                  setPromoError(null);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
              >
                <Ionicons name="close-circle" size={15} color={COLORS.danger} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.danger }}>
                  Hapus
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 13,
                color: COLORS.textPrimary,
                backgroundColor: COLORS.surfaceSubtle,
              }}
              placeholder="Ketik kode voucher (mis. HEMAT10)"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              value={promoCodeInput}
              onChangeText={(text) => {
                setPromoCodeInput(text);
                setPromoError(null);
              }}
            />
            <TouchableOpacity
              style={{
                backgroundColor: COLORS.secondary,
                paddingHorizontal: 14,
                borderRadius: 10,
                justifyContent: 'center',
              }}
              onPress={handleApplyPromoCode}
              activeOpacity={0.8}
            >
              <Text style={{ color: COLORS.textLight, fontWeight: '700', fontSize: 12 }}>
                Pakai
              </Text>
            </TouchableOpacity>
          </View>

          {activePromos.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 8 }}
            >
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {activePromos.map((promo) => {
                  const active = selectedPromo?.id === promo.id;
                  return (
                    <TouchableOpacity
                      key={promo.id}
                      onPress={() => handleTogglePromoChip(promo)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? COLORS.primary : COLORS.border,
                        backgroundColor: active ? COLORS.primaryMuted : COLORS.surfaceSubtle,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: active ? COLORS.primaryDark : COLORS.textSecondary,
                        }}
                      >
                        {promo.code} (
                        {promo.discountType === 'PERCENT'
                          ? `${promo.discountValue}%`
                          : formatCurrency(promo.discountValue)}
                        )
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {promoError && (
            <Text style={{ fontSize: 11, color: COLORS.danger, marginTop: 6 }}>
              {promoError}
            </Text>
          )}

          {discountAmount > 0 && (
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: COLORS.primaryDark,
                marginTop: 6,
              }}
            >
              ✓ Voucher {selectedPromo?.code} aktif — hemat {formatCurrency(discountAmount)}
            </Text>
          )}
        </View>

        <FlatList
          data={cart}
          keyExtractor={(item) => item.product.id.toString()}
          renderItem={renderCartItem}
          scrollEnabled={false}
          contentContainerStyle={cartStyles.listContent}
        />

        <View style={cartStyles.checkoutContainer}>
          {/* Info Pelanggan & Nomor Meja */}
          <Text style={cartStyles.sectionTitle}>Info Pesanan (Opsional)</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <TextInput
              style={{
                flex: 1.5,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 13,
                color: COLORS.textPrimary,
                backgroundColor: COLORS.surfaceSubtle,
              }}
              placeholder="Nama Pelanggan"
              placeholderTextColor={COLORS.textMuted}
              value={customerName}
              onChangeText={setCustomerName}
            />
            <TextInput
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 13,
                color: COLORS.textPrimary,
                backgroundColor: COLORS.surfaceSubtle,
              }}
              placeholder="No. Meja"
              placeholderTextColor={COLORS.textMuted}
              value={tableNumber}
              onChangeText={setTableNumber}
            />
          </View>

          <Text style={cartStyles.sectionTitle}>Pilih Metode Pembayaran</Text>

          <View style={cartStyles.paymentMethodRow}>
            {(['TUNAI', 'QRIS', 'DEBIT'] as PaymentMethod[]).map((method) => {
              const isSelected = paymentMethod === method;
              return (
                <TouchableOpacity
                  key={method}
                  style={[
                    cartStyles.paymentChip,
                    isSelected && cartStyles.paymentChipActive,
                    { borderColor: isSelected ? COLORS.primary : COLORS.border },
                  ]}
                  onPress={() => handleSelectPaymentMethod(method)}
                >
                  <Ionicons
                    name={
                      method === 'TUNAI'
                        ? 'cash-outline'
                        : method === 'QRIS'
                          ? 'qr-code-outline'
                          : 'card-outline'
                    }
                    size={16}
                    color={isSelected ? COLORS.primaryDark : COLORS.textSecondary}
                  />
                  <Text
                    style={[
                      cartStyles.paymentChipText,
                      isSelected && cartStyles.paymentChipTextActive,
                    ]}
                  >
                    {method}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {paymentMethod === 'TUNAI' && (
            <View>
              <Text style={cartStyles.sectionTitle}>Nominal Diterima</Text>

              <View style={cartStyles.quickCashRow}>
                <TouchableOpacity
                  style={cartStyles.quickCashChip}
                  onPress={() => setQuickCash(grandTotal)}
                >
                  <Text style={cartStyles.quickCashText}>Uang Pas</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={cartStyles.quickCashChip}
                  onPress={() => setQuickCash(50000)}
                >
                  <Text style={cartStyles.quickCashText}>50.000</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={cartStyles.quickCashChip}
                  onPress={() => setQuickCash(100000)}
                >
                  <Text style={cartStyles.quickCashText}>100.000</Text>
                </TouchableOpacity>
              </View>

              <View style={cartStyles.cashInputWrapper}>
                <Text style={cartStyles.currencyPrefix}>Rp</Text>
                <TextInput
                  style={cartStyles.cashInput}
                  placeholder="0"
                  keyboardType="numeric"
                  value={cashInput}
                  onChangeText={setCashInput}
                />
              </View>
            </View>
          )}

          <View style={cartStyles.billRow}>
            <Text style={cartStyles.billLabel}>Subtotal</Text>
            <Text style={cartStyles.billValue}>{formatCurrency(subtotal)}</Text>
          </View>

          {discountAmount > 0 && (
            <View style={cartStyles.billRow}>
              <Text style={[cartStyles.billLabel, { color: COLORS.primaryDark }]}>
                Diskon ({selectedPromo?.code})
              </Text>
              <Text style={[cartStyles.billValue, { color: COLORS.primaryDark }]}>
                -{formatCurrency(discountAmount)}
              </Text>
            </View>
          )}

          <View style={cartStyles.billRow}>
            <Text style={cartStyles.billLabel}>PPN (11%)</Text>
            <Text style={cartStyles.billValue}>{formatCurrency(tax)}</Text>
          </View>

          <View style={cartStyles.divider} />

          <View style={cartStyles.totalRow}>
            <Text style={cartStyles.totalLabel}>Total Tagihan</Text>
            <Text style={cartStyles.totalValue}>{formatCurrency(grandTotal)}</Text>
          </View>

          {paymentMethod === 'TUNAI' && (
            <View style={cartStyles.changeRow}>
              <Text style={cartStyles.changeLabel}>Kembalian</Text>
              <Text
                style={[
                  cartStyles.changeValue,
                  {
                    color:
                      cashPaidAmount < grandTotal ? COLORS.danger : COLORS.secondary,
                  },
                ]}
              >
                {cashPaidAmount < grandTotal
                  ? `Kurang ${formatCurrency(grandTotal - cashPaidAmount)}`
                  : formatCurrency(changeAmount)}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[
              cartStyles.payButton,
              (!isPaymentValid || isProcessing) && cartStyles.payButtonDisabled,
              { opacity: isPaymentValid && !isProcessing ? 1 : 0.6 },
            ]}
            disabled={!isPaymentValid || isProcessing}
            onPress={handleProcessCheckout}
            activeOpacity={0.8}
          >
            {isProcessing ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.textLight} />
                <Text style={cartStyles.payButtonText}>
                  Memproses Otorisasi Pembayaran...
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="checkmark-circle" size={20} color={COLORS.textLight} />
                <Text style={cartStyles.payButtonText}>
                  Selesaikan Pembayaran ({formatCurrency(grandTotal)})
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
