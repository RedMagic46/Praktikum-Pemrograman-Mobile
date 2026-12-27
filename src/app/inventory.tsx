import React, { useState, useEffect } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useAuth } from '../context/AuthContext';
import { useCashier } from '../context/CashierContext';
import { Product } from '../types/cashier';
import { formatCurrency, filterProducts } from '../utils/cashierUtils';
import {
  buildBarcodeLabelsPrintHtml,
  generateBarcodeValue,
  getCode128Bars,
} from '../utils/barcodeUtils';
import { inventoryStyles } from '../styles/inventoryStyles';
import { COLORS } from '../styles/posStyles';

export default function InventoryScreen() {
  const { isAdmin } = useAuth();
  const {
    branches,
    activeBranchId,
    activeBranch,
    setActiveBranchId,
    categories,
    products,
    isLoadingData,
    isMutating,
    dataError,
    refreshCatalog,
    addProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
  } = useCashier();

  const params = useLocalSearchParams<{ barcode?: string }>();
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [formName, setFormName] = useState<string>('');
  const [formPrice, setFormPrice] = useState<string>('');
  const [formStock, setFormStock] = useState<string>('');
  const [formCategoryId, setFormCategoryId] = useState<number>(0);
  const [formDescription, setFormDescription] = useState<string>('');
  const [formBarcode, setFormBarcode] = useState<string>('');
  const [formImageUri, setFormImageUri] = useState<string | undefined>(undefined);

  const [barcodePreviewProduct, setBarcodePreviewProduct] = useState<Product | null>(null);
  const [isPrintingBarcode, setIsPrintingBarcode] = useState<boolean>(false);

  const totalMenuCount: number = products.length;
  const totalPhysicalStock: number = products.reduce((sum, p) => sum + p.stock, 0);
  const lowStockCount: number = products.filter((p) => p.stock < 15).length;
  const productsWithBarcode = products.filter((p) => Boolean(p.barcode?.trim()));

  const [filteredProducts, setFilteredProducts] = useState<Product[]>(products);

  useEffect(() => {
    setFilteredProducts(filterProducts(products, 'Semua', searchQuery));
  }, [products, searchQuery]);

  useEffect(() => {
    if (isAdmin && typeof params.barcode === 'string' && params.barcode.trim().length > 0) {
      setEditingProduct(null);
      setFormName('');
      setFormPrice('');
      setFormStock('');
      setFormCategoryId(categories[0]?.id ?? 0);
      setFormDescription('');
      setFormBarcode(params.barcode.trim());
      setFormImageUri(undefined);
      setModalVisible(true);
    }
  }, [isAdmin, params.barcode, categories]);

  if (!isAdmin) {
    return (
      <SafeAreaView
        edges={['left', 'right', 'bottom']}
        style={[
          inventoryStyles.container,
          { justifyContent: 'center', alignItems: 'center', padding: 24 },
        ]}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: COLORS.dangerLight,
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <Ionicons name="lock-closed" size={34} color={COLORS.danger} />
        </View>
        <Text style={{ fontSize: 18, fontWeight: '800', color: COLORS.textPrimary }}>
          Akses Khusus Admin
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: COLORS.textSecondary,
            textAlign: 'center',
            marginTop: 6,
            marginBottom: 20,
          }}
        >
          Halaman Inventory hanya dapat diakses oleh akun dengan role Admin. Hubungi Admin jika perlu memperbarui stok atau menu.
        </Text>
        <TouchableOpacity
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: COLORS.primary,
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderRadius: 12,
          }}
          onPress={() => router.replace('/')}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textLight} />
          <Text style={{ color: COLORS.textLight, fontWeight: '700', fontSize: 14 }}>
            Kembali ke Katalog
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  function handleOpenAddModal(): void {
    setEditingProduct(null);
    setFormName('');
    setFormPrice('');
    setFormStock('');
    setFormCategoryId(categories[0]?.id ?? 0);
    setFormDescription('');
    setFormBarcode('');
    setFormImageUri(undefined);
    setModalVisible(true);
  }

  function handleOpenEditModal(product: Product): void {
    setEditingProduct(product);
    setFormName(product.name);
    setFormPrice(product.price.toString());
    setFormStock(product.stock.toString());
    setFormCategoryId(product.categoryId);
    setFormDescription(product.description);
    setFormBarcode(product.barcode ?? '');
    setFormImageUri(product.imageUri);
    setModalVisible(true);
  }

  async function handlePickImage(): Promise<void> {
    const { status, canAskAgain } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Izin Galeri Ditolak',
        'Izinkan KasirKu mengakses galeri foto untuk menambahkan gambar menu.',
        canAskAgain
          ? [{ text: 'OK' }]
          : [
              { text: 'Batal', style: 'cancel' },
              { text: 'Buka Pengaturan', onPress: () => Linking.openSettings() },
            ]
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled && result.assets.length > 0) {
      setFormImageUri(result.assets[0].uri);
    }
  }

  async function handleSaveProduct(): Promise<void> {
    if (!formName.trim()) {
      Alert.alert('Data Belum Lengkap', 'Nama produk wajib diisi.');
      return;
    }

    const selectedCategoryObj = categories.find((c) => c.id === formCategoryId);
    if (!selectedCategoryObj) {
      Alert.alert('Kategori Belum Tersedia', 'Pilih kategori menu terlebih dahulu.');
      return;
    }

    const priceNum = parseFloat(formPrice.replace(/[^0-9]/g, '')) || 0;
    const rawStockDigits = formStock.replace(/[^0-9]/g, '');
    if (!rawStockDigits) {
      Alert.alert('Stok Belum Diisi', 'Jumlah stok produk wajib diisi (minimal 0).');
      return;
    }
    const stockNum = parseInt(rawStockDigits, 10);

    if (priceNum <= 0) {
      Alert.alert('Harga Tidak Valid', 'Harga produk harus lebih dari Rp 0.');
      return;
    }

    try {
      if (editingProduct) {
        await updateProduct({
          ...editingProduct,
          categoryId: selectedCategoryObj.id,
          category: selectedCategoryObj.name,
          name: formName.trim(),
          price: priceNum,
          stock: stockNum,
          description: formDescription.trim(),
          barcode: formBarcode.trim() || undefined,
          imageUri: formImageUri,
        });
        Alert.alert('Sukses', `Menu "${formName.trim()}" berhasil diperbarui.`);
      } else {
        await addProduct({
          categoryId: selectedCategoryObj.id,
          category: selectedCategoryObj.name,
          name: formName.trim(),
          price: priceNum,
          stock: stockNum,
          description: formDescription.trim(),
          barcode: formBarcode.trim() || undefined,
          imageUri: formImageUri,
          iconName:
            selectedCategoryObj.name === 'Minuman'
              ? 'cafe-outline'
              : selectedCategoryObj.name === 'Snack'
                ? 'fast-food'
                : selectedCategoryObj.name === 'Paket'
                  ? 'gift-outline'
                  : 'restaurant',
        });
        Alert.alert('Sukses', `Menu "${formName.trim()}" berhasil ditambahkan.`);
      }
      setModalVisible(false);
    } catch (error) {
      Alert.alert(
        'Gagal Menyimpan',
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan ke Supabase.'
      );
    }
  }

  function confirmDeleteProduct(product: Product): void {
    Alert.alert(
      'Hapus Menu',
      `Yakin ingin menghapus menu "${product.name}" dari seluruh cabang?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void deleteProduct(product.id).catch((error: unknown) => {
              Alert.alert(
                'Gagal Menghapus',
                error instanceof Error ? error.message : 'Terjadi kesalahan.'
              );
            });
          },
        },
      ]
    );
  }

  function handleAdjustStock(productId: number, delta: number): void {
    void adjustStock(productId, delta).catch((error: unknown) => {
      Alert.alert(
        'Gagal Mengubah Stok',
        error instanceof Error ? error.message : 'Terjadi kesalahan.'
      );
    });
  }

  async function handlePrintBarcodeLabels(targetProducts: Product[]): Promise<void> {
    const printable = targetProducts.filter((p) => Boolean(p.barcode?.trim()));
    if (printable.length === 0) {
      Alert.alert(
        'Belum Ada Barcode',
        'Tambahkan atau auto-generate barcode pada produk terlebih dahulu.'
      );
      return;
    }

    try {
      setIsPrintingBarcode(true);
      const html = buildBarcodeLabelsPrintHtml(printable);
      await Print.printAsync({ html });
    } catch (error) {
      Alert.alert(
        'Gagal Mencetak Barcode',
        error instanceof Error ? error.message : 'Terjadi kesalahan saat membuka dialog cetak.'
      );
    } finally {
      setIsPrintingBarcode(false);
    }
  }

  async function handleShareBarcodePdf(targetProducts: Product[]): Promise<void> {
    const printable = targetProducts.filter((p) => Boolean(p.barcode?.trim()));
    if (printable.length === 0) {
      return;
    }

    try {
      setIsPrintingBarcode(true);
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Berbagi Tidak Didukung', 'Perangkat tidak mendukung fitur berbagi file.');
        return;
      }

      const html = buildBarcodeLabelsPrintHtml(printable);
      const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });

      let shareUri = uri;
      if (base64) {
        const fileName =
          printable.length === 1
            ? `Barcode_${printable[0].barcode?.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
            : `Label_Barcode_KasirKu_${Date.now()}.pdf`;
        const pdfFile = new File(Paths.cache, fileName);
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
        dialogTitle: 'Bagikan Label Barcode',
      });
    } catch (error) {
      Alert.alert(
        'Gagal Membagikan PDF',
        error instanceof Error ? error.message : 'Terjadi kesalahan saat membuat PDF barcode.'
      );
    } finally {
      setIsPrintingBarcode(false);
    }
  }

  function renderInventoryItem({ item }: { item: Product }) {
    const isCritical = item.stock <= 10;

    return (
      <View style={inventoryStyles.inventoryCard}>
        <View style={inventoryStyles.cardTopRow}>
          <View style={inventoryStyles.iconBox}>
            {item.imageUri ? (
              <Image
                source={{ uri: item.imageUri }}
                style={{ width: 44, height: 44, borderRadius: 8 }}
                resizeMode="cover"
                accessibilityLabel={item.name}
              />
            ) : (
              <Ionicons name={item.iconName as any} size={24} color={COLORS.primary} />
            )}
          </View>

          <View style={inventoryStyles.cardMainInfo}>
            <Text style={inventoryStyles.cardCategory}>[{item.category}]</Text>
            <Text style={inventoryStyles.cardTitle}>{item.name}</Text>
            <Text style={inventoryStyles.cardPrice}>{formatCurrency(item.price)}</Text>
            {item.barcode ? (
              <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>
                Barcode: {item.barcode}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={inventoryStyles.cardControlsRow}>
          <View style={inventoryStyles.stockControl}>
            <TouchableOpacity
              style={inventoryStyles.stockBtn}
              onPress={() => handleAdjustStock(item.id, -1)}
              activeOpacity={0.7}
            >
              <Ionicons name="remove" size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>

            <Text
              style={[
                inventoryStyles.stockNumber,
                { color: isCritical ? COLORS.danger : COLORS.textPrimary },
              ]}
            >
              {item.stock}
            </Text>

            <TouchableOpacity
              style={inventoryStyles.stockBtn}
              onPress={() => handleAdjustStock(item.id, 1)}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={16} color={COLORS.primary} />
            </TouchableOpacity>
          </View>

          <View style={inventoryStyles.actionBtnsRow}>
            {item.barcode ? (
              <TouchableOpacity
                style={[
                  inventoryStyles.editBtn,
                  { backgroundColor: COLORS.secondaryLight, borderColor: '#BAE6FD' },
                ]}
                onPress={() => setBarcodePreviewProduct(item)}
                activeOpacity={0.8}
              >
                <Ionicons name="barcode-outline" size={14} color={COLORS.secondary} />
                <Text style={[inventoryStyles.editBtnText, { color: COLORS.secondary }]}>
                  Barcode
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={inventoryStyles.editBtn}
              onPress={() => handleOpenEditModal(item)}
              activeOpacity={0.8}
            >
              <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
              <Text style={inventoryStyles.editBtnText}>Edit</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={inventoryStyles.deleteBtn}
              onPress={() => confirmDeleteProduct(item)}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={inventoryStyles.container} edges={['left', 'right', 'bottom']}>
      {/* Pemilih Cabang Aktif (Admin mengatur stok per cabang) */}
      {branches.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: COLORS.textSecondary,
              marginBottom: 6,
            }}
          >
            Kelola Stok Cabang: {activeBranch?.name ?? '-'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {branches.map((branch) => {
                const isSelected = branch.id === activeBranchId;
                return (
                  <TouchableOpacity
                    key={branch.id}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? COLORS.primary : COLORS.border,
                      backgroundColor: isSelected ? COLORS.primaryMuted : COLORS.surface,
                    }}
                    onPress={() => setActiveBranchId(branch.id)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={{
                        fontSize: 12,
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
        </View>
      )}

      {/* Kartu Ringkasan Stok */}
      <View style={inventoryStyles.statsContainer}>
        <View style={inventoryStyles.statCard}>
          <Text style={inventoryStyles.statLabel}>Total Menu</Text>
          <Text style={inventoryStyles.statValue}>{totalMenuCount}</Text>
        </View>
        <View style={inventoryStyles.statCard}>
          <Text style={inventoryStyles.statLabel}>Stok Cabang</Text>
          <Text style={inventoryStyles.statValue}>{totalPhysicalStock}</Text>
        </View>
        <View
          style={[
            inventoryStyles.statCard,
            { backgroundColor: lowStockCount > 0 ? '#FEF2F2' : COLORS.surfaceSubtle },
          ]}
        >
          <Text
            style={[
              inventoryStyles.statLabel,
              { color: lowStockCount > 0 ? COLORS.danger : COLORS.textSecondary },
            ]}
          >
            Stok &lt; 15
          </Text>
          <Text
            style={[
              inventoryStyles.statValue,
              { color: lowStockCount > 0 ? COLORS.danger : COLORS.textPrimary },
            ]}
          >
            {lowStockCount}
          </Text>
        </View>
      </View>

      {/* Toolbar Pencarian, Print Semua Barcode, & Tambah Menu */}
      <View style={inventoryStyles.toolbar}>
        <View style={inventoryStyles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            style={inventoryStyles.searchInput}
            placeholder="Cari menu di inventory..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        <TouchableOpacity
          style={inventoryStyles.addMenuBtn}
          onPress={handleOpenAddModal}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={18} color={COLORS.textLight} />
          <Text style={inventoryStyles.addMenuBtnText}>Menu Baru</Text>
        </TouchableOpacity>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 16,
          marginBottom: 8,
        }}
      >
        <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
          {productsWithBarcode.length} menu memiliki barcode
        </Text>
        <TouchableOpacity
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: COLORS.secondaryLight,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#BAE6FD',
            opacity: isPrintingBarcode || productsWithBarcode.length === 0 ? 0.55 : 1,
          }}
          disabled={isPrintingBarcode || productsWithBarcode.length === 0}
          onPress={() => void handlePrintBarcodeLabels(productsWithBarcode)}
          activeOpacity={0.8}
        >
          <Ionicons name="print-outline" size={14} color={COLORS.secondary} />
          <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.secondary }}>
            Cetak Semua Barcode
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
            {dataError} Ketuk untuk coba lagi.
          </Text>
        </TouchableOpacity>
      )}

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderInventoryItem}
        contentContainerStyle={inventoryStyles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoadingData ? (
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={{ marginTop: 8, fontSize: 13, color: COLORS.textMuted }}>
                Memuat inventory dari Supabase...
              </Text>
            </View>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              <Ionicons name="cube-outline" size={40} color={COLORS.textMuted} />
              <Text style={{ marginTop: 8, fontSize: 13, color: COLORS.textMuted }}>
                Belum ada menu di Supabase.
              </Text>
            </View>
          )
        }
      />

      {/* Modal Form Tambah / Edit Produk */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={inventoryStyles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={inventoryStyles.modalContent}>
            <View style={inventoryStyles.modalHeader}>
              <Text style={inventoryStyles.modalTitle}>
                {editingProduct ? 'Edit Menu Kasir' : 'Tambah Menu Baru'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={inventoryStyles.formGroup}>
                <Text style={inventoryStyles.formLabel}>Nama Menu / Produk</Text>
                <TextInput
                  style={inventoryStyles.formInput}
                  placeholder="Contoh: Es Kopi Susu Aren"
                  value={formName}
                  onChangeText={setFormName}
                />
              </View>

              <View style={inventoryStyles.formGroup}>
                <Text style={inventoryStyles.formLabel}>Kategori</Text>
                <View style={inventoryStyles.categoryChipRow}>
                  {categories.map((cat) => {
                    const isSelected = formCategoryId === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          inventoryStyles.modalCategoryChip,
                          isSelected && inventoryStyles.modalCategoryChipActive,
                        ]}
                        onPress={() => setFormCategoryId(cat.id)}
                      >
                        <Text
                          style={[
                            inventoryStyles.modalCategoryChipText,
                            isSelected && inventoryStyles.modalCategoryChipTextActive,
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[inventoryStyles.formGroup, { flex: 1 }]}>
                  <Text style={inventoryStyles.formLabel}>Harga (Rp)</Text>
                  <TextInput
                    style={inventoryStyles.formInput}
                    placeholder="15000"
                    keyboardType="numeric"
                    value={formPrice}
                    onChangeText={setFormPrice}
                  />
                </View>

                <View style={[inventoryStyles.formGroup, { flex: 1 }]}>
                  <Text style={inventoryStyles.formLabel}>
                    Stok ({activeBranch?.name ?? 'Cabang'})
                  </Text>
                  <TextInput
                    style={inventoryStyles.formInput}
                    placeholder="20"
                    keyboardType="numeric"
                    value={formStock}
                    onChangeText={setFormStock}
                  />
                </View>
              </View>

              <View style={inventoryStyles.formGroup}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                  }}
                >
                  <Text style={[inventoryStyles.formLabel, { marginBottom: 0 }]}>
                    Barcode Produk (Opsional)
                  </Text>
                  <TouchableOpacity
                    onPress={() => setFormBarcode(generateBarcodeValue(editingProduct?.id))}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="sparkles-outline" size={14} color={COLORS.secondary} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.secondary }}>
                      Auto-Generate
                    </Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={inventoryStyles.formInput}
                  placeholder="Contoh: 899000112345"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={formBarcode}
                  onChangeText={setFormBarcode}
                />
              </View>

              <View style={inventoryStyles.formGroup}>
                <Text style={inventoryStyles.formLabel}>Deskripsi Singkat</Text>
                <TextInput
                  style={[inventoryStyles.formInput, inventoryStyles.formInputMultiline]}
                  placeholder="Keterangan rasa, porsi, atau bahan..."
                  multiline
                  numberOfLines={3}
                  value={formDescription}
                  onChangeText={setFormDescription}
                />
              </View>

              <View style={inventoryStyles.formGroup}>
                <Text style={inventoryStyles.formLabel}>Foto Menu (Opsional)</Text>
                {formImageUri ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: COLORS.surfaceSubtle,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    }}
                  >
                    <Image
                      source={{ uri: formImageUri }}
                      style={{ width: 68, height: 68, borderRadius: 10 }}
                      resizeMode="cover"
                    />
                    <View style={{ flex: 1, gap: 8 }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        onPress={handlePickImage}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="image-outline" size={16} color={COLORS.primary} />
                        <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.primary }}>
                          Ganti Foto
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        onPress={() => setFormImageUri(undefined)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                        <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.danger }}>
                          Hapus Foto
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: COLORS.border,
                      backgroundColor: COLORS.surfaceSubtle,
                    }}
                    onPress={handlePickImage}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="images-outline" size={18} color={COLORS.primary} />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: COLORS.textSecondary }}>
                      Pilih Foto dari Galeri
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={inventoryStyles.modalActions}>
                <TouchableOpacity
                  style={inventoryStyles.cancelBtn}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={inventoryStyles.cancelBtnText}>Batal</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[inventoryStyles.saveBtn, isMutating && { opacity: 0.65 }]}
                  onPress={() => void handleSaveProduct()}
                  disabled={isMutating}
                  activeOpacity={0.8}
                >
                  {isMutating ? (
                    <ActivityIndicator size="small" color={COLORS.textLight} />
                  ) : (
                    <Text style={inventoryStyles.saveBtnText}>
                      {editingProduct ? 'Simpan Perubahan' : 'Tambahkan Menu'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Pratinjau & Cetak Barcode Code 128 */}
      <Modal
        visible={Boolean(barcodePreviewProduct)}
        transparent
        animationType="fade"
        onRequestClose={() => setBarcodePreviewProduct(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: COLORS.surface,
              borderRadius: 20,
              padding: 20,
              width: '100%',
              maxWidth: 380,
              borderWidth: 1,
              borderColor: COLORS.border,
            }}
          >
            <View style={inventoryStyles.modalHeader}>
              <Text style={inventoryStyles.modalTitle}>Label Barcode</Text>
              <TouchableOpacity onPress={() => setBarcodePreviewProduct(null)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {barcodePreviewProduct && (
              <>
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: '800',
                    color: COLORS.textPrimary,
                    textAlign: 'center',
                  }}
                >
                  {barcodePreviewProduct.name}
                </Text>
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '700',
                    color: COLORS.primaryDark,
                    textAlign: 'center',
                    marginTop: 2,
                    marginBottom: 12,
                  }}
                >
                  {formatCurrency(barcodePreviewProduct.price)}
                </Text>

                <View
                  style={{
                    minHeight: 152,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: '#FFFFFF',
                    justifyContent: 'center',
                    alignItems: 'center',
                    paddingVertical: 18,
                    paddingHorizontal: 16,
                  }}
                >
                  {(() => {
                    const code = barcodePreviewProduct.barcode ?? '';
                    const bars = getCode128Bars(code);
                    return (
                      <View
                        style={{
                          width: '100%',
                          maxWidth: 320,
                          height: 92,
                          flexDirection: 'row',
                          alignItems: 'stretch',
                          backgroundColor: '#FFFFFF',
                          paddingHorizontal: 14,
                        }}
                        accessibilityLabel={`Barcode ${code}`}
                      >
                        {bars.map((bar, index) => (
                          <View
                            key={`${index}-${bar.units}`}
                            style={{
                              flex: bar.units,
                              backgroundColor: bar.isBar ? '#000000' : '#FFFFFF',
                            }}
                          />
                        ))}
                      </View>
                    );
                  })()}
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
                      marginTop: 8,
                      fontWeight: '700',
                      fontSize: 15,
                      letterSpacing: 2,
                      color: '#000000',
                    }}
                    selectable
                  >
                    {barcodePreviewProduct.barcode}
                  </Text>
                </View>

                <Text
                  style={{
                    fontSize: 11,
                    color: COLORS.textMuted,
                    textAlign: 'center',
                    marginTop: 8,
                    marginBottom: 16,
                  }}
                >
                  Arahkan kamera kasir (Scan Barcode) ke barcode ini atau cetak sebagai stiker PDF.
                </Text>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    style={[
                      inventoryStyles.saveBtn,
                      {
                        flex: 1,
                        flexDirection: 'row',
                        gap: 6,
                        justifyContent: 'center',
                        alignItems: 'center',
                      },
                    ]}
                    disabled={isPrintingBarcode}
                    onPress={() => void handlePrintBarcodeLabels([barcodePreviewProduct])}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="print-outline" size={16} color={COLORS.textLight} />
                    <Text style={inventoryStyles.saveBtnText}>Cetak</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      inventoryStyles.cancelBtn,
                      {
                        flex: 1,
                        flexDirection: 'row',
                        gap: 6,
                        justifyContent: 'center',
                        alignItems: 'center',
                      },
                    ]}
                    disabled={isPrintingBarcode}
                    onPress={() => void handleShareBarcodePdf([barcodePreviewProduct])}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="share-outline" size={16} color={COLORS.textPrimary} />
                    <Text style={inventoryStyles.cancelBtnText}>PDF</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
