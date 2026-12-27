import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useCashier } from '../context/CashierContext';
import { useAuth } from '../context/AuthContext';
import { CategoryItem, Product, ProductCategory } from '../types/cashier';
import {
  formatCurrency,
  filterProducts,
  calculateSubtotal,
  calculateTotalItems,
} from '../utils/cashierUtils';
import { posStyles, COLORS } from '../styles/posStyles';

const ALL_CATEGORY_CHIP: CategoryItem = {
  id: 0,
  name: 'Semua',
  icon: 'apps-outline',
};

export default function CashierCatalogScreen() {
  const {
    branches,
    activeBranch,
    activeBranchId,
    setActiveBranchId,
    categories,
    products,
    cart,
    isLoadingData,
    dataError,
    refreshCatalog,
    addToCart,
  } = useCashier();
  const { cashierName, cashierEmail, role, isAdmin, signOut, isSubmitting } = useAuth();
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [isConfirmingSignOut, setIsConfirmingSignOut] = useState(false);

  const params = useLocalSearchParams<{ category?: ProductCategory }>();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>(
    (params.category as ProductCategory) || 'Semua'
  );

  useEffect(() => {
    if (params.category) {
      setSelectedCategory(params.category);
    }
  }, [params.category]);

  const categoryChips = useMemo<CategoryItem[]>(
    () => [ALL_CATEGORY_CHIP, ...categories],
    [categories]
  );

  const filteredProducts = useMemo((): Product[] => {
    return filterProducts(products, selectedCategory, searchQuery);
  }, [products, selectedCategory, searchQuery]);

  function handleSelectCategory(categoryName: ProductCategory): void {
    setSelectedCategory(categoryName);
    router.setParams({ category: categoryName });
  }

  const totalCartItems: number = calculateTotalItems(cart);
  const cartSubtotal: number = calculateSubtotal(cart);

  function renderProductItem({ item }: { item: Product }) {
    const isLowStock = item.stock <= 12;
    const isOutOfStock = item.stock <= 0;
    const cartEntry = cart.find((c) => c.product.id === item.id);
    const inCartQty = cartEntry?.quantity ?? 0;
    const isAtMaxStock = !isOutOfStock && inCartQty >= item.stock;
    const isAddDisabled = isOutOfStock || isAtMaxStock;

    return (
      <View style={posStyles.productCard}>
        <View style={posStyles.productIconBox}>
          {item.imageUri ? (
            <Image
              source={{ uri: item.imageUri }}
              style={{
                width: 54,
                height: 54,
                borderRadius: 10,
              }}
              resizeMode="cover"
              accessibilityLabel={item.name}
            />
          ) : (
            <Ionicons name={item.iconName as any} size={30} color={COLORS.primary} />
          )}
        </View>

        <View style={posStyles.productDetails}>
          <Text style={posStyles.productCategoryTag}>[{item.category}]</Text>
          <Text style={posStyles.productName}>{item.name}</Text>
          <Text style={posStyles.productDescription} numberOfLines={2}>
            {item.description}
          </Text>

          <View style={posStyles.productBottomRow}>
            <Text style={posStyles.productPrice}>
              {formatCurrency(item.price)}
            </Text>

            <View
              style={[
                posStyles.stockBadge,
                {
                  backgroundColor: isLowStock ? '#FEE2E2' : '#ECFDF5',
                  borderColor: isLowStock ? '#FCA5A5' : '#A7F3D0',
                  borderWidth: 1,
                },
              ]}
            >
              <Text
                style={[
                  posStyles.stockText,
                  { color: isLowStock ? '#DC2626' : '#059669' },
                ]}
              >
                {isOutOfStock
                  ? 'Habis'
                  : isAtMaxStock
                    ? `Maks (${item.stock})`
                    : isLowStock
                      ? `Sisa: ${item.stock}`
                      : `Stok: ${item.stock}`}
              </Text>
            </View>
          </View>
        </View>

        {/* Tombol Tambah ke Keranjang */}
        <TouchableOpacity
          style={[
            posStyles.addButton,
            isAddDisabled && { backgroundColor: COLORS.textMuted, opacity: 0.55 },
          ]}
          activeOpacity={0.7}
          disabled={isAddDisabled}
          onPress={() => addToCart(item)}
          accessibilityRole="button"
          accessibilityLabel={
            isOutOfStock
              ? `${item.name} sedang habis`
              : isAtMaxStock
                ? `Jumlah ${item.name} sudah mencapai batas stok`
                : `Tambah ${item.name} ke keranjang`
          }
        >
          <Ionicons
            name={isAddDisabled ? 'ban-outline' : 'add'}
            size={isAddDisabled ? 20 : 24}
            color={COLORS.textLight}
          />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={posStyles.container} edges={['top', 'left', 'right']}>
      {/* Header Aplikasi KasirKu */}
      <View style={posStyles.header}>
        <View style={posStyles.headerTop}>
          <View style={posStyles.brandRow}>
            <View style={posStyles.brandIconWrapper}>
              <Ionicons name="storefront" size={24} color={COLORS.primary} />
            </View>
            <View>
              <Text style={posStyles.brandTitle}>KasirKu</Text>
              <Text style={posStyles.brandSubtitle}>
                {activeBranch ? activeBranch.name : 'Point of Sales Multi-Cabang'}
              </Text>
            </View>
          </View>

          {/* Aksi Header: Tombol Inventory (khusus Admin) & Profil */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {isAdmin && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: COLORS.surfaceSubtle,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  gap: 5,
                }}
                onPress={() => router.push('/inventory')}
                activeOpacity={0.7}
              >
                <Ionicons name="cube-outline" size={16} color={COLORS.primary} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.textPrimary }}>
                  Inventory
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={posStyles.badgeOnline} onPress={() => setProfileModalVisible(true)} activeOpacity={0.8}>
              <View style={posStyles.badgeDot} />
              <Text style={posStyles.badgeText}>{cashierName}</Text>
              <Ionicons name="chevron-down" size={12} color={COLORS.primaryDark} style={{ marginLeft: 3 }} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Input Bar */}
        <View style={posStyles.searchContainer}>
          <Ionicons
            name="search-outline"
            size={20}
            color={COLORS.textMuted}
            style={posStyles.searchIcon}
          />
          <TextInput
            style={posStyles.searchInput}
            placeholder="Cari menu di katalog..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={posStyles.clearButton}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Aksi Perangkat: Scan Barcode & Lokasi GPS */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: COLORS.primaryMuted,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: COLORS.primaryLight,
              gap: 6,
            }}
            onPress={() => router.push('/scanner')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Buka Scan Barcode"
          >
            <Ionicons name="barcode-outline" size={17} color={COLORS.primaryDark} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primaryDark }}>
              Scan Barcode
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: COLORS.secondaryLight,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#BAE6FD',
              gap: 6,
            }}
            onPress={() => router.push('/location')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Buka Lokasi Perangkat"
          >

            <Ionicons name="location-outline" size={17} color={COLORS.secondary} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.secondary }}>
              Cabang & Peta
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: COLORS.surfaceSubtle,
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: COLORS.border,
              gap: 5,
            }}
            onPress={() => router.push('/transactions')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Buka Riwayat Transaksi"
          >
            <Ionicons name="receipt-outline" size={16} color={COLORS.primaryDark} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primaryDark }}>
              Riwayat Transaksi
            </Text>
          </TouchableOpacity>

          {isAdmin && (
            <TouchableOpacity
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.surfaceSubtle,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: COLORS.border,
                gap: 5,
              }}
              onPress={() => router.push('/users')}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Kelola User"
            >
              <Ionicons name="people-outline" size={16} color={COLORS.secondary} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.secondary }}>
                Kelola User
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {isAdmin && branches.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginTop: 8 }}
          >
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {branches.map((branch) => {
                const isSelected = branch.id === activeBranchId;
                return (
                  <TouchableOpacity
                    key={branch.id}
                    onPress={() => setActiveBranchId(branch.id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? COLORS.primary : COLORS.border,
                      backgroundColor: isSelected ? COLORS.primaryMuted : COLORS.surface,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: isSelected ? COLORS.primaryDark : COLORS.textSecondary,
                      }}
                    >
                      {branch.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>

      {/* Filter Kategori Menu Menggunakan .map() Loop */}
      <View style={posStyles.categorySection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={posStyles.categoryListContent}
        >
          {categoryChips.map((category) => {
            const isSelected = selectedCategory === category.name;
            return (
              <TouchableOpacity
                key={category.id}
                style={[
                  posStyles.categoryChip,
                  isSelected && posStyles.categoryChipActive,
                  // Contoh Inline Style untuk efek bayangan/highlight ketika dipilih
                  {
                    transform: [{ scale: isSelected ? 1.02 : 1 }],
                  },
                ]}
                onPress={() => handleSelectCategory(category.name)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={category.icon as any}
                  size={16}
                  color={isSelected ? COLORS.textLight : COLORS.textSecondary}
                />
                <Text
                  style={[
                    posStyles.categoryChipText,
                    isSelected && posStyles.categoryChipTextActive,
                  ]}
                >
                  {category.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Header Katalog Info */}
      <View style={posStyles.catalogHeader}>
        <View>
          <Text style={posStyles.catalogTitle}>Daftar Menu</Text>
          <Text style={posStyles.catalogCount}>
            {filteredProducts.length} Item Ditampilkan
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void refreshCatalog()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Muat ulang data Supabase"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 6 }}
        >
          {isLoadingData ? (
            <ActivityIndicator size="small" color={COLORS.secondary} />
          ) : (
            <Ionicons
              name={dataError ? 'alert-circle-outline' : 'refresh'}
              size={17}
              color={dataError ? COLORS.danger : COLORS.secondary}
            />
          )}
          <Text style={{ color: COLORS.secondary, fontSize: 11, fontWeight: '700' }}>
            Muat Ulang
          </Text>
        </TouchableOpacity>
      </View>

      {dataError && (
        <TouchableOpacity
          onPress={() => void refreshCatalog()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginHorizontal: 16,
            marginBottom: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: COLORS.dangerLight,
          }}
        >
          <Ionicons name="warning-outline" size={16} color={COLORS.danger} />
          <Text style={{ flex: 1, marginLeft: 7, color: COLORS.danger, fontSize: 12 }}>
            {dataError} Ketuk untuk mencoba lagi.
          </Text>
        </TouchableOpacity>
      )}

      {/* FlatList Produk Kasir */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderProductItem}
        contentContainerStyle={posStyles.productListContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={posStyles.emptyState}>
            <Ionicons name="search" size={48} color={COLORS.textMuted} />
            <Text style={posStyles.emptyStateTitle}>Menu Tidak Ditemukan</Text>
            <Text style={posStyles.emptyStateSubtitle}>
              Coba gunakan kata kunci lain atau pilih kategori Semua.
            </Text>
          </View>
        }
      />

      {/* Floating Cart Bar (Muncul ketika keranjang ada isinya) */}
      {totalCartItems > 0 && (
        <View style={posStyles.floatingCartBar}>
          <View style={posStyles.floatingCartLeft}>
            <View style={posStyles.floatingCartBadge}>
              <Text style={posStyles.floatingCartCount}>{totalCartItems}</Text>
            </View>
            <View>
              <Text style={posStyles.floatingCartLabel}>Total Belanja</Text>
              <Text style={posStyles.floatingCartTotal}>
                {formatCurrency(cartSubtotal)}
              </Text>
            </View>
          </View>

          {/* Penerapan router.push(): Menavigasi ke layar Keranjang & Pembayaran */}
          <TouchableOpacity
            style={posStyles.floatingCartButton}
            onPress={() => router.push('/cart')}
            activeOpacity={0.8}
          >
            <Text style={posStyles.floatingCartButtonText}>Bayar Sekarang</Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.textLight} />
          </TouchableOpacity>
        </View>
      )}
      {/* Modal Profil Kasir & Sign Out (Supabase Auth) */}
      <Modal
        visible={profileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setProfileModalVisible(false);
          setIsConfirmingSignOut(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: COLORS.surface,
              borderRadius: 20,
              padding: 24,
              width: '100%',
              maxWidth: 360,
              borderWidth: 1,
              borderColor: COLORS.border,
            }}
          >
            <View style={{ alignItems: 'center', marginBottom: 16 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: COLORS.primaryLight,
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <Ionicons name="person" size={28} color={COLORS.primary} />
              </View>
              <Text style={{ fontSize: 18, fontWeight: '800', color: COLORS.textPrimary }}>
                {cashierName}
              </Text>
              {cashierEmail ? (
                <Text style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 2 }}>
                  {cashierEmail}
                </Text>
              ) : null}
            </View>

            <View
              style={{
                backgroundColor: COLORS.surfaceSubtle,
                borderRadius: 12,
                padding: 12,
                marginBottom: 20,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Role</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: isAdmin ? COLORS.secondary : COLORS.primaryDark }}>
                  {role === 'admin' ? 'Admin' : 'Kasir'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Cabang</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.textPrimary }}>
                  {activeBranch ? activeBranch.name : '-'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Status Sesi</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.primary }} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primaryDark }}>Aktif</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Otorisasi</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.textPrimary }}>Supabase Auth</Text>
              </View>
            </View>

            {isConfirmingSignOut ? (
              <View
                style={{
                  backgroundColor: COLORS.dangerLight,
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 16,
                  borderWidth: 1,
                  borderColor: '#FCA5A5',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.danger, marginBottom: 4 }}>
                  Konfirmasi Keluar Sesi
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.danger, marginBottom: 12 }}>
                  Apakah Anda yakin ingin keluar dari akun kasir ini?
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: 8,
                      backgroundColor: COLORS.surface,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    }}
                    onPress={() => setIsConfirmingSignOut(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.textSecondary }}>Batal</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: 8,
                      backgroundColor: COLORS.danger,
                      alignItems: 'center',
                      flexDirection: 'row',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                    disabled={isSubmitting}
                    onPress={async () => {
                      setIsConfirmingSignOut(false);
                      setProfileModalVisible(false);
                      await signOut();
                      router.replace('/(auth)/login');
                    }}
                    activeOpacity={0.8}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator size="small" color={COLORS.textLight} />
                    ) : (
                      <>
                        <Ionicons name="log-out-outline" size={15} color={COLORS.textLight} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.textLight }}>Ya, Keluar</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: COLORS.surfaceSubtle,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: COLORS.border,
                  }}
                  onPress={() => {
                    setProfileModalVisible(false);
                    setIsConfirmingSignOut(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.textSecondary }}>Tutup</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    flex: 1.2,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: COLORS.danger,
                    flexDirection: 'row',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: 6,
                  }}
                  disabled={isSubmitting}
                  onPress={() => setIsConfirmingSignOut(true)}
                  activeOpacity={0.8}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color={COLORS.textLight} />
                  ) : (
                    <>
                      <Ionicons name="log-out-outline" size={16} color={COLORS.textLight} />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.textLight }}>Keluar</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}