export type ProductCategory = string;

export type PaymentMethod = 'TUNAI' | 'QRIS' | 'DEBIT';

export type UserRole = 'admin' | 'kasir';

export type DiscountType = 'PERCENT' | 'FIXED';

export type TransactionStatus = 'PAID' | 'VOIDED';

export type StockLogReason =
  | 'RESTOK'
  | 'TERJUAL'
  | 'PENYESUAIAN'
  | 'TRANSFER_MASUK'
  | 'TRANSFER_KELUAR'
  | 'REFUND';

export interface Branch {
  readonly id: number;
  name: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
}

export interface BranchInput {
  name: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
}

export interface Promo {
  readonly id: number;
  code: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  minPurchase: number;
  isActive: boolean;
  validUntil?: string | null;
}

export interface PromoInput {
  code: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  minPurchase: number;
  isActive: boolean;
  validUntil?: string | null;
}

export interface StockLog {
  readonly id: number;
  branchId: number | null;
  branchName?: string;
  productId: number | null;
  productName: string;
  delta: number;
  newStock: number;
  reason: StockLogReason | string;
  note: string;
  actorName: string;
  createdAt: string;
}

export interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  branchId: number | null;
  createdAt?: string;
}

export interface LowStockAlertItem {
  productId: number;
  name: string;
  stock: number;
}

export interface Product {
  readonly id: number;
  categoryId: number;
  name: string;
  price: number;
  category: ProductCategory;
  stock: number;
  description: string;
  iconName: string;
  imageUri?: string;
  barcode?: string;
}

export interface ProductInput {
  categoryId: number;
  name: string;
  price: number;
  category: ProductCategory;
  stock: number;
  description: string;
  iconName: string;
  imageUri?: string;
  barcode?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  note?: string;
}

export interface TransactionItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
  notes?: string;
}

export interface Transaction {
  id: string;
  invoiceNumber: string;
  date: string;
  createdAt?: string;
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
  status?: TransactionStatus;
  voidReason?: string | null;
  voidedBy?: string | null;
  voidedAt?: string | null;
  branchId?: number | null;
  branchName?: string;
  lowStockItems?: LowStockAlertItem[];
}

export interface CategoryItem {
  id: number;
  name: ProductCategory;
  icon: string;
  sortOrder?: number;
}
