import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Image,
  Linking,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useCashier } from '../context/CashierContext';
import { Product, ProductCategory } from '../types/cashier';
import { formatCurrency, filterProducts } from '../utils/cashierUtils';
import { CATEGORIES } from '../data/products';
import { fetchFakeStoreProducts } from '../data/fakeStoreApi';
import { inventoryStyles } from '../styles/inventoryStyles';
import { COLORS } from '../styles/posStyles';

export default function InventoryScreen() {
  const { products, addProduct, updateProduct, deleteProduct, adjustStock, syncApiProducts } =
    useCashier();

  function handleGoBack(): void {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('Semua');

  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [formName, setFormName] = useState<string>('');
  const [formPrice, setFormPrice] = useState<string>('');
  const [formStock, setFormStock] = useState<string>('');
  const [formCategory, setFormCategory] = useState<ProductCategory>('Makanan');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formImageUri, setFormImageUri] = useState<string | undefined>(undefined);

  const totalMenuCount: number = products.length;
  const totalPhysicalStock: number = products.reduce((sum, p) => sum + p.stock, 0);
  const lowStockCount: number = products.filter((p) => p.stock < 15).length;

  const [filteredProducts, setFilteredProducts] = useState<Product[]>(products);

  useEffect(() => {
    const hasExternalProducts = products.some((p) => Boolean(p.external));
    if (!hasExternalProducts) {
      fetchFakeStoreProducts()
        .then((fetchedProducts) => {
          syncApiProducts(fetchedProducts);
        })
        .catch(() => {
        });
    }
  }, [products, syncApiProducts]);

  useEffect(() => {
    setFilteredProducts(filterProducts(products, selectedCategory, searchQuery));
  }, [products, selectedCategory, searchQuery]);

  useEffect(() => {
    if (editingProduct) {
      setFormName(editingProduct.name);
      setFormPrice(editingProduct.price.toString());
      setFormStock(editingProduct.stock.toString());
      setFormCategory(editingProduct.category);
      setFormDescription(editingProduct.description);
      setFormImageUri(editingProduct.imageUri);
    } else {
      setFormName('');
      setFormPrice('');
      setFormStock('');
      setFormCategory('Makanan');
      setFormDescription('');
      setFormImageUri(undefined);
    }
  }, [editingProduct]);

  function handleOpenAddModal(): void {
    setEditingProduct(null);
    setFormName('');
    setFormPrice('');
    setFormStock('');
    setFormCategory('Makanan');
    setFormDescription('');
    setFormImageUri(undefined);
    setModalVisible(true);
  }

  function handleOpenEditModal(product: Product): void {
    setEditingProduct(product);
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

  function handleSaveProduct(): void {
    if (!formName.trim()) {
      Alert.alert('Data Belum Lengkap', 'Nama produk wajib diisi.');
      return;
    }

    const priceNum = parseFloat(formPrice.replace(/[^0-9]/g, '')) || 0;
    const stockNum = parseInt(formStock.replace(/[^0-9]/g, ''), 10) || 0;

    if (priceNum <= 0) {
      Alert.alert('Harga Tidak Valid', 'Harga produk harus lebih dari Rp 0.');
      return;
    }

    if (editingProduct) {
      updateProduct({
        ...editingProduct,
        name: formName.trim(),
        price: priceNum,
        stock: stockNum,
        category: formCategory,
        description: formDescription.trim(),
        imageUri: formImageUri,
      });
      Alert.alert('Sukses', `Menu "${formName}" berhasil diperbarui.`);
    } else {
      addProduct({
        name: formName.trim(),
        price: priceNum,
        stock: stockNum,
        category: formCategory,
        description: formDescription.trim(),
        imageUri: formImageUri,
        iconName:
          formCategory === 'Minuman'
            ? 'cafe-outline'
            : formCategory === 'Snack'
              ? 'fast-food'
              : formCategory === 'Paket'
                ? 'gift-outline'
                : 'restaurant',
      });
      Alert.alert('Sukses', `Menu "${formName}" berhasil ditambahkan.`);
    }

    setModalVisible(false);
  }

  function confirmDeleteProduct(product: Product): void {
    Alert.alert(
      'Hapus Menu',
      `Yakin ingin menghapus menu "${product.name}" dari sistem KasirKu?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => deleteProduct(product.id),
        },
      ]
    );
  }

  function renderInventoryItem({ item }: { item: Product }) {
    const isCritical = item.stock <= 10;
    const displayImageUri = item.imageUri || item.external?.image;

    return (
      <View style={inventoryStyles.inventoryCard}>
        <View style={inventoryStyles.cardTopRow}>
          <View style={inventoryStyles.iconBox}>
            {displayImageUri ? (
              <Image
                source={{ uri: displayImageUri }}
                style={{
                  width: item.imageUri ? 44 : 32,
                  height: item.imageUri ? 44 : 32,
                  borderRadius: item.imageUri ? 8 : 0,
                }}
                resizeMode={item.imageUri ? 'cover' : 'contain'}
                accessibilityLabel={item.name}
              />
            ) : (
              <Ionicons
                name={item.iconName as any}
                size={24}
                color={COLORS.primary}
              />
            )}
          </View>

          <View style={inventoryStyles.cardMainInfo}>
            <Text style={inventoryStyles.cardCategory}>
              [{item.external ? `Fake Store · ${item.external.category}` : item.category}]
            </Text>
            <Text style={inventoryStyles.cardTitle}>{item.name}</Text>
            <Text style={inventoryStyles.cardPrice}>
              {formatCurrency(item.price)}
            </Text>
          </View>
        </View>

        {/* Baris Kontrol Stok & Aksi */}
        <View style={inventoryStyles.cardControlsRow}>
          {/* Kontrol Penyesuaian Stok Cepat */}
          <View style={inventoryStyles.stockControl}>
            <TouchableOpacity
              style={inventoryStyles.stockBtn}
              onPress={() => adjustStock(item.id, -1)}
              activeOpacity={0.7}
            >
              <Ionicons name="remove" size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>

            <Text
              style={[
                inventoryStyles.stockNumber,
                // Inline Style untuk peringatan stok menipis
                { color: isCritical ? COLORS.danger : COLORS.textPrimary },
              ]}
            >
              {item.stock}
            </Text>

            <TouchableOpacity
              style={inventoryStyles.stockBtn}
              onPress={() => adjustStock(item.id, 1)}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={16} color={COLORS.primary} />
            </TouchableOpacity>
          </View>

          {/* Tombol Edit dan Hapus */}
          <View style={inventoryStyles.actionBtnsRow}>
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
    <SafeAreaView style={inventoryStyles.container}>
      {/* Kartu Ringkasan Stok (Statistik Inventory) */}
      <View style={inventoryStyles.statsContainer}>
        <View style={inventoryStyles.statCard}>
          <Text style={inventoryStyles.statLabel}>Total Menu</Text>
          <Text style={inventoryStyles.statValue}>{totalMenuCount}</Text>
        </View>
        <View style={inventoryStyles.statCard}>
          <Text style={inventoryStyles.statLabel}>Total Stok</Text>
          <Text style={inventoryStyles.statValue}>{totalPhysicalStock}</Text>
        </View>
        <View
          style={[
            inventoryStyles.statCard,
            { backgroundColor: lowStockCount > 0 ? '#FEF2F2' : COLORS.surfaceSubtle },
          ]}
        >
          <Text style={[inventoryStyles.statLabel, { color: lowStockCount > 0 ? COLORS.danger : COLORS.textSecondary }]}>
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

      {/* Toolbar Pencarian & Tambah Menu */}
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

      {/* Daftar Produk Inventory Menggunakan FlatList */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderInventoryItem}
        contentContainerStyle={inventoryStyles.listContent}
        showsVerticalScrollIndicator={false}
      />

      {/* Modal Dialog Form Tambah / Edit Produk */}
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
                  {(['Makanan', 'Minuman', 'Snack', 'Paket'] as ProductCategory[]).map(
                    (cat) => {
                      const isSelected = formCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          style={[
                            inventoryStyles.modalCategoryChip,
                            isSelected && inventoryStyles.modalCategoryChipActive,
                          ]}
                          onPress={() => setFormCategory(cat)}
                        >
                          <Text
                            style={[
                              inventoryStyles.modalCategoryChipText,
                              isSelected && inventoryStyles.modalCategoryChipTextActive,
                            ]}
                          >
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                  )}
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
                  <Text style={inventoryStyles.formLabel}>Jumlah Stok</Text>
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

              {/* Foto Menu Opsional (Expo Image Picker) */}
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
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        onPress={handlePickImage}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="image-outline" size={16} color={COLORS.primary} />
                        <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.primary }}>
                          Ganti Foto
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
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
                  style={inventoryStyles.saveBtn}
                  onPress={handleSaveProduct}
                  activeOpacity={0.8}
                >
                  <Text style={inventoryStyles.saveBtnText}>
                    {editingProduct ? 'Simpan Perubahan' : 'Tambahkan Menu'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}