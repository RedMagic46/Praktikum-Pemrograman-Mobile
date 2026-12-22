import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  CategoryItem,
  PaymentMethod,
  Product,
  ProductInput,
  Transaction,
  TransactionItem,
} from '../types/cashier';

export const PRODUCT_IMAGES_BUCKET = 'product-images';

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
  categories?: { id: number; name: string } | { id: number; name: string }[] | null;
}

function assertSupabaseReady(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Kredensial Supabase belum dikonfigurasi pada file .env (EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY).'
    );
  }
}

function mapProductRow(row: ProductRow, fallbackCategoryName?: string): Product {
  const joinedCategory = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;

  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    price: row.price,
    category: joinedCategory?.name ?? fallbackCategoryName ?? 'Lainnya',
    stock: row.stock,
    description: row.description ?? '',
    iconName: row.icon_name || 'restaurant',
    imageUri: row.image_url ?? undefined,
  };
}

function isRemoteUrl(uri: string): boolean {
  return uri.startsWith('http://') || uri.startsWith('https://');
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

export async function fetchProducts(): Promise<Product[]> {
  assertSupabaseReady();

  const { data, error } = await supabase
    .from('products')
    .select('id, category_id, name, price, stock, description, icon_name, image_url, categories(id, name)')
    .order('id', { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat produk dari Supabase: ${error.message}`);
  }

  return ((data ?? []) as ProductRow[]).map((row) => mapProductRow(row));
}

export async function createProductInDb(input: ProductInput): Promise<Product> {
  assertSupabaseReady();

  const imageUrl = input.imageUri
    ? await uploadProductImage(input.imageUri)
    : null;

  const { data, error } = await supabase
    .from('products')
    .insert({
      category_id: input.categoryId,
      name: input.name.trim(),
      price: Math.round(input.price),
      stock: Math.max(0, Math.round(input.stock)),
      description: input.description.trim(),
      icon_name: input.iconName || 'restaurant',
      image_url: imageUrl,
    })
    .select('id, category_id, name, price, stock, description, icon_name, image_url, categories(id, name)')
    .single();

  if (error || !data) {
    throw new Error(`Gagal menambah produk: ${error?.message ?? 'Data tidak dikembalikan.'}`);
  }

  return mapProductRow(data as ProductRow, input.category);
}

export async function updateProductInDb(product: Product): Promise<Product> {
  assertSupabaseReady();

  const imageUrl = product.imageUri
    ? await uploadProductImage(product.imageUri)
    : null;

  const { data, error } = await supabase
    .from('products')
    .update({
      category_id: product.categoryId,
      name: product.name.trim(),
      price: Math.round(product.price),
      stock: Math.max(0, Math.round(product.stock)),
      description: product.description.trim(),
      icon_name: product.iconName || 'restaurant',
      image_url: imageUrl,
    })
    .eq('id', product.id)
    .select('id, category_id, name, price, stock, description, icon_name, image_url, categories(id, name)')
    .single();

  if (error || !data) {
    throw new Error(`Gagal memperbarui produk: ${error?.message ?? 'Data tidak dikembalikan.'}`);
  }

  return mapProductRow(data as ProductRow, product.category);
}

export async function deleteProductInDb(productId: number): Promise<void> {
  assertSupabaseReady();

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId);

  if (error) {
    throw new Error(`Gagal menghapus produk: ${error.message}`);
  }
}

export async function updateProductStockInDb(
  productId: number,
  newStock: number
): Promise<void> {
  assertSupabaseReady();

  const safeStock = Math.max(0, Math.round(newStock));
  const { error } = await supabase
    .from('products')
    .update({ stock: safeStock })
    .eq('id', productId);

  if (error) {
    throw new Error(`Gagal memperbarui stok: ${error.message}`);
  }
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
  stockUpdates: { productId: number; newStock: number }[];
}

export async function saveTransactionAndDeductStock(
  payload: SaveTransactionPayload
): Promise<Transaction> {
  assertSupabaseReady();

  const { data: txData, error: txError } = await supabase
    .from('transactions')
    .insert({
      invoice_number: payload.invoiceNumber,
      payment_method: payload.paymentMethod,
      subtotal: payload.subtotal,
      tax: payload.tax,
      total: payload.total,
      cash_paid: payload.cashPaid,
      change: payload.change,
      cashier_name: payload.cashierName,
      user_id: payload.userId ?? null,
    })
    .select('id, invoice_number')
    .single();

  if (txError || !txData) {
    throw new Error(`Gagal menyimpan transaksi: ${txError?.message ?? 'Data tidak dikembalikan.'}`);
  }

  const itemRows = payload.items.map((item) => ({
    transaction_id: txData.id,
    product_id: item.id,
    product_name: item.name,
    unit_price: item.price,
    quantity: item.quantity,
    subtotal: item.subtotal,
  }));

  const { error: itemsError } = await supabase
    .from('transaction_items')
    .insert(itemRows);

  if (itemsError) {
    throw new Error(`Gagal menyimpan detail item transaksi: ${itemsError.message}`);
  }

  for (const update of payload.stockUpdates) {
    await updateProductStockInDb(update.productId, update.newStock);
  }

  return {
    id: txData.id as string,
    invoiceNumber: txData.invoice_number as string,
    date: payload.formattedDate,
    items: payload.items,
    subtotal: payload.subtotal,
    tax: payload.tax,
    total: payload.total,
    paymentMethod: payload.paymentMethod,
    cashPaid: payload.cashPaid,
    change: payload.change,
    cashierName: payload.cashierName,
  };
}
