import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  Branch,
  BranchInput,
  CategoryItem,
  LowStockAlertItem,
  ManagedUser,
  PaymentMethod,
  Product,
  ProductInput,
  Transaction,
  TransactionItem,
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
}

interface TransactionRow {
  id: string;
  invoice_number: string;
  payment_method: PaymentMethod;
  subtotal: number;
  tax: number;
  total: number;
  cash_paid: number;
  change: number;
  cashier_name: string;
  branch_id: number | null;
  created_at: string;
  branches?: { id: number; name: string } | { id: number; name: string }[] | null;
  transaction_items?: TransactionItemRow[] | null;
}

function assertSupabaseReady(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Kredensial Supabase belum dikonfigurasi pada file .env (EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY).'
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
  if (idx === -1) {
    return null;
  }
  const pathWithQuery = url.slice(idx + marker.length);
  const cleanPath = pathWithQuery.split('?')[0];
  return cleanPath ? decodeURIComponent(cleanPath) : null;
}

function guessImageMeta(uri: string): { ext: string; contentType: string } {
  const clean = uri.split('?')[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.png')) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (clean.endsWith('.webp')) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  if (clean.endsWith('.heic') || clean.endsWith('.heif')) {
    return { ext: 'heic', contentType: 'image/heic' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

export async function uploadProductImage(localUri: string): Promise<string> {
  assertSupabaseReady();

  if (isRemoteUrl(localUri)) {
    return localUri;
  }

  const { ext, contentType } = guessImageMeta(localUri);
  const filePath = `menu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error(`Gagal membaca file gambar lokal (status ${response.status}).`);
  }
  const arrayBuffer = await response.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Gagal mengunggah foto menu: ${uploadError.message}`);
  }

  const { data } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

export async function deleteProductImageByUrl(imageUrl?: string | null): Promise<void> {
  if (!imageUrl || !isSupabaseConfigured) {
    return;
  }

  const filePath = extractStoragePathFromPublicUrl(imageUrl);
  if (!filePath) {
    return;
  }

  const { error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .remove([filePath]);

  if (error) {
    console.warn('Gagal menghapus gambar lama dari Storage:', error.message);
  }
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

  if (error) {
    throw new Error(`Gagal memuat daftar cabang: ${error.message}`);
  }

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

  if (error || !data) {
    throw new Error(`Gagal menambah cabang: ${error?.message ?? 'Data tidak dikembalikan.'}`);
  }

  const branch = data as BranchRow;
  // Inisialisasi baris stok 0 untuk produk yang sudah ada di cabang baru
  const { data: existingProducts } = await supabase.from('products').select('id');
  if (existingProducts && existingProducts.length > 0) {
    await supabase.from('branch_stocks').upsert(
      existingProducts.map((p: { id: number }) => ({
        branch_id: branch.id,
        product_id: p.id,
        stock: 0,
      })),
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

  if (error || !data) {
    throw new Error(`Gagal memperbarui cabang: ${error?.message ?? 'Data tidak dikembalikan.'}`);
  }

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
  if (error) {
    throw new Error(`Gagal menghapus cabang: ${error.message}`);
  }
}

// ============================================================================
// Kategori & Produk (dengan stok per cabang)
// ============================================================================
export async function fetchCategories(): Promise<CategoryItem[]> {
  assertSupabaseReady();

  const { data, error } = await supabase
    .from('categories')
    .select('id, name, icon, sort_order')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat kategori dari Supabase: ${error.message}`);
  }

  return ((data ?? []) as CategoryRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon || 'apps-outline',
  }));
}

export async function fetchProducts(branchId?: number | null): Promise<Product[]> {
  assertSupabaseReady();

  const { data, error } = await supabase
    .from('products')
    .select(
      'id, category_id, name, price, stock, description, icon_name, image_url, barcode, categories(id, name)'
    )
    .order('id', { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat produk dari Supabase: ${error.message}`);
  }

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
    mapProductRow(
      row,
      undefined,
      typeof branchId === 'number' ? stockMap.get(row.id) ?? 0 : undefined
    )
  );
}

export async function createProductInDb(
  input: ProductInput,
  branchId?: number | null
): Promise<Product> {
  assertSupabaseReady();

  const imageUrl = input.imageUri
    ? await uploadProductImage(input.imageUri)
    : null;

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
    if (imageUrl && !isRemoteUrl(input.imageUri ?? '')) {
      await deleteProductImageByUrl(imageUrl);
    }
    throw new Error(
      `Gagal menambah produk: ${error?.message ?? 'Data tidak dikembalikan.'}`
    );
  }

  const created = data as ProductRow;

  if (typeof branchId === 'number') {
    await supabase.from('branch_stocks').upsert(
      {
        branch_id: branchId,
        product_id: created.id,
        stock: safeStock,
      },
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

  const imageUrl = product.imageUri
    ? await uploadProductImage(product.imageUri)
    : null;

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
    throw new Error(
      `Gagal memperbarui produk: ${error?.message ?? 'Data tidak dikembalikan.'}`
    );
  }

  if (typeof branchId === 'number') {
    await updateProductStockInDb(product.id, safeStock, branchId);
  }

  if (previousImageUrl && previousImageUrl !== imageUrl) {
    await deleteProductImageByUrl(previousImageUrl);
  }

  return mapProductRow(data as ProductRow, product.category, safeStock);
}

export async function deleteProductInDb(
  productId: number,
  imageUrl?: string
): Promise<void> {
  assertSupabaseReady();

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId);

  if (error) {
    throw new Error(`Gagal menghapus produk: ${error.message}`);
  }

  if (imageUrl) {
    await deleteProductImageByUrl(imageUrl);
  }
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
      {
        branch_id: branchId,
        product_id: productId,
        stock: safeStock,
      },
      { onConflict: 'branch_id,product_id' }
    );
    if (error) {
      throw new Error(`Gagal memperbarui stok cabang: ${error.message}`);
    }
    return;
  }

  const { error } = await supabase
    .from('products')
    .update({ stock: safeStock })
    .eq('id', productId);

  if (error) {
    throw new Error(`Gagal memperbarui stok: ${error.message}`);
  }
}

// ============================================================================
// Transaksi
// ============================================================================
export async function fetchTransactions(
  branchId?: number | null
): Promise<Transaction[]> {
  assertSupabaseReady();

  let query = supabase
    .from('transactions')
    .select(
      'id, invoice_number, payment_method, subtotal, tax, total, cash_paid, change, cashier_name, branch_id, created_at, branches(id, name), transaction_items(id, product_id, product_name, unit_price, quantity, subtotal)'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (typeof branchId === 'number') {
    query = query.eq('branch_id', branchId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Gagal memuat riwayat transaksi: ${error.message}`);
  }

  return ((data ?? []) as TransactionRow[]).map((row) => {
    const joinedBranch = Array.isArray(row.branches)
      ? row.branches[0]
      : row.branches;

    return {
      id: row.id,
      invoiceNumber: row.invoice_number,
      date: formatTransactionDate(new Date(row.created_at)),
      createdAt: row.created_at,
      subtotal: row.subtotal,
      tax: row.tax,
      total: row.total,
      paymentMethod: row.payment_method,
      cashPaid: row.cash_paid,
      change: row.change,
      cashierName: row.cashier_name,
      branchId: row.branch_id,
      branchName: joinedBranch?.name,
      items: (row.transaction_items ?? []).map((item) => ({
        id: item.product_id ?? item.id,
        name: item.product_name,
        price: item.unit_price,
        quantity: item.quantity,
        subtotal: item.subtotal,
      })),
    };
  });
}

export interface SaveTransactionPayload {
  invoiceNumber: string;
  formattedDate: string;
  items: TransactionItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashPaid: number;
  change: number;
  cashierName: string;
  userId?: string | null;
  branchId?: number | null;
  branchName?: string;
}

export async function saveTransactionAndDeductStock(
  payload: SaveTransactionPayload
): Promise<Transaction> {
  assertSupabaseReady();

  const { data, error } = await supabase.rpc(
    'create_transaction_and_deduct_stock',
    {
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
    }
  );

  if (error || !data) {
    throw new Error(
      `Gagal menyimpan transaksi: ${error?.message ?? 'Data tidak dikembalikan.'}`
    );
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
    tax: payload.tax,
    total: payload.total,
    paymentMethod: payload.paymentMethod,
    cashPaid: payload.cashPaid,
    change: payload.change,
    cashierName: payload.cashierName,
    branchId: rpcResult.branch_id ?? payload.branchId ?? null,
    branchName: payload.branchName,
    lowStockItems: rpcResult.low_stock_items ?? [],
  };
}

// ============================================================================
// Push Tokens (Operasional)
// ============================================================================
export async function upsertPushTokenInDb(payload: {
  userId: string;
  expoPushToken: string;
  role: UserRole;
  branchId: number | null;
  platform: string;
}): Promise<void> {
  if (!isSupabaseConfigured) {
    return;
  }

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

  if (error) {
    console.warn('Gagal menyimpan push token:', error.message);
  }
}

// ============================================================================
// Admin Kelola User (via Supabase Edge Function `admin-users`)
// ============================================================================
async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<T> {
  assertSupabaseReady();

  const { data, error } = await supabase.functions.invoke('admin-users', {
    body,
  });

  if (error) {
    throw new Error(error.message || 'Gagal menghubungi Edge Function admin-users.');
  }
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
  await invokeAdminUsers({
    action: 'create',
    ...input,
  });
}

export async function updateManagedUser(input: {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  branchId: number | null;
}): Promise<void> {
  await invokeAdminUsers({
    action: 'update',
    ...input,
  });
}

export async function deleteManagedUser(id: string): Promise<void> {
  await invokeAdminUsers({
    action: 'delete',
    id,
  });
}
