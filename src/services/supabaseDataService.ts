import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  Branch,
  BranchInput,
  CategoryItem,
  DiscountType,
  LowStockAlertItem,
  ManagedUser,
  PaymentMethod,
  Product,
  ProductInput,
  Promo,
  PromoInput,
  StockLog,
  Transaction,
  TransactionItem,
  TransactionStatus,
  UserRole,
} from '../types/cashier';
import { formatTransactionDate } from '../utils/cashierUtils';

export const PRODUCT_IMAGES_BUCKET = 'product-images';

interface BranchRow {
  id: number;
  name: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
}

interface CategoryRow {
  id: number;
  name: string;
  icon: string;
  sort_order: number;
}

interface PromoRow {
  id: number;
  code: string;
  description: string;
  discount_type: DiscountType;
  discount_value: number;
  min_purchase: number;
  is_active: boolean;
  valid_until: string | null;
}

interface StockLogRow {
  id: number;
  branch_id: number | null;
  product_id: number | null;
  product_name: string;
  delta: number;
  new_stock: number;
  reason: string;
  note: string;
  actor_name: string;
  created_at: string;
  branches?: { id: number; name: string } | { id: number; name: string }[] | null;
}

interface ProductRow {
  id: number;
  category_id: number;
  name: string;
  price: number;
  stock: number;
  description: string;
  icon_name: string;
  image_url: string | null;
  barcode: string | null;
  categories?: { id: number; name: string } | { id: number; name: string }[] | null;
}

interface BranchStockRow {
  branch_id: number;
  product_id: number;
  stock: number;
}

interface TransactionItemRow {
  id: number;
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
  notes?: string | null;
}

interface TransactionRow {
  id: string;
  invoice_number: string;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_amount?: number | null;
  promo_code?: string | null;
  tax: number;
  total: number;
  cash_paid: number;
  change: number;
  cashier_name: string;
  customer_name?: string | null;
  table_number?: string | null;
  status?: TransactionStatus | null;
  void_reason?: string | null;
  voided_by?: string | null;
  voided_at?: string | null;
  branch_id: number | null;
  created_at: string;
  branches?: { id: number; name: string } | { id: number; name: string }[] | null;
  transaction_items?: TransactionItemRow[] | null;
}

function assertSupabaseReady(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Kredensial Supabase belum dikonfigurasi pada file .env.'
    );
  }
}

function normalizeBarcode(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function mapProductRow(
  row: ProductRow,
  fallbackCategoryName?: string,
  overrideStock?: number
): Product {
  const joinedCategory = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;

  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    price: row.price,
    category: joinedCategory?.name ?? fallbackCategoryName ?? 'Lainnya',
    stock: typeof overrideStock === 'number' ? overrideStock : row.stock,
    description: row.description ?? '',
    iconName: row.icon_name || 'restaurant',
    imageUri: row.image_url ?? undefined,
    barcode: row.barcode ?? undefined,
  };
}

function isRemoteUrl(uri: string): boolean {
  return uri.startsWith('http://') || uri.startsWith('https://');
}

function extractStoragePathFromPublicUrl(url: string): string | null {
  const marker = `/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const cleanPath = url.slice(idx + marker.length).split('?')[0];
  return cleanPath ? decodeURIComponent(cleanPath) : null;
}

function guessImageMeta(uri: string): { ext: string; contentType: string } {
  const clean = uri.split('?')[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.png')) return { ext: 'png', contentType: 'image/png' };
  if (clean.endsWith('.webp')) return { ext: 'webp', contentType: 'image/webp' };
  if (clean.endsWith('.heic') || clean.endsWith('.heif')) return { ext: 'heic', contentType: 'image/heic' };
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

export async function uploadProductImage(localUri: string): Promise<string> {
  assertSupabaseReady();
  if (isRemoteUrl(localUri)) return localUri;

  const { ext, contentType } = guessImageMeta(localUri);
  const filePath = `menu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error(`Gagal membaca file gambar lokal (status ${response.status}).`);
  }
  const arrayBuffer = await response.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, arrayBuffer, { contentType, upsert: false });

  if (uploadError) throw new Error(`Gagal mengunggah foto menu: ${uploadError.message}`);
  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function deleteProductImageByUrl(imageUrl?: string | null): Promise<void> {
  if (!imageUrl || !isSupabaseConfigured) return;
  const filePath = extractStoragePathFromPublicUrl(imageUrl);
  if (!filePath) return;
  const { error } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([filePath]);
  if (error) console.warn('Gagal menghapus gambar lama dari Storage:', error.message);
}

// ============================================================================
// Cabang (Branches)
// ============================================================================
export async function fetchBranches(): Promise<Branch[]> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('branches')
    .select('id, name, address, phone, latitude, longitude')
    .order('id', { ascending: true });

  if (error) throw new Error(`Gagal memuat daftar cabang: ${error.message}`);
  return ((data ?? []) as BranchRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    address: row.address ?? '',
    phone: row.phone ?? '',
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
  }));
}

export async function createBranchInDb(input: BranchInput): Promise<Branch> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('branches')
    .insert({
      name: input.name.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
    })
    .select('id, name, address, phone, latitude, longitude')
    .single();

  if (error || !data) throw new Error(`Gagal menambah cabang: ${error?.message ?? 'Data kosong.'}`);
  const branch = data as BranchRow;
  const { data: existingProducts } = await supabase.from('products').select('id');
  if (existingProducts && existingProducts.length > 0) {
    await supabase.from('branch_stocks').upsert(
      existingProducts.map((p: { id: number }) => ({ branch_id: branch.id, product_id: p.id, stock: 0 })),
      { onConflict: 'branch_id,product_id' }
    );
  }
  return {
    id: branch.id,
    name: branch.name,
    address: branch.address ?? '',
    phone: branch.phone ?? '',
    latitude: Number(branch.latitude),
    longitude: Number(branch.longitude),
  };
}

export async function updateBranchInDb(branch: Branch): Promise<Branch> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('branches')
    .update({
      name: branch.name.trim(),
      address: branch.address.trim(),
      phone: branch.phone.trim(),
      latitude: branch.latitude,
      longitude: branch.longitude,
    })
    .eq('id', branch.id)
    .select('id, name, address, phone, latitude, longitude')
    .single();

  if (error || !data) throw new Error(`Gagal memperbarui cabang: ${error?.message ?? 'Data kosong.'}`);
  const row = data as BranchRow;
  return {
    id: row.id,
    name: row.name,
    address: row.address ?? '',
    phone: row.phone ?? '',
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
  };
}

export async function deleteBranchInDb(branchId: number): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.from('branches').delete().eq('id', branchId);
  if (error) throw new Error(`Gagal menghapus cabang: ${error.message}`);
}

// ============================================================================
// Kategori CRUD
// ============================================================================
export async function fetchCategories(): Promise<CategoryItem[]> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, icon, sort_order')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw new Error(`Gagal memuat kategori: ${error.message}`);
  return ((data ?? []) as CategoryRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon || 'apps-outline',
    sortOrder: row.sort_order ?? 0,
  }));
}

export async function createCategoryInDb(input: {
  name: string;
  icon: string;
  sortOrder?: number;
}): Promise<CategoryItem> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('categories')
    .insert({
      name: input.name.trim(),
      icon: input.icon || 'apps-outline',
      sort_order: input.sortOrder ?? 0,
    })
    .select('id, name, icon, sort_order')
    .single();

  if (error || !data) throw new Error(`Gagal menambah kategori: ${error?.message ?? 'Data kosong.'}`);
  const row = data as CategoryRow;
  return { id: row.id, name: row.name, icon: row.icon, sortOrder: row.sort_order };
}

export async function updateCategoryInDb(cat: CategoryItem): Promise<CategoryItem> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('categories')
    .update({
      name: cat.name.trim(),
      icon: cat.icon || 'apps-outline',
      sort_order: cat.sortOrder ?? 0,
    })
    .eq('id', cat.id)
    .select('id, name, icon, sort_order')
    .single();

  if (error || !data) throw new Error(`Gagal memperbarui kategori: ${error?.message ?? 'Data kosong.'}`);
  const row = data as CategoryRow;
  return { id: row.id, name: row.name, icon: row.icon, sortOrder: row.sort_order };
}

export async function deleteCategoryInDb(categoryId: number): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.from('categories').delete().eq('id', categoryId);
  if (error) {
    throw new Error(
      `Gagal menghapus kategori (pastikan tidak ada produk di kategori ini): ${error.message}`
    );
  }
}

// ============================================================================
// Promo & Voucher CRUD
// ============================================================================
export async function fetchPromos(): Promise<Promo[]> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('promos')
    .select('id, code, description, discount_type, discount_value, min_purchase, is_active, valid_until')
    .order('id', { ascending: false });

  if (error) {
    console.warn('Gagal memuat promo:', error.message);
    return [];
  }

  return ((data ?? []) as PromoRow[]).map((row) => ({
    id: row.id,
    code: row.code,
    description: row.description ?? '',
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minPurchase: row.min_purchase ?? 0,
    isActive: row.is_active,
    validUntil: row.valid_until,
  }));
}

export async function createPromoInDb(input: PromoInput): Promise<Promo> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('promos')
    .insert({
      code: input.code.trim().toUpperCase(),
      description: input.description.trim(),
      discount_type: input.discountType,
      discount_value: Math.max(1, Math.round(input.discountValue)),
      min_purchase: Math.max(0, Math.round(input.minPurchase)),
      is_active: input.isActive,
      valid_until: input.validUntil ?? null,
    })
    .select('id, code, description, discount_type, discount_value, min_purchase, is_active, valid_until')
    .single();

  if (error || !data) throw new Error(`Gagal menambah promo: ${error?.message ?? 'Data kosong.'}`);
  const row = data as PromoRow;
  return {
    id: row.id,
    code: row.code,
    description: row.description ?? '',
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minPurchase: row.min_purchase ?? 0,
    isActive: row.is_active,
    validUntil: row.valid_until,
  };
}

export async function updatePromoInDb(promo: Promo): Promise<Promo> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('promos')
    .update({
      code: promo.code.trim().toUpperCase(),
      description: promo.description.trim(),
      discount_type: promo.discountType,
      discount_value: Math.max(1, Math.round(promo.discountValue)),
      min_purchase: Math.max(0, Math.round(promo.minPurchase)),
      is_active: promo.isActive,
      valid_until: promo.validUntil ?? null,
    })
    .eq('id', promo.id)
    .select('id, code, description, discount_type, discount_value, min_purchase, is_active, valid_until')
    .single();

  if (error || !data) throw new Error(`Gagal memperbarui promo: ${error?.message ?? 'Data kosong.'}`);
  const row = data as PromoRow;
  return {
    id: row.id,
    code: row.code,
    description: row.description ?? '',
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minPurchase: row.min_purchase ?? 0,
    isActive: row.is_active,
    validUntil: row.valid_until,
  };
}

export async function deletePromoInDb(promoId: number): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.from('promos').delete().eq('id', promoId);
  if (error) throw new Error(`Gagal menghapus promo: ${error.message}`);
}

// ============================================================================
// Produk & Stok Per Cabang
// ============================================================================
export async function fetchProducts(branchId?: number | null): Promise<Product[]> {
  assertSupabaseReady();
  const { data, error } = await supabase
    .from('products')
    .select(
      'id, category_id, name, price, stock, description, icon_name, image_url, barcode, categories(id, name)'
    )
    .order('id', { ascending: false });

  if (error) throw new Error(`Gagal memuat produk: ${error.message}`);

  const rows = (data ?? []) as ProductRow[];
  const stockMap = new Map<number, number>();

  if (typeof branchId === 'number') {
    const { data: branchStockData, error: bsError } = await supabase
      .from('branch_stocks')
      .select('branch_id, product_id, stock')
      .eq('branch_id', branchId);

    if (!bsError && branchStockData) {
      for (const s of branchStockData as BranchStockRow[]) {
        stockMap.set(s.product_id, s.stock);
      }
    }
  }

  return rows.map((row) =>
    mapProductRow(row, undefined, typeof branchId === 'number' ? stockMap.get(row.id) ?? 0 : undefined)
  );
}

export async function createProductInDb(
  input: ProductInput,
  branchId?: number | null
): Promise<Product> {
  assertSupabaseReady();
  const imageUrl = input.imageUri ? await uploadProductImage(input.imageUri) : null;
  const safeStock = Math.max(0, Math.round(input.stock));

  const { data, error } = await supabase
    .from('products')
    .insert({
      category_id: input.categoryId,
      name: input.name.trim(),
      price: Math.round(input.price),
      stock: safeStock,
      description: input.description.trim(),
      icon_name: input.iconName || 'restaurant',
      image_url: imageUrl,
      barcode: normalizeBarcode(input.barcode),
    })
    .select(
      'id, category_id, name, price, stock, description, icon_name, image_url, barcode, categories(id, name)'
    )
    .single();

  if (error || !data) {
    if (imageUrl && !isRemoteUrl(input.imageUri ?? '')) await deleteProductImageByUrl(imageUrl);
    throw new Error(`Gagal menambah produk: ${error?.message ?? 'Data kosong.'}`);
  }

  const created = data as ProductRow;
  if (typeof branchId === 'number') {
    await supabase.from('branch_stocks').upsert(
      { branch_id: branchId, product_id: created.id, stock: safeStock },
      { onConflict: 'branch_id,product_id' }
    );
  }
  return mapProductRow(created, input.category, safeStock);
}

export async function updateProductInDb(
  product: Product,
  previousImageUrl?: string,
  branchId?: number | null
): Promise<Product> {
  assertSupabaseReady();
  const imageUrl = product.imageUri ? await uploadProductImage(product.imageUri) : null;
  const safeStock = Math.max(0, Math.round(product.stock));

  const { data, error } = await supabase
    .from('products')
    .update({
      category_id: product.categoryId,
      name: product.name.trim(),
      price: Math.round(product.price),
      ...(typeof branchId === 'number' ? {} : { stock: safeStock }),
      description: product.description.trim(),
      icon_name: product.iconName || 'restaurant',
      image_url: imageUrl,
      barcode: normalizeBarcode(product.barcode),
    })
    .eq('id', product.id)
    .select(
      'id, category_id, name, price, stock, description, icon_name, image_url, barcode, categories(id, name)'
    )
    .single();

  if (error || !data) {
    if (imageUrl && imageUrl !== previousImageUrl && !isRemoteUrl(product.imageUri ?? '')) {
      await deleteProductImageByUrl(imageUrl);
    }
    throw new Error(`Gagal memperbarui produk: ${error?.message ?? 'Data kosong.'}`);
  }

  if (typeof branchId === 'number') {
    await updateProductStockInDb(product.id, safeStock, branchId);
  }
  if (previousImageUrl && previousImageUrl !== imageUrl) {
    await deleteProductImageByUrl(previousImageUrl);
  }

  return mapProductRow(data as ProductRow, product.category, safeStock);
}

export async function deleteProductInDb(productId: number, imageUrl?: string): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) throw new Error(`Gagal menghapus produk: ${error.message}`);
  if (imageUrl) await deleteProductImageByUrl(imageUrl);
}

export async function updateProductStockInDb(
  productId: number,
  newStock: number,
  branchId?: number | null
): Promise<void> {
  assertSupabaseReady();
  const safeStock = Math.max(0, Math.round(newStock));
  if (typeof branchId === 'number') {
    const { error } = await supabase.from('branch_stocks').upsert(
      { branch_id: branchId, product_id: productId, stock: safeStock },
      { onConflict: 'branch_id,product_id' }
    );
    if (error) throw new Error(`Gagal memperbarui stok cabang: ${error.message}`);
    return;
  }

  const { error } = await supabase
    .from('products')
    .update({ stock: safeStock })
    .eq('id', productId);
  if (error) throw new Error(`Gagal memperbarui stok: ${error.message}`);
}

// ============================================================================
// Mutasi & Transfer Stok
// ============================================================================
export async function logStockChangeInDb(payload: {
  branchId: number | null;
  productId: number;
  productName: string;
  delta: number;
  newStock: number;
  reason: string;
  note?: string;
  actorName: string;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('stock_logs').insert({
    branch_id: payload.branchId,
    product_id: payload.productId,
    product_name: payload.productName,
    delta: payload.delta,
    new_stock: payload.newStock,
    reason: payload.reason,
    note: payload.note ?? '',
    actor_name: payload.actorName,
  });
  if (error) console.warn('Gagal mencatat stock_logs:', error.message);
}

export async function fetchStockLogs(branchId?: number | null): Promise<StockLog[]> {
  assertSupabaseReady();
  let query = supabase
    .from('stock_logs')
    .select('id, branch_id, product_id, product_name, delta, new_stock, reason, note, actor_name, created_at, branches(id, name)')
    .order('created_at', { ascending: false })
    .limit(150);

  if (typeof branchId === 'number') {
    query = query.eq('branch_id', branchId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat mutasi stok: ${error.message}`);

  return ((data ?? []) as StockLogRow[]).map((row) => {
    const joinedBranch = Array.isArray(row.branches) ? row.branches[0] : row.branches;
    return {
      id: row.id,
      branchId: row.branch_id,
      branchName: joinedBranch?.name,
      productId: row.product_id,
      productName: row.product_name,
      delta: row.delta,
      newStock: row.new_stock,
      reason: row.reason,
      note: row.note ?? '',
      actorName: row.actor_name,
      createdAt: row.created_at,
    };
  });
}

export async function transferBranchStockInDb(payload: {
  fromBranchId: number;
  toBranchId: number;
  productId: number;
  qty: number;
  actorName: string;
  note?: string;
}): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.rpc('transfer_branch_stock', {
    p_from_branch_id: payload.fromBranchId,
    p_to_branch_id: payload.toBranchId,
    p_product_id: payload.productId,
    p_qty: Math.round(payload.qty),
    p_actor_name: payload.actorName,
    p_note: payload.note ?? '',
  });
  if (error) throw new Error(`Gagal transfer stok: ${error.message}`);
}

// ============================================================================
// Transaksi & Void / Refund
// ============================================================================
export async function fetchTransactions(branchId?: number | null): Promise<Transaction[]> {
  assertSupabaseReady();
  let query = supabase
    .from('transactions')
    .select(
      'id, invoice_number, payment_method, subtotal, discount_amount, promo_code, tax, total, cash_paid, change, cashier_name, customer_name, table_number, status, void_reason, voided_by, voided_at, branch_id, created_at, branches(id, name), transaction_items(id, product_id, product_name, unit_price, quantity, subtotal, notes)'
    )
    .order('created_at', { ascending: false })
    .limit(150);

  if (typeof branchId === 'number') {
    query = query.eq('branch_id', branchId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat riwayat transaksi: ${error.message}`);

  return ((data ?? []) as TransactionRow[]).map((row) => {
    const joinedBranch = Array.isArray(row.branches) ? row.branches[0] : row.branches;
    return {
      id: row.id,
      invoiceNumber: row.invoice_number,
      date: formatTransactionDate(new Date(row.created_at)),
      createdAt: row.created_at,
      subtotal: row.subtotal,
      discountAmount: row.discount_amount ?? 0,
      promoCode: row.promo_code ?? null,
      tax: row.tax,
      total: row.total,
      paymentMethod: row.payment_method,
      cashPaid: row.cash_paid,
      change: row.change,
      cashierName: row.cashier_name,
      customerName: row.customer_name ?? null,
      tableNumber: row.table_number ?? null,
      status: row.status ?? 'PAID',
      voidReason: row.void_reason ?? null,
      voidedBy: row.voided_by ?? null,
      voidedAt: row.voided_at ?? null,
      branchId: row.branch_id,
      branchName: joinedBranch?.name,
      items: (row.transaction_items ?? []).map((item) => ({
        id: item.product_id ?? item.id,
        name: item.product_name,
        price: item.unit_price,
        quantity: item.quantity,
        subtotal: item.subtotal,
        notes: item.notes ?? undefined,
      })),
    };
  });
}

export interface SaveTransactionPayload {
  invoiceNumber: string;
  formattedDate: string;
  items: TransactionItem[];
  subtotal: number;
  discountAmount?: number;
  promoCode?: string | null;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashPaid: number;
  change: number;
  cashierName: string;
  customerName?: string | null;
  tableNumber?: string | null;
  userId?: string | null;
  branchId?: number | null;
  branchName?: string;
}

export async function saveTransactionAndDeductStock(
  payload: SaveTransactionPayload
): Promise<Transaction> {
  assertSupabaseReady();

  const { data, error } = await supabase.rpc('create_transaction_and_deduct_stock', {
    p_invoice_number: payload.invoiceNumber,
    p_payment_method: payload.paymentMethod,
    p_subtotal: payload.subtotal,
    p_tax: payload.tax,
    p_total: payload.total,
    p_cash_paid: payload.cashPaid,
    p_change: payload.change,
    p_cashier_name: payload.cashierName,
    p_user_id: payload.userId ?? null,
    p_branch_id: payload.branchId ?? null,
    p_items: payload.items,
    p_discount_amount: payload.discountAmount ?? 0,
    p_promo_code: payload.promoCode ?? null,
    p_customer_name: payload.customerName ?? null,
    p_table_number: payload.tableNumber ?? null,
  });

  if (error || !data) {
    throw new Error(`Gagal menyimpan transaksi: ${error?.message ?? 'Data tidak dikembalikan.'}`);
  }

  const rpcResult = data as {
    id: string;
    invoice_number: string;
    branch_id?: number | null;
    low_stock_items?: LowStockAlertItem[];
  };

  return {
    id: rpcResult.id,
    invoiceNumber: rpcResult.invoice_number,
    date: payload.formattedDate,
    createdAt: new Date().toISOString(),
    items: payload.items,
    subtotal: payload.subtotal,
    discountAmount: payload.discountAmount ?? 0,
    promoCode: payload.promoCode ?? null,
    tax: payload.tax,
    total: payload.total,
    paymentMethod: payload.paymentMethod,
    cashPaid: payload.cashPaid,
    change: payload.change,
    cashierName: payload.cashierName,
    customerName: payload.customerName ?? null,
    tableNumber: payload.tableNumber ?? null,
    status: 'PAID',
    branchId: rpcResult.branch_id ?? payload.branchId ?? null,
    branchName: payload.branchName,
    lowStockItems: rpcResult.low_stock_items ?? [],
  };
}

export async function voidTransactionInDb(payload: {
  transactionId: string;
  reason: string;
  actorName: string;
}): Promise<void> {
  assertSupabaseReady();
  const { error } = await supabase.rpc('void_transaction_and_restore_stock', {
    p_transaction_id: payload.transactionId,
    p_reason: payload.reason,
    p_actor_name: payload.actorName,
  });
  if (error) throw new Error(`Gagal void transaksi: ${error.message}`);
}

// ============================================================================
// Push Tokens & Remote Push Edge Function
// ============================================================================
export async function upsertPushTokenInDb(payload: {
  userId: string;
  expoPushToken: string;
  role: UserRole;
  branchId: number | null;
  platform: string;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('push_tokens').upsert(
    {
      user_id: payload.userId,
      expo_push_token: payload.expoPushToken,
      role: payload.role,
      branch_id: payload.branchId,
      platform: payload.platform,
    },
    { onConflict: 'expo_push_token' }
  );
  if (error) console.warn('Gagal menyimpan push token:', error.message);
}

export async function sendRemotePushToRole(payload: {
  title: string;
  body: string;
  targetRole: UserRole;
  branchId?: number | null;
  data?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.functions.invoke('send-push', { body: payload });
  } catch {
    // Non-blocking jika Edge Function send-push belum di-deploy
  }
}

// ============================================================================
// Admin Kelola User (via Supabase Edge Function `admin-users`)
// ============================================================================
async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<T> {
  assertSupabaseReady();
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) throw new Error(error.message || 'Gagal menghubungi Edge Function admin-users.');
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}

export async function listManagedUsers(): Promise<ManagedUser[]> {
  const res = await invokeAdminUsers<{ users: ManagedUser[] }>({ action: 'list' });
  return res.users ?? [];
}

export async function createManagedUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  branchId: number | null;
}): Promise<void> {
  await invokeAdminUsers({ action: 'create', ...input });
}

export async function updateManagedUser(input: {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  branchId: number | null;
}): Promise<void> {
  await invokeAdminUsers({ action: 'update', ...input });
}

export async function deleteManagedUser(id: string): Promise<void> {
  await invokeAdminUsers({ action: 'delete', id });
}
