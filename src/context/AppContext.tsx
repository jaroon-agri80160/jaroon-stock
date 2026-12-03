"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { CartItem, Product, UserProfile, UserRole } from "@/types";
import { INITIAL_PRODUCTS } from "@/data/mockProducts";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const CART_STORAGE_KEY = "jaroon_cart_v1";

interface AppContextType {
  role: UserRole;
  actualRole: UserRole;
  setRole: (role: UserRole) => void;
  currentUser: UserProfile | null;
  signOut: () => Promise<void>;
  isOnlineOrderEnabled: boolean;
  setIsOnlineOrderEnabled: (
    enabled: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  isPriceVisible: boolean;
  setIsPriceVisible: (
    visible: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  isLoadingProducts: boolean;
  refreshProducts: () => Promise<void>;
  adjustStock: (
    productId: string,
    delta: number,
    actionType?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  cart: CartItem[];
  addToCart: (product: Product, quantity: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  totalCartItems: number;
  isDbConnected: boolean;
  isEnvLoaded: boolean;
  dbError: string | null;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<UserRole>("general");
  const [actualRole, setActualRole] = useState<UserRole>("general");
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isOnlineOrderEnabled, setOnlineOrderState] = useState<boolean>(false);
  const [isPriceVisible, setPriceVisibleState] = useState<boolean>(true);
  const [products, setProducts] = useState<Product[]>(
    isSupabaseConfigured ? [] : INITIAL_PRODUCTS
  );
  const [isLoadingProducts, setIsLoadingProducts] =
    useState<boolean>(isSupabaseConfigured);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartHydrated, setIsCartHydrated] = useState<boolean>(false);
  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);

  // โหลดตะกร้าสินค้าจาก localStorage ตอนเปิดหน้าเว็บ (แก้ Bug 4: รีเฟรชแล้วของไม่หาย)
  useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) {
          setCart(parsed);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setIsCartHydrated(true);
    }
  }, []);

  // บันทึกตะกร้าลง localStorage ทุกครั้งที่มีการเปลี่ยนแปลง
  useEffect(() => {
    if (!isCartHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart, isCartHydrated]);

  // ดึงสินค้าทั้งหมดแบบวนลูปทีละ 1,000 แถว (แก้ Bug 7: รองรับเกิน 1,000 รายการ)
  const refreshProducts = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    const pageSize = 1000;
    let from = 0;
    const allRows: Array<{
      id: string;
      sku: string;
      name: string;
      category: string;
      unit: string;
      price: number | string;
      stock: number | string;
    }> = [];

    while (true) {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("sku", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) {
        setDbError(error.message);
        setIsDbConnected(false);
        return;
      }

      if (!data || data.length === 0) {
        break;
      }

      allRows.push(...data);
      if (data.length < pageSize) {
        break;
      }
      from += pageSize;
    }

    const mappedProducts: Product[] = allRows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      category: row.category,
      unit: row.unit,
      price: Number(row.price),
      stock: Number(row.stock),
    }));

    setProducts(mappedProducts);
    setDbError(null);
    setIsDbConnected(true);

    // ซิงก์ราคาและสต็อกล่าสุดเข้ากับตะกร้าสินค้า (แก้ Bug 4)
    const productMap = new Map(mappedProducts.map((p) => [p.id, p]));
    setCart((prevCart) =>
      prevCart
        .map((item) => {
          const latest = productMap.get(item.product.id);
          if (!latest || latest.stock <= 0) return null;
          return {
            product: latest,
            quantity: Math.min(latest.stock, item.quantity),
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }, []);

  const fetchSystemSettings = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from("system_settings")
      .select("is_online_order_enabled, is_price_visible")
      .eq("id", 1)
      .maybeSingle();

    if (!error && data) {
      setOnlineOrderState(Boolean(data.is_online_order_enabled));
      if (typeof data.is_price_visible === "boolean") {
        setPriceVisibleState(data.is_price_visible);
      }
    }
  }, []);

  // ดึงข้อมูลสิทธิ์ผู้ใช้และรองรับกรณีบัญชีเพิ่งสมัครใหม่ (แก้ Bug 5)
  const fetchUserProfile = useCallback(
    async (userId: string, fallbackEmail?: string, fallbackName?: string) => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (!error && data) {
        const validRole: UserRole =
          data.role === "admin" ||
          data.role === "advance" ||
          data.role === "user" ||
          data.role === "general"
            ? data.role
            : "user";

        const profile: UserProfile = {
          id: data.id,
          email: data.email,
          full_name: data.full_name || data.email,
          role: validRole,
          created_at: data.created_at,
        };
        setCurrentUser(profile);
        setActualRole(validRole);
        setRole(validRole);
        return;
      }

      // กรณี Trigger สร้าง profile ยังทำงานไม่เสร็จ ให้กำหนดสิทธิ์เริ่มต้นเป็น user
      if (fallbackEmail) {
        const tempProfile: UserProfile = {
          id: userId,
          email: fallbackEmail,
          full_name: fallbackName || fallbackEmail,
          role: "user",
        };
        setCurrentUser(tempProfile);
        setActualRole("user");
        setRole("user");
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoadingProducts(false);
      return;
    }

    let isMounted = true;
    Promise.all([refreshProducts(), fetchSystemSettings()]).finally(() => {
      if (isMounted) {
        setIsLoadingProducts(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        fetchUserProfile(
          session.user.id,
          session.user.email,
          session.user.user_metadata?.full_name
        );
      } else {
        setCurrentUser(null);
        setActualRole("general");
        setRole("general");
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      if (session?.user) {
        fetchUserProfile(
          session.user.id,
          session.user.email,
          session.user.user_metadata?.full_name
        );
      } else {
        setCurrentUser(null);
        setActualRole("general");
        setRole("general");
      }
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchSystemSettings();
        refreshProducts();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshProducts, fetchSystemSettings, fetchUserProfile]);

  // บันทึกการตั้งค่าด้วย upsert (แก้ Bug 3)
  const setIsOnlineOrderEnabled = async (
    enabled: boolean
  ): Promise<{ ok: boolean; error?: string }> => {
    if (role !== "admin") {
      return { ok: false, error: "จำกัดสิทธิ์เฉพาะผู้ดูแลหน้าร้าน (Admin)" };
    }

    const previous = isOnlineOrderEnabled;
    setOnlineOrderState(enabled);

    if (isSupabaseConfigured && isDbConnected) {
      const { error } = await supabase.from("system_settings").upsert(
        {
          id: 1,
          is_online_order_enabled: enabled,
          is_price_visible: isPriceVisible,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (error) {
        setOnlineOrderState(previous);
        return { ok: false, error: error.message };
      }
    }

    return { ok: true };
  };

  const setIsPriceVisible = async (
    visible: boolean
  ): Promise<{ ok: boolean; error?: string }> => {
    if (role !== "admin") {
      return { ok: false, error: "จำกัดสิทธิ์เฉพาะผู้ดูแลหน้าร้าน (Admin)" };
    }

    const previous = isPriceVisible;
    setPriceVisibleState(visible);

    if (isSupabaseConfigured && isDbConnected) {
      const { error } = await supabase.from("system_settings").upsert(
        {
          id: 1,
          is_online_order_enabled: isOnlineOrderEnabled,
          is_price_visible: visible,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (error) {
        setPriceVisibleState(previous);
        return { ok: false, error: error.message };
      }
    }

    return { ok: true };
  };

  // ปรับสต็อกด่วนอย่างปลอดภัย ดึงยอดล่าสุดก่อนอัปเดตและลงประวัติจริง (แก้ Bug 1)
  const adjustStock = async (
    productId: string,
    delta: number,
    actionType = "adjust"
  ): Promise<{ ok: boolean; error?: string }> => {
    if (role !== "admin") {
      return { ok: false, error: "จำกัดสิทธิ์เฉพาะผู้ดูแลหน้าร้าน (Admin)" };
    }

    const target = products.find((p) => p.id === productId);
    if (!target) return { ok: false, error: "ไม่พบสินค้า" };

    if (isSupabaseConfigured && isDbConnected) {
      const { data: latestRow, error: fetchErr } = await supabase
        .from("products")
        .select("stock, sku")
        .eq("id", productId)
        .single();

      if (fetchErr || !latestRow) {
        return { ok: false, error: "ไม่สามารถดึงยอดสต็อกล่าสุดได้" };
      }

      const currentStock = Number(latestRow.stock);
      const nextStock = Math.max(0, currentStock + delta);
      const actualDelta = nextStock - currentStock;

      if (actualDelta === 0) {
        setProducts((prev) =>
          prev.map((item) =>
            item.id === productId ? { ...item, stock: nextStock } : item
          )
        );
        return { ok: true };
      }

      const { error: updateErr } = await supabase
        .from("products")
        .update({ stock: nextStock, updated_at: new Date().toISOString() })
        .eq("id", productId);

      if (updateErr) {
        await refreshProducts();
        return {
          ok: false,
          error: "บันทึกไม่สำเร็จ (กรุณาล็อกอินด้วยบัญชี Admin จริงในระบบ)",
        };
      }

      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId ? { ...item, stock: nextStock } : item
        )
      );

      const { error: logErr } = await supabase.from("stock_logs").insert({
        product_id: productId,
        change_amount: actualDelta,
        balance_after: nextStock,
        action_type: actionType,
        reference_id: latestRow.sku || target.sku,
        actor_id: currentUser?.id || null,
      });

      if (logErr) {
        console.error("Failed to insert stock_logs:", logErr.message);
      }

      return { ok: true };
    }

    // โหมดออฟไลน์ / Mock
    const nextStock = Math.max(0, target.stock + delta);
    setProducts((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, stock: nextStock } : item
      )
    );
    return { ok: true };
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setActualRole("general");
    setRole("general");
    setCart([]);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const addToCart = (product: Product, quantity: number) => {
    if (product.stock <= 0 || quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const cappedQty = Math.min(product.stock, existing.quantity + quantity);
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, product, quantity: cappedQty }
            : item
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, quantity) }];
    });
  };

  const updateCartQty = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const latestProduct =
          products.find((p) => p.id === productId) || item.product;
        return {
          product: latestProduct,
          quantity: Math.min(latestProduct.stock, quantity),
        };
      })
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <AppContext.Provider
      value={{
        role,
        actualRole,
        setRole,
        currentUser,
        signOut,
        isOnlineOrderEnabled,
        setIsOnlineOrderEnabled,
        isPriceVisible,
        setIsPriceVisible,
        products,
        setProducts,
        isLoadingProducts,
        refreshProducts,
        adjustStock,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        totalCartItems,
        isDbConnected,
        isEnvLoaded: isSupabaseConfigured,
        dbError,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}

export type { UserRole };