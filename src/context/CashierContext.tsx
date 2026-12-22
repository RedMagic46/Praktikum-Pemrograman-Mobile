import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from 'react';
import {
  Product,
  ProductInput,
  CategoryItem,
  CartItem,
  Transaction,
  PaymentMethod,
  TransactionItem,
} from '../types/cashier';
import { useAuth } from './AuthContext';
import {
  fetchCategories,
  fetchProducts,
  createProductInDb,
  updateProductInDb,
  deleteProductInDb,
  updateProductStockInDb,
  saveTransactionAndDeductStock,
} from '../services/supabaseDataService';
import {
  calculateSubtotal,
  calculateTax,
  calculateGrandTotal,
  calculateChange,
  generateInvoiceNumber,
  formatTransactionDate,
} from '../utils/cashierUtils';

interface CashierContextType {
  categories: CategoryItem[];
  products: Product[];
  cart: CartItem[];
  lastTransaction: Transaction | null;
  isLoadingData: boolean;
  isMutating: boolean;
  dataError: string | null;
  refreshCatalog: () => Promise<void>;
  addToCart: (product: Product) => void;
  removeFromCart: (productId: number) => void;
  updateQuantity: (productId: number, delta: number) => void;
  clearCart: () => void;
  completeCheckout: (
    paymentMethod: PaymentMethod,
    cashPaid: number,
    cashierName?: string
  ) => Promise<Transaction>;
  resetTransaction: () => void;
  addProduct: (newProduct: ProductInput) => Promise<void>;
  updateProduct: (updatedProduct: Product) => Promise<void>;
  deleteProduct: (productId: number) => Promise<void>;
  adjustStock: (productId: number, delta: number) => Promise<void>;
}

const CashierContext = createContext<CashierContextType | undefined>(undefined);

interface CashierProviderProps {
  children: ReactNode;
}

export function CashierProvider({ children }: CashierProviderProps) {
  const { session, user, isLoading: isAuthLoading } = useAuth();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const refreshCatalog = useCallback(async (): Promise<void> => {
    setIsLoadingData(true);
    setDataError(null);

    try {
      const [loadedCategories, loadedProducts] = await Promise.all([
        fetchCategories(),
        fetchProducts(),
      ]);
      setCategories(loadedCategories);
      setProducts(loadedProducts);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data katalog dari Supabase.'
      );
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    if (!session && !user) {
      setCategories([]);
      setProducts([]);
      setCart([]);
      setDataError(null);
      return;
    }

    void refreshCatalog();
  }, [session, user, isAuthLoading, refreshCatalog]);

  function addToCart(product: Product): void {
    if (product.stock <= 0) {
      return;
    }

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((item) => item.product.id === product.id);

      if (existingIndex > -1) {
        if (prevCart[existingIndex].quantity >= product.stock) {
          return prevCart;
        }

        const updated = [...prevCart];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + 1,
        };
        return updated;
      }
      return [...prevCart, { product, quantity: 1 }];
    });
  }

  function removeFromCart(productId: number): void {
    setCart((prevCart) => prevCart.filter((item) => item.product.id !== productId));
  }

  function updateQuantity(productId: number, delta: number): void {
    setCart((prevCart) => {
      return prevCart
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            if (delta > 0 && newQty > item.product.stock) {
              return item;
            }
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);
    });
  }

  function clearCart(): void {
    setCart([]);
  }

  async function completeCheckout(
    paymentMethod: PaymentMethod,
    cashPaid: number,
    cashierName?: string
  ): Promise<Transaction> {
    const subtotal = calculateSubtotal(cart);
    const tax = calculateTax(subtotal);
    const grandTotal = calculateGrandTotal(subtotal, tax);
    const change = calculateChange(cashPaid, grandTotal);

    const transactionItems: TransactionItem[] = cart.map((cartItem) => ({
      id: cartItem.product.id,
      name: cartItem.product.name,
      price: cartItem.product.price,
      quantity: cartItem.quantity,
      subtotal: cartItem.product.price * cartItem.quantity,
    }));

    const stockUpdates = cart.map((cartItem) => {
      const matched = products.find((p) => p.id === cartItem.product.id);
      const currentStock = matched ? matched.stock : cartItem.product.stock;
      return {
        productId: cartItem.product.id,
        newStock: Math.max(0, currentStock - cartItem.quantity),
      };
    });

    setIsMutating(true);
    try {
      const savedTransaction = await saveTransactionAndDeductStock({
        invoiceNumber: generateInvoiceNumber(),
        formattedDate: formatTransactionDate(new Date()),
        items: transactionItems,
        subtotal,
        tax,
        total: grandTotal,
        paymentMethod,
        cashPaid,
        change,
        cashierName: cashierName || 'Kasir 01',
        userId: user?.id ?? null,
        stockUpdates,
      });

      setProducts((currentProducts) =>
        currentProducts.map((p) => {
          const update = stockUpdates.find((u) => u.productId === p.id);
          return update ? { ...p, stock: update.newStock } : p;
        })
      );

      setLastTransaction(savedTransaction);
      setCart([]);
      return savedTransaction;
    } finally {
      setIsMutating(false);
    }
  }

  function resetTransaction(): void {
    setLastTransaction(null);
  }

  async function addProduct(newProductData: ProductInput): Promise<void> {
    setIsMutating(true);
    try {
      const created = await createProductInDb(newProductData);
      setProducts((currentProducts) => [created, ...currentProducts]);
    } finally {
      setIsMutating(false);
    }
  }

  async function updateProduct(updatedProduct: Product): Promise<void> {
    setIsMutating(true);
    try {
      const saved = await updateProductInDb(updatedProduct);
      setProducts((currentProducts) =>
        currentProducts.map((p) => (p.id === saved.id ? saved : p))
      );

      setCart((currentCart) =>
        currentCart
          .map((item) =>
            item.product.id === saved.id
              ? {
                  ...item,
                  product: saved,
                  quantity: Math.min(item.quantity, saved.stock),
                }
              : item
          )
          .filter((item) => item.quantity > 0)
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function deleteProduct(productId: number): Promise<void> {
    setIsMutating(true);
    try {
      await deleteProductInDb(productId);
      setProducts((currentProducts) =>
        currentProducts.filter((p) => p.id !== productId)
      );
      setCart((currentCart) =>
        currentCart.filter((item) => item.product.id !== productId)
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function adjustStock(productId: number, delta: number): Promise<void> {
    const target = products.find((p) => p.id === productId);
    if (!target) {
      return;
    }

    const updatedStock = Math.max(0, target.stock + delta);
    await updateProductStockInDb(productId, updatedStock);

    setProducts((currentProducts) =>
      currentProducts.map((p) =>
        p.id === productId ? { ...p, stock: updatedStock } : p
      )
    );
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.product.id === productId
            ? {
                ...item,
                product: { ...item.product, stock: updatedStock },
                quantity: Math.min(item.quantity, updatedStock),
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  return (
    <CashierContext.Provider
      value={{
        categories,
        products,
        cart,
        lastTransaction,
        isLoadingData,
        isMutating,
        dataError,
        refreshCatalog,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        completeCheckout,
        resetTransaction,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
      }}
    >
      {children}
    </CashierContext.Provider>
  );
}

export function useCashier(): CashierContextType {
  const context = useContext(CashierContext);
  if (!context) {
    throw new Error('useCashier must be used within a CashierProvider');
  }
  return context;
}
