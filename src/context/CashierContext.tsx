import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from 'react';
import {
  Branch,
  BranchInput,
  Product,
  ProductInput,
  Promo,
  PromoInput,
  StockLog,
  CategoryItem,
  CartItem,
  Transaction,
  PaymentMethod,
  TransactionItem,
} from '../types/cashier';
import { useAuth } from './AuthContext';
import {
  fetchBranches,
  createBranchInDb,
  updateBranchInDb,
  deleteBranchInDb,
  fetchCategories,
  createCategoryInDb,
  updateCategoryInDb,
  deleteCategoryInDb,
  fetchPromos,
  createPromoInDb,
  updatePromoInDb,
  deletePromoInDb,
  fetchProducts,
  fetchStockLogs,
  logStockChangeInDb,
  transferBranchStockInDb,
  fetchTransactions,
  voidTransactionInDb,
  createProductInDb,
  updateProductInDb,
  deleteProductInDb,
  updateProductStockInDb,
  saveTransactionAndDeductStock,
  sendRemotePushToRole,
} from '../services/supabaseDataService';
import {
  notifyLowStock,
  notifyTransactionCompleted,
} from '../services/notificationService';
import {
  calculateSubtotal,
  calculateDiscount,
  calculateTax,
  calculateGrandTotal,
  calculateChange,
  generateInvoiceNumber,
  formatTransactionDate,
} from '../utils/cashierUtils';

interface CheckoutMeta {
  promo?: Promo | null;
  customerName?: string;
  tableNumber?: string;
}

interface CashierContextType {
  branches: Branch[];
  activeBranchId: number | null;
  activeBranch: Branch | null;
  categories: CategoryItem[];
  products: Product[];
  promos: Promo[];
  stockLogs: StockLog[];
  cart: CartItem[];
  transactions: Transaction[];
  lastTransaction: Transaction | null;
  isLoadingData: boolean;
  isLoadingTransactions: boolean;
  isLoadingStockLogs: boolean;
  isMutating: boolean;
  dataError: string | null;
  transactionsError: string | null;
  setActiveBranchId: (branchId: number) => void;
  refreshCatalog: (branchOverride?: number | null) => Promise<void>;
  refreshBranches: () => Promise<Branch[]>;
  refreshPromos: () => Promise<void>;
  refreshStockLogs: (branchOverride?: number | 'ALL' | null) => Promise<void>;
  refreshTransactions: (branchOverride?: number | 'ALL' | null) => Promise<void>;
  addBranch: (input: BranchInput) => Promise<Branch>;
  updateBranch: (branch: Branch) => Promise<Branch>;
  deleteBranch: (branchId: number) => Promise<void>;
  addCategory: (input: { name: string; icon: string; sortOrder?: number }) => Promise<void>;
  updateCategory: (cat: CategoryItem) => Promise<void>;
  deleteCategory: (categoryId: number) => Promise<void>;
  addPromo: (input: PromoInput) => Promise<void>;
  updatePromo: (promo: Promo) => Promise<void>;
  deletePromo: (promoId: number) => Promise<void>;
  addToCart: (product: Product) => void;
  updateItemNote: (productId: number, note: string) => void;
  removeFromCart: (productId: number) => void;
  updateQuantity: (productId: number, delta: number) => void;
  clearCart: () => void;
  completeCheckout: (
    paymentMethod: PaymentMethod,
    cashPaid: number,
    cashierName?: string,
    meta?: CheckoutMeta
  ) => Promise<Transaction>;
  voidTransaction: (transactionId: string, reason: string) => Promise<void>;
  selectTransactionForReceipt: (transaction: Transaction) => void;
  resetTransaction: () => void;
  addProduct: (newProduct: ProductInput) => Promise<void>;
  updateProduct: (updatedProduct: Product) => Promise<void>;
  deleteProduct: (productId: number) => Promise<void>;
  adjustStock: (productId: number, delta: number) => Promise<void>;
  transferStock: (payload: {
    fromBranchId: number;
    toBranchId: number;
    productId: number;
    qty: number;
    note?: string;
  }) => Promise<void>;
}

const CashierContext = createContext<CashierContextType | undefined>(undefined);

interface CashierProviderProps {
  children: ReactNode;
}

export function CashierProvider({ children }: CashierProviderProps) {
  const {
    session,
    user,
    isAdmin,
    cashierName,
    branchId: userBranchId,
    isLoading: isAuthLoading,
  } = useAuth();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState<boolean>(false);
  const [isLoadingStockLogs, setIsLoadingStockLogs] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);

  const activeBranchId = isAdmin
    ? selectedBranchId ?? userBranchId ?? branches[0]?.id ?? null
    : userBranchId ?? branches[0]?.id ?? null;

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? null;

  const refreshBranches = useCallback(async (): Promise<Branch[]> => {
    const loadedBranches = await fetchBranches();
    setBranches(loadedBranches);
    return loadedBranches;
  }, []);

  const refreshPromos = useCallback(async (): Promise<void> => {
    const loaded = await fetchPromos();
    setPromos(loaded);
  }, []);

  const refreshCatalog = useCallback(
    async (branchOverride?: number | null): Promise<void> => {
      setIsLoadingData(true);
      setDataError(null);

      try {
        const [loadedBranches, loadedCategories, loadedPromos] = await Promise.all([
          fetchBranches(),
          fetchCategories(),
          fetchPromos(),
        ]);
        setBranches(loadedBranches);
        setCategories(loadedCategories);
        setPromos(loadedPromos);

        const resolvedBranchId =
          typeof branchOverride === 'number'
            ? branchOverride
            : isAdmin
              ? selectedBranchId ?? userBranchId ?? loadedBranches[0]?.id ?? null
              : userBranchId ?? loadedBranches[0]?.id ?? null;

        if (isAdmin && selectedBranchId === null && resolvedBranchId !== null) {
          setSelectedBranchId(resolvedBranchId);
        }

        const loadedProducts = await fetchProducts(resolvedBranchId);
        setProducts(loadedProducts);
      } catch (err) {
        setDataError(
          err instanceof Error ? err.message : 'Gagal memuat data katalog dari Supabase.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [isAdmin, selectedBranchId, userBranchId]
  );

  const refreshStockLogs = useCallback(
    async (branchOverride?: number | 'ALL' | null): Promise<void> => {
      setIsLoadingStockLogs(true);
      try {
        const filterBranchId =
          branchOverride === 'ALL'
            ? null
            : typeof branchOverride === 'number'
              ? branchOverride
              : isAdmin
                ? null
                : activeBranchId;
        const logs = await fetchStockLogs(filterBranchId);
        setStockLogs(logs);
      } catch (err) {
        console.warn('Gagal memuat mutasi stok:', err);
      } finally {
        setIsLoadingStockLogs(false);
      }
    },
    [isAdmin, activeBranchId]
  );

  const refreshTransactions = useCallback(
    async (branchOverride?: number | 'ALL' | null): Promise<void> => {
      setIsLoadingTransactions(true);
      setTransactionsError(null);

      try {
        const filterBranchId =
          branchOverride === 'ALL'
            ? null
            : typeof branchOverride === 'number'
              ? branchOverride
              : isAdmin
                ? null
                : activeBranchId;

        const loadedTransactions = await fetchTransactions(filterBranchId);
        setTransactions(loadedTransactions);
      } catch (err) {
        setTransactionsError(
          err instanceof Error ? err.message : 'Gagal memuat riwayat transaksi.'
        );
      } finally {
        setIsLoadingTransactions(false);
      }
    },
    [isAdmin, activeBranchId]
  );

  useEffect(() => {
    if (isAuthLoading) return;

    if (!session && !user) {
      setBranches([]);
      setSelectedBranchId(null);
      setCategories([]);
      setProducts([]);
      setPromos([]);
      setStockLogs([]);
      setCart([]);
      setTransactions([]);
      setLastTransaction(null);
      setDataError(null);
      setTransactionsError(null);
      return;
    }

    void refreshCatalog();
  }, [session, user, isAuthLoading, refreshCatalog]);

  function setActiveBranchId(nextBranchId: number): void {
    if (!isAdmin || nextBranchId === activeBranchId) return;
    setSelectedBranchId(nextBranchId);
    setCart([]);
    void refreshCatalog(nextBranchId);
  }

  async function addBranch(input: BranchInput): Promise<Branch> {
    setIsMutating(true);
    try {
      const created = await createBranchInDb(input);
      setBranches((prev) => [...prev, created]);
      return created;
    } finally {
      setIsMutating(false);
    }
  }

  async function updateBranch(branch: Branch): Promise<Branch> {
    setIsMutating(true);
    try {
      const updated = await updateBranchInDb(branch);
      setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      return updated;
    } finally {
      setIsMutating(false);
    }
  }

  async function deleteBranch(branchId: number): Promise<void> {
    setIsMutating(true);
    try {
      await deleteBranchInDb(branchId);
      setBranches((prev) => prev.filter((b) => b.id !== branchId));
      if (selectedBranchId === branchId) setSelectedBranchId(null);
    } finally {
      setIsMutating(false);
    }
  }

  async function addCategory(input: {
    name: string;
    icon: string;
    sortOrder?: number;
  }): Promise<void> {
    setIsMutating(true);
    try {
      const created = await createCategoryInDb(input);
      setCategories((prev) => [...prev, created]);
    } finally {
      setIsMutating(false);
    }
  }

  async function updateCategory(cat: CategoryItem): Promise<void> {
    setIsMutating(true);
    try {
      const updated = await updateCategoryInDb(cat);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } finally {
      setIsMutating(false);
    }
  }

  async function deleteCategory(categoryId: number): Promise<void> {
    setIsMutating(true);
    try {
      await deleteCategoryInDb(categoryId);
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    } finally {
      setIsMutating(false);
    }
  }

  async function addPromo(input: PromoInput): Promise<void> {
    setIsMutating(true);
    try {
      const created = await createPromoInDb(input);
      setPromos((prev) => [created, ...prev]);
    } finally {
      setIsMutating(false);
    }
  }

  async function updatePromo(promo: Promo): Promise<void> {
    setIsMutating(true);
    try {
      const updated = await updatePromoInDb(promo);
      setPromos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } finally {
      setIsMutating(false);
    }
  }

  async function deletePromo(promoId: number): Promise<void> {
    setIsMutating(true);
    try {
      await deletePromoInDb(promoId);
      setPromos((prev) => prev.filter((p) => p.id !== promoId));
    } finally {
      setIsMutating(false);
    }
  }

  function addToCart(product: Product): void {
    if (product.stock <= 0) return;

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((item) => item.product.id === product.id);
      if (existingIndex > -1) {
        if (prevCart[existingIndex].quantity >= product.stock) return prevCart;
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

  function updateItemNote(productId: number, note: string): void {
    setCart((prevCart) =>
      prevCart.map((item) =>
        item.product.id === productId ? { ...item, note } : item
      )
    );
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
            if (delta > 0 && newQty > item.product.stock) return item;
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
    overrideCashierName?: string,
    meta?: CheckoutMeta
  ): Promise<Transaction> {
    const subtotal = calculateSubtotal(cart);
    const discountAmount = calculateDiscount(subtotal, meta?.promo);
    const afterDiscount = Math.max(0, subtotal - discountAmount);
    const tax = calculateTax(afterDiscount);
    const grandTotal = calculateGrandTotal(afterDiscount, tax);
    const change = calculateChange(cashPaid, grandTotal);

    const transactionItems: TransactionItem[] = cart.map((cartItem) => ({
      id: cartItem.product.id,
      name: cartItem.product.name,
      price: cartItem.product.price,
      quantity: cartItem.quantity,
      subtotal: cartItem.product.price * cartItem.quantity,
      notes: cartItem.note?.trim() || undefined,
    }));

    setIsMutating(true);
    try {
      const savedTransaction = await saveTransactionAndDeductStock({
        invoiceNumber: generateInvoiceNumber(),
        formattedDate: formatTransactionDate(new Date()),
        items: transactionItems,
        subtotal,
        discountAmount,
        promoCode: discountAmount > 0 ? meta?.promo?.code ?? null : null,
        tax,
        total: grandTotal,
        paymentMethod,
        cashPaid,
        change,
        cashierName: overrideCashierName || cashierName || 'Kasir',
        customerName: meta?.customerName?.trim() || null,
        tableNumber: meta?.tableNumber?.trim() || null,
        userId: user?.id ?? null,
        branchId: activeBranchId,
        branchName: activeBranch?.name,
      });

      setLastTransaction(savedTransaction);
      setTransactions((prev) => [savedTransaction, ...prev]);
      setCart([]);

      void notifyTransactionCompleted(savedTransaction);
      if (savedTransaction.lowStockItems && savedTransaction.lowStockItems.length > 0) {
        void notifyLowStock(savedTransaction.lowStockItems, activeBranch?.name, isAdmin);
        const firstLow = savedTransaction.lowStockItems[0];
        void sendRemotePushToRole({
          title: 'Peringatan Stok Menipis',
          body: `${firstLow.name} sisa ${firstLow.stock}${
            activeBranch?.name ? ` di ${activeBranch.name}` : ''
          }.`,
          targetRole: 'admin',
          branchId: activeBranchId,
          data: { screen: '/admin/inventory', productId: firstLow.productId },
        });
      }

      void refreshCatalog(activeBranchId);
      return savedTransaction;
    } finally {
      setIsMutating(false);
    }
  }

  async function voidTransaction(transactionId: string, reason: string): Promise<void> {
    setIsMutating(true);
    try {
      await voidTransactionInDb({
        transactionId,
        reason,
        actorName: cashierName || 'Admin',
      });
      await Promise.all([refreshTransactions(), refreshCatalog(activeBranchId)]);
    } finally {
      setIsMutating(false);
    }
  }

  function selectTransactionForReceipt(transaction: Transaction): void {
    setLastTransaction(transaction);
  }

  function resetTransaction(): void {
    setLastTransaction(null);
  }

  async function addProduct(newProductData: ProductInput): Promise<void> {
    setIsMutating(true);
    try {
      const created = await createProductInDb(newProductData, activeBranchId);
      setProducts((currentProducts) => [created, ...currentProducts]);
      void logStockChangeInDb({
        branchId: activeBranchId,
        productId: created.id,
        productName: created.name,
        delta: created.stock,
        newStock: created.stock,
        reason: 'RESTOK',
        note: 'Produk baru ditambahkan',
        actorName: cashierName || 'Admin',
      });
    } finally {
      setIsMutating(false);
    }
  }

  async function updateProduct(updatedProduct: Product): Promise<void> {
    const previous = products.find((p) => p.id === updatedProduct.id);
    setIsMutating(true);
    try {
      const saved = await updateProductInDb(
        updatedProduct,
        previous?.imageUri,
        activeBranchId
      );
      setProducts((currentProducts) =>
        currentProducts.map((p) => (p.id === saved.id ? saved : p))
      );

      if (previous && previous.stock !== saved.stock) {
        const delta = saved.stock - previous.stock;
        void logStockChangeInDb({
          branchId: activeBranchId,
          productId: saved.id,
          productName: saved.name,
          delta,
          newStock: saved.stock,
          reason: delta > 0 ? 'RESTOK' : 'PENYESUAIAN',
          note: 'Edit produk dari Inventory',
          actorName: cashierName || 'Admin',
        });
      }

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
    const target = products.find((p) => p.id === productId);
    setIsMutating(true);
    try {
      await deleteProductInDb(productId, target?.imageUri);
      setProducts((currentProducts) => currentProducts.filter((p) => p.id !== productId));
      setCart((currentCart) => currentCart.filter((item) => item.product.id !== productId));
    } finally {
      setIsMutating(false);
    }
  }

  async function adjustStock(productId: number, delta: number): Promise<void> {
    const target = products.find((p) => p.id === productId);
    if (!target) return;

    const updatedStock = Math.max(0, target.stock + delta);
    await updateProductStockInDb(productId, updatedStock, activeBranchId);

    void logStockChangeInDb({
      branchId: activeBranchId,
      productId,
      productName: target.name,
      delta: updatedStock - target.stock,
      newStock: updatedStock,
      reason: delta > 0 ? 'RESTOK' : 'PENYESUAIAN',
      note: 'Penyesuaian cepat di Inventory',
      actorName: cashierName || 'Admin',
    });

    setProducts((currentProducts) =>
      currentProducts.map((p) => (p.id === productId ? { ...p, stock: updatedStock } : p))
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

    if (delta < 0 && updatedStock <= 10) {
      void notifyLowStock(
        [{ productId, name: target.name, stock: updatedStock }],
        activeBranch?.name,
        isAdmin
      );
    }
  }

  async function transferStock(payload: {
    fromBranchId: number;
    toBranchId: number;
    productId: number;
    qty: number;
    note?: string;
  }): Promise<void> {
    setIsMutating(true);
    try {
      await transferBranchStockInDb({
        ...payload,
        actorName: cashierName || 'Admin',
      });
      await Promise.all([refreshCatalog(activeBranchId), refreshStockLogs()]);
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <CashierContext.Provider
      value={{
        branches,
        activeBranchId,
        activeBranch,
        categories,
        products,
        promos,
        stockLogs,
        cart,
        transactions,
        lastTransaction,
        isLoadingData,
        isLoadingTransactions,
        isLoadingStockLogs,
        isMutating,
        dataError,
        transactionsError,
        setActiveBranchId,
        refreshCatalog,
        refreshBranches,
        refreshPromos,
        refreshStockLogs,
        refreshTransactions,
        addBranch,
        updateBranch,
        deleteBranch,
        addCategory,
        updateCategory,
        deleteCategory,
        addPromo,
        updatePromo,
        deletePromo,
        addToCart,
        updateItemNote,
        removeFromCart,
        updateQuantity,
        clearCart,
        completeCheckout,
        voidTransaction,
        selectTransactionForReceipt,
        resetTransaction,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        transferStock,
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
