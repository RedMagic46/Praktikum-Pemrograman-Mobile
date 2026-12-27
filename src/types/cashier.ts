export type ProductCategory = string;

export type PaymentMethod = 'TUNAI' | 'QRIS' | 'DEBIT';

export type UserRole = 'admin' | 'kasir';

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
}

export interface TransactionItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface Transaction {
  id: string;
  invoiceNumber: string;
  date: string;
  createdAt?: string;
  items: TransactionItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashPaid: number;
  change: number;
  cashierName: string;
  branchId?: number | null;
  branchName?: string;
  lowStockItems?: LowStockAlertItem[];
}

export interface CategoryItem {
  id: number;
  name: ProductCategory;
  icon: string;
}
