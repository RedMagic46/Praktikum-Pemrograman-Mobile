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
  fetchProducts,
  fetchTransactions,
  createProductInDb,
  updateProductInDb,
  deleteProductInDb,
  updateProductStockInDb,
  saveTransactionAndDeductStock,
} from '../services/supabaseDataService';
import {
  notifyLowStock,
  notifyTransactionCompleted,
} from '../services/notificationService';
import {
  calculateSubtotal,
  calculateTax,
  calculateGrandTotal,
  calculateChange,
  generateInvoiceNumber,
  formatTransactionDate,
} from '../utils/cashierUtils';

interface CashierContextType {
  branches: Branch[];
  activeBranchId: number | null;
  activeBranch: Branch | null;
  categories: CategoryItem[];
  products: Product[];
  cart: CartItem[];
  transactions: Transaction[];
  lastTransaction: Transaction | null;
  isLoadingData: boolean;
  isLoadingTransactions: boolean;
  isMutating: boolean;
  dataError: string | null;
  transactionsError: string | null;
  setActiveBranchId: (branchId: number) => void;
  refreshCatalog: (branchOverride?: number | null) => Promise<void>;
  refreshBranches: () => Promise<Branch[]>;
  refreshTransactions: (branchOverride?: number | 'ALL' | null) => Promise<void>;
  addBranch: (input: BranchInput) => Promise<Branch>;
  updateBranch: (branch: Branch) => Promise<Branch>;
  deleteBranch: (branchId: number) => Promise<void>;
  addToCart: (product: Product) => void;
  removeFromCart: (productId: number) => void;
  updateQuantity: (productId: number, delta: number) => void;
  clearCart: () => void;
  completeCheckout: (
    paymentMethod: PaymentMethod,
    cashPaid: number,
    cashierName?: string
  ) => Promise<Transaction>;
  selectTransactionForReceipt: (transaction: Transaction) => void;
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
  const { session, user, isAdmin, branchId: userBranchId, isLoading: isAuthLoading } =
    useAuth();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);

  const activeBranchId = isAdmin
    ? selectedBranchId ?? userBranchId ?? branches[0]?.id ?? null
    : userBranchId ?? branches[0]?.id ?? null;

  const activeBranch =
    branches.find((b) => b.id === activeBranchId) ?? null;

  const refreshBranches = useCallback(async (): Promise<Branch[]> => {
    const loadedBranches = await fetchBranches();
    setBranches(loadedBranches);
    return loadedBranches;
  }, []);

  const refreshCatalog = useCallback(
    async (branchOverride?: number | null): Promise<void> => {
      setIsLoadingData(true);
      setDataError(null);

      try {
        const [loadedBranches, loadedCategories] = await Promise.all([
          fetchBranches(),
          fetchCategories(),
        ]);
        setBranches(loadedBranches);
        setCategories(loadedCategories);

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
          err instanceof Error
            ? err.message
            : 'Gagal memuat data katalog dari Supabase.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [isAdmin, selectedBranchId, userBranchId]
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
          err instanceof Error
            ? err.message
            : 'Gagal memuat riwayat transaksi dari Supabase.'
        );
      } finally {
        setIsLoadingTransactions(false);
      }
    },
    [isAdmin, activeBranchId]
  );

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    if (!session && !user) {
      setBranches([]);
      setSelectedBranchId(null);
      setCategories([]);
      setProducts([]);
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
    if (!isAdmin || nextBranchId === activeBranchId) {
      return;
    }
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
      if (selectedBranchId === branchId) {
        setSelectedBranchId(null);
      }
    } finally {
      setIsMutating(false);
    }
  }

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
        cashierName: cashierName || 'Kasir',
        userId: user?.id ?? null,
        branchId: activeBranchId,
        branchName: activeBranch?.name,
      });

      setLastTransaction(savedTransaction);
      setTransactions((prev) => [savedTransaction, ...prev]);
      setCart([]);

      // Notifikasi operasional otomatis (best-effort)
      void notifyTransactionCompleted(savedTransaction);
      if (savedTransaction.lowStockItems && savedTransaction.lowStockItems.length > 0) {
        void notifyLowStock(savedTransaction.lowStockItems, activeBranch?.name, isAdmin);
      }

      void refreshCatalog(activeBranchId);
      return savedTransaction;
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
    await updateProductStockInDb(productId, updatedStock, activeBranchId);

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

    if (delta < 0 && updatedStock <= 10) {
      void notifyLowStock(
        [{ productId, name: target.name, stock: updatedStock }],
        activeBranch?.name,
        isAdmin
      );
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
        cart,
        transactions,
        lastTransaction,
        isLoadingData,
        isLoadingTransactions,
        isMutating,
        dataError,
        transactionsError,
        setActiveBranchId,
        refreshCatalog,
        refreshBranches,
        refreshTransactions,
        addBranch,
        updateBranch,
        deleteBranch,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        completeCheckout,
        selectTransactionForReceipt,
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
