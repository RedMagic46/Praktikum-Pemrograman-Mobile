export type ProductCategory = string;

export type PaymentMethod = 'TUNAI' | 'QRIS' | 'DEBIT';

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
  items: TransactionItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashPaid: number;
  change: number;
  cashierName: string;
}

export interface CategoryItem {
  id: number;
  name: ProductCategory;
  icon: string;
}
