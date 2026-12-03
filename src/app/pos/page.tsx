"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ScanBarcode,
  Trash2,
  Plus,
  Minus,
  Printer,
  CheckCircle2,
  Lock,
  Banknote,
  QrCode,
  ReceiptText,
  X,
  History,
  Ban,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { Product, OrderRecord } from "@/types";

interface PosLineItem {
  product: Product;
  quantity: number;
}

interface CompletedReceipt {
  billNo: string;
  items: PosLineItem[];
  subtotalAmount: number;
  shippingFee: number;
  discountAmount: number;
  netTotal: number;
  receivedAmount: number;
  changeAmount: number;
  paymentMethod: string;
  cashierName: string;
  ordererName: string;
  customerName: string;
  thaiDateTime: string;
  isCopy: boolean;
}

const THAI_SHORT_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

const DEFAULT_CUSTOMER_OPTIONS = [
  "(0) ลูกค้าเงินสด",
  "(1) ลูกค้าสมาชิกทั่วไป",
  "(2) ลูกค้าเครดิต / เงินเชื่อ",
  "(3) ลูกค้าขายส่ง / ร้านค้า",
];

const ORDERER_OPTIONS = [
  "รับเอง",
  "จัดส่งถึงที่ (รถร้าน)",
  "สั่งทางโทรศัพท์ / LINE",
  "ฝากขนส่ง / รถโดยสาร",
];

function formatThaiReceiptDate(date: Date): string {
  const day = date.getDate();
  const month = THAI_SHORT_MONTHS[date.getMonth()];
  const buddhistYearShort = String((date.getFullYear() + 543) % 100).padStart(
    2,
    "0"
  );
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${day} ${month} ${buddhistYearShort} ${hh}:${mm}:${ss}`;
}

export default function PosCashierPage() {
  const {
    products,
    setProducts,
    refreshProducts,
    role,
    currentUser,
    isDbConnected,
  } = useApp();

  const [scanInput, setScanInput] = useState("");
  const [billItems, setBillItems] = useState<PosLineItem[]>([]);
  const [receivedAmount, setReceivedAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">("cash");

  const [memberOptions, setMemberOptions] = useState<string[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState("(0) ลูกค้าเงินสด");
  const [customCustomer, setCustomCustomer] = useState("");

  const [selectedOrderer, setSelectedOrderer] = useState("รับเอง");
  const [customOrderer, setCustomOrderer] = useState("");

  const [shippingFee, setShippingFee] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [isCopyReceipt, setIsCopyReceipt] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<CompletedReceipt | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // State สำหรับดูบิลวันนี้และยกเลิกบิล (Void) จากหน้า POS โดยตรง
  const [isTodayBillsOpen, setIsTodayBillsOpen] = useState(false);
  const [todayOrders, setTodayOrders] = useState<OrderRecord[]>([]);
  const [loadingTodayBills, setLoadingTodayBills] = useState(false);
  const [voidTargetOrder, setVoidTargetOrder] = useState<OrderRecord | null>(
    null
  );
  const [voidReason, setVoidReason] = useState("ลูกค้าเปลี่ยนรายการ / คีย์ผิด");
  const [isVoiding, setIsVoiding] = useState(false);

  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [billItems.length]);

  useEffect(() => {
    const loadMembers = async () => {
      if (!isSupabaseConfigured || !isDbConnected) return;
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("role", "user")
        .order("full_name", { ascending: true });

      if (!error && data && data.length > 0) {
        const formatted = data.map(
          (m, idx) => `(${idx + 10}) ${m.full_name || m.email}`
        );
        setMemberOptions(formatted);
      }
    };
    loadMembers();
  }, [isDbConnected]);

  if (role !== "admin") {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          จำกัดสิทธิ์เฉพาะผู้ดูแลหน้าร้าน (Admin)
        </h1>
        <p className="text-sm text-slate-500">
          กรุณาเข้าสู่ระบบด้วยบัญชี Admin เพื่อใช้งานหน้าจุดขาย (POS)
        </p>
      </div>
    );
  }

  const handlePrintReceipt = () => {
    document.body.dataset.printMode = "receipt";
    const cleanup = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 120);
    });
  };

  const loadTodayOrders = async () => {
    setIsTodayBillsOpen(true);
    if (!isSupabaseConfigured) return;
    setLoadingTodayBills(true);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .gte("created_at", startOfDay.toISOString())
      .order("created_at", { ascending: false })
      .limit(50);

    if (!error && data) {
      setTodayOrders(data as OrderRecord[]);
    }
    setLoadingTodayBills(false);
  };

  const handleConfirmVoidFromPos = async () => {
    if (!voidTargetOrder || isVoiding) return;
    setIsVoiding(true);

    try {
      if (isSupabaseConfigured) {
        const { error: rpcError } = await supabase.rpc("void_pos_bill", {
          p_order_id: voidTargetOrder.id,
          p_reason: voidReason.trim() || "ยกเลิกบิลหน้าร้าน",
          p_actor_id: currentUser?.id || null,
        });

        if (rpcError) {
          // Fallback กรณียังไม่ได้สร้างฟังก์ชัน void_pos_bill ใน SQL
          const { error: updErr } = await supabase
            .from("orders")
            .update({
              status: "voided",
              void_reason: voidReason.trim() || "ยกเลิกบิลหน้าร้าน",
              voided_at: new Date().toISOString(),
            })
            .eq("id", voidTargetOrder.id);

          if (updErr) {
            await supabase
              .from("orders")
              .update({ status: "voided" })
              .eq("id", voidTargetOrder.id);
          }

          for (const item of voidTargetOrder.order_items || []) {
            const matchedProd = products.find(
              (p) => p.id === item.product_id || p.name === item.product_name
            );
            if (matchedProd) {
              const { data: latestRow } = await supabase
                .from("products")
                .select("stock")
                .eq("id", matchedProd.id)
                .single();
              const nextStock =
                (Number(latestRow?.stock) || matchedProd.stock) +
                Number(item.quantity);
              await supabase
                .from("products")
                .update({
                  stock: nextStock,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", matchedProd.id);
              await supabase.from("stock_logs").insert({
                product_id: matchedProd.id,
                change_amount: Number(item.quantity),
                balance_after: nextStock,
                action_type: "void_bill",
                reference_id: voidTargetOrder.bill_no,
                actor_id: currentUser?.id || null,
              });
            }
          }
        }

        await refreshProducts();
      }

      setTodayOrders((prev) =>
        prev.map((o) =>
          o.id === voidTargetOrder.id
            ? {
                ...o,
                status: "voided",
                void_reason: voidReason.trim() || "ยกเลิกบิลหน้าร้าน",
              }
            : o
        )
      );
      setStatusMsg(
        `ยกเลิกบิล ${voidTargetOrder.bill_no} และคืนสต็อกสินค้าเรียบร้อยแล้ว`
      );
      setVoidTargetOrder(null);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยกเลิกบิล"
      );
    } finally {
      setIsVoiding(false);
    }
  };

  const handleReprintFromHistoryOrder = (ord: OrderRecord) => {
    const mappedItems: PosLineItem[] = (ord.order_items || []).map(
      (it, idx) => {
        const matched = products.find(
          (p) => p.id === it.product_id || p.name === it.product_name
        );
        return {
          product: matched || {
            id: it.product_id || `item-${idx}`,
            sku: "-",
            name: it.product_name,
            category: "ทั่วไป",
            unit: "ชิ้น",
            price: Number(it.unit_price) || 0,
            stock: 0,
          },
          quantity: Number(it.quantity) || 1,
        };
      }
    );

    const subtotal = mappedItems.reduce(
      (sum, i) => sum + i.product.price * i.quantity,
      0
    );

    setLastReceipt({
      billNo: ord.bill_no,
      items: mappedItems,
      subtotalAmount: subtotal,
      shippingFee: Number(ord.shipping_fee) || 0,
      discountAmount: Number(ord.discount_amount) || 0,
      netTotal: Number(ord.total_amount) || subtotal,
      receivedAmount:
        Number(ord.received_amount) || Number(ord.total_amount) || subtotal,
      changeAmount: Number(ord.change_amount) || 0,
      paymentMethod: ord.payment_method === "cash" ? "เงินสด" : "โอนเงิน",
      cashierName: ord.cashier_name || currentUser?.full_name || "มัณฑนา",
      ordererName: ord.orderer_name || "รับเอง",
      customerName: ord.customer_name || "(0) ลูกค้าเงินสด",
      thaiDateTime: formatThaiReceiptDate(new Date(ord.created_at)),
      isCopy: true,
    });
    setIsCopyReceipt(true);
    setIsTodayBillsOpen(false);
  };

  const addProductToBill = (product: Product) => {
    setBillItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setStatusMsg(null);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = scanInput.trim().toLowerCase();
    if (!query) return;

    const exactMatch = products.find((p) => p.sku.toLowerCase() === query);
    if (exactMatch) {
      addProductToBill(exactMatch);
      setScanInput("");
      return;
    }

    const nameMatch = products.find((p) => p.name.toLowerCase().includes(query));
    if (nameMatch) {
      addProductToBill(nameMatch);
      setScanInput("");
    } else {
      setStatusMsg(`ไม่พบสินค้ารหัสหรือชื่อ "${scanInput}"`);
    }
  };

  const updateItemQty = (productId: string, newQty: number) => {
    if (newQty <= 0) {
      setBillItems((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setBillItems((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, quantity: newQty } : i
      )
    );
  };

  const subtotalAmount = billItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const netTotal = Math.max(0, subtotalAmount + shippingFee - discountAmount);
  const numericReceived =
    paymentMethod === "transfer" ? netTotal : Number(receivedAmount) || 0;
  const changeAmount = Math.max(0, numericReceived - netTotal);

  const handleCheckout = async () => {
    if (billItems.length === 0) return;
    if (paymentMethod === "cash" && numericReceived < netTotal) {
      setStatusMsg("ยอดเงินที่รับมาต้องไม่น้อยกว่ายอดสุทธิ");
      return;
    }

    const finalCustomer =
      selectedCustomer === "__custom__"
        ? customCustomer.trim() || "(0) ลูกค้าเงินสด"
        : selectedCustomer;

    const finalOrderer =
      selectedOrderer === "__custom__"
        ? customOrderer.trim() || "รับเอง"
        : selectedOrderer;

    setIsSubmitting(true);
    const now = new Date();
    const buddhistYearShort = String((now.getFullYear() + 543) % 100).padStart(
      2,
      "0"
    );
    const random5Digits = String(Math.floor(10000 + Math.random() * 90000));
    const billNo = `R${buddhistYearShort}-${random5Digits}`;

    try {
      if (isSupabaseConfigured && isDbConnected && currentUser) {
        const payloadItems = billItems.map((item) => ({
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.product.price,
        }));

        const { error } = await supabase.rpc("create_pos_bill", {
          p_bill_no: billNo,
          p_total_amount: netTotal,
          p_received_amount: numericReceived,
          p_change_amount: changeAmount,
          p_payment_method: paymentMethod,
          p_cashier_id: currentUser.id,
          p_items: payloadItems,
        });

        if (error) throw error;

        // บันทึกรายละเอียดหัวบิลเพิ่มเติมลงตาราง orders สำหรับพิมพ์บิลย้อนหลัง
        await supabase
          .from("orders")
          .update({
            customer_name: finalCustomer,
            orderer_name: finalOrderer,
            shipping_fee: shippingFee,
            discount_amount: discountAmount,
            cashier_name: currentUser.full_name || "มัณฑนา",
          })
          .eq("bill_no", billNo);

        await refreshProducts();
      } else {
        const deductMap = new Map(
          billItems.map((b) => [b.product.id, b.quantity])
        );
        setProducts((prev) =>
          prev.map((p) => {
            const minus = deductMap.get(p.id) || 0;
            return minus > 0
              ? { ...p, stock: Math.max(0, p.stock - minus) }
              : p;
          })
        );
      }

      setLastReceipt({
        billNo,
        items: [...billItems],
        subtotalAmount,
        shippingFee,
        discountAmount,
        netTotal,
        receivedAmount: numericReceived,
        changeAmount,
        paymentMethod: paymentMethod === "cash" ? "เงินสด" : "โอนเงิน",
        cashierName: currentUser?.full_name || "มัณฑนา",
        ordererName: finalOrderer,
        customerName: finalCustomer,
        thaiDateTime: formatThaiReceiptDate(now),
        isCopy: false,
      });

      setBillItems([]);
      setReceivedAmount("");
      setShippingFee(0);
      setDiscountAmount(0);
      setIsCopyReceipt(false);
      setStatusMsg(null);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการออกบิล";
      setStatusMsg(`ออกบิลไม่สำเร็จ: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalQuantitySum = lastReceipt
    ? lastReceipt.items.reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* ฝั่งซ้าย: สแกนสินค้า + รายการในบิล */}
      <div className="lg:col-span-7 space-y-4 print:hidden">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-bold text-base sm:text-lg text-slate-900 flex items-center space-x-2">
              <ScanBarcode className="h-5 w-5 text-emerald-600" />
              <span>จุดขายหน้าร้าน (Web POS)</span>
            </h1>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => void loadTodayOrders()}
                className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
              >
                <History className="h-3.5 w-3.5 text-emerald-600" />
                <span>บิลวันนี้ / ยกเลิกบิล</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <input
              ref={barcodeInputRef}
              type="text"
              placeholder="ยิงบาร์โค้ดสินค้า หรือพิมพ์รหัส SKU / ชื่อสินค้า แล้วกด Enter..."
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              className="flex-grow px-4 py-2.5 bg-emerald-50/50 border-2 border-emerald-500 rounded-xl text-sm text-slate-900 font-medium focus:outline-none"
            />
            <button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shrink-0"
            >
              เพิ่มรายการ
            </button>
          </form>

          {statusMsg && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg font-medium">
              {statusMsg}
            </p>
          )}

          <div className="pt-1">
            <p className="text-[11px] font-semibold text-slate-400 mb-2">
              เลือกสินค้าด่วน (คลิกเพื่อเพิ่มลงบิล):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
              {products.slice(0, 12).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToBill(p)}
                  className="flex items-center justify-between gap-2 text-xs bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 px-2.5 py-2 rounded-lg border border-slate-200 transition text-left"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-bold text-slate-900 mr-1.5">
                      {p.sku}
                    </span>
                    <span>{p.name}</span>
                  </div>
                  <span className="font-bold text-emerald-700 shrink-0">
                    ฿{p.price.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-3.5 bg-slate-900 text-white text-xs font-semibold flex justify-between items-center">
            <span>รายการขายปัจจุบัน ({billItems.length} รายการ)</span>
            {billItems.length > 0 && (
              <button
                type="button"
                onClick={() => setBillItems([])}
                className="text-rose-300 hover:text-rose-200"
              >
                ล้างบิลทั้งหมด
              </button>
            )}
          </div>

          {billItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              ยังไม่มีสินค้าในบิล กรุณายิงบาร์โค้ดหรือคลิกเลือกสินค้าด้านบน
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {billItems.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-grow">
                    <span className="text-[11px] font-mono text-slate-400">
                      {product.sku}
                    </span>
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {product.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      ฿{product.price.toLocaleString()} / {product.unit}
                    </p>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateItemQty(product.id, quantity - 1)}
                      className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-100 text-slate-700"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-slate-900">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(product.id, quantity + 1)}
                      className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-100 text-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="text-right w-24 shrink-0">
                    <p className="text-sm font-bold text-emerald-700">
                      ฿{(product.price * quantity).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateItemQty(product.id, 0)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ฝั่งขวา: รับชำระเงิน & ใบเสร็จ */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 print:hidden">
          <div className="bg-slate-900 text-white p-4 rounded-xl flex justify-between items-center">
            <span className="text-sm text-slate-300">ยอดสุทธิ</span>
            <span className="text-2xl sm:text-3xl font-bold text-emerald-400">
              ฿{netTotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-600 block">
                ลูกค้า:
              </label>
              <select
                value={selectedCustomer}
                onChange={(e) => setSelectedCustomer(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 font-medium focus:outline-none focus:border-emerald-500"
              >
                {DEFAULT_CUSTOMER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {memberOptions.length > 0 && (
                  <optgroup label="สมาชิกในระบบ">
                    {memberOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__custom__">+ พิมพ์ระบุชื่อลูกค้าเอง...</option>
              </select>

              {selectedCustomer === "__custom__" && (
                <input
                  type="text"
                  placeholder="ระบุรหัสหรือชื่อลูกค้า..."
                  value={customCustomer}
                  onChange={(e) => setCustomCustomer(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-emerald-400 rounded-lg bg-white text-slate-900 focus:outline-none"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-600 block">
                ผู้สั่ง / การรับของ:
              </label>
              <select
                value={selectedOrderer}
                onChange={(e) => setSelectedOrderer(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 font-medium focus:outline-none focus:border-emerald-500"
              >
                {ORDERER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                <option value="__custom__">+ พิมพ์ระบุผู้สั่งเอง...</option>
              </select>

              {selectedOrderer === "__custom__" && (
                <input
                  type="text"
                  placeholder="ระบุชื่อผู้สั่งหรือการจัดส่ง..."
                  value={customOrderer}
                  onChange={(e) => setCustomOrderer(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-emerald-400 rounded-lg bg-white text-slate-900 focus:outline-none"
                />
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                ค่าส่ง (บาท):
              </label>
              <input
                type="number"
                min={0}
                value={shippingFee}
                onChange={(e) =>
                  setShippingFee(Math.max(0, Number(e.target.value)))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-900 text-right focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                ส่วนลดท้ายบิล (บาท):
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) =>
                  setDiscountAmount(Math.max(0, Number(e.target.value)))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-900 text-right focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPaymentMethod("cash")}
              className={`flex items-center justify-center space-x-1.5 py-2.5 rounded-xl border transition ${
                paymentMethod === "cash"
                  ? "bg-emerald-50 border-emerald-600 text-emerald-800"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <Banknote className="h-4 w-4" />
              <span>รับเงินสด</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod("transfer")}
              className={`flex items-center justify-center space-x-1.5 py-2.5 rounded-xl border transition ${
                paymentMethod === "transfer"
                  ? "bg-emerald-50 border-emerald-600 text-emerald-800"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <QrCode className="h-4 w-4" />
              <span>โอนเงิน / สแกน QR</span>
            </button>
          </div>

          {paymentMethod === "cash" && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                รับเงินสดมา (บาท):
              </label>
              <input
                type="number"
                min={0}
                placeholder="0.00"
                value={receivedAmount}
                onChange={(e) => setReceivedAmount(e.target.value)}
                className="w-full px-4 py-2 text-right text-lg font-bold text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <div className="flex gap-1.5">
                {[100, 500, 1000].map((bank) => (
                  <button
                    key={bank}
                    type="button"
                    onClick={() => setReceivedAmount(String(bank))}
                    className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700"
                  >
                    ฿{bank}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReceivedAmount(String(netTotal))}
                  className="flex-1 py-1.5 bg-emerald-100 hover:bg-emerald-200 rounded-lg text-xs font-semibold text-emerald-800"
                >
                  รับพอดี
                </button>
              </div>
              <div className="flex justify-between items-center pt-1 text-sm font-bold">
                <span className="text-slate-600">เงินทอน:</span>
                <span className="text-lg text-amber-600">
                  ฿
                  {changeAmount.toLocaleString("th-TH", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={billItems.length === 0 || isSubmitting}
            onClick={handleCheckout}
            className="w-full flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white py-3 rounded-xl font-bold text-sm shadow-sm transition"
          >
            <ReceiptText className="h-5 w-5" />
            <span>
              {isSubmitting
                ? "กำลังบันทึกบิล..."
                : "ยืนยันออกบิลและตัดสต็อก"}
            </span>
          </button>
        </div>

        {/* ตัวอย่างใบเสร็จขนาดจริง 8 × 18.5 ซม. (80 × 185 มม.) */}
        {lastReceipt && (
          <div className="bg-white p-4 rounded-xl border border-emerald-300 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div>
                <span className="flex items-center space-x-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>บิลเลขที่ {lastReceipt.billNo}</span>
                </span>
                <span className="text-[11px] text-slate-400 block">
                  ตัวอย่างขนาดจริง 8 × 18.5 ซม.
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <label className="flex items-center space-x-1 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCopyReceipt}
                    onChange={(e) => setIsCopyReceipt(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>พิมพ์สำเนา</span>
                </label>
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="flex items-center space-x-1 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>พิมพ์ใบเสร็จ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLastReceipt(null)}
                  title="ปิดตัวอย่างใบเสร็จ"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto pb-1 print:overflow-visible print:pb-0">
              <div
                id="pos-receipt-print"
                className="mx-auto bg-white text-black pt-[24px] pb-[15px] px-[15px] border border-slate-300 shadow-xs w-[302px] min-h-[699px] box-border text-[11px] leading-[1.3]"
              >
                <div className="flex justify-center mt-[0px] mb-[12px]">
                  <img
                    src="/logo.png"
                    alt="โลโก้ ห้างหุ้นส่วนจำกัดจรูญการเกษตร"
                    className="h-12 w-auto max-w-[140px] object-contain"
                  />
                </div>

                <div className="text-center mb-1">
                  <p className="font-bold text-[14px] tracking-tight">
                    ห้างหุ้นส่วนจำกัดจรูญการเกษตร
                  </p>
                </div>
                <div className="text-[10.5px] space-y-0.5 mb-1.5">
                  <p>384,241 ม.1 ต.นบพิตำ อ.นบพิตำ จ.นครศรีธรรมราช 80160</p>
                  <div className="flex justify-between">
                    <span>TAX ID 0803564000120</span>
                    <span>สาขา สำนักงานใหญ่</span>
                  </div>
                  <p>โทรศัพท์ 088-1797780</p>
                </div>

                <div className="border-[0.5px] border-black py-0.5 px-1 text-center font-semibold text-[11px] mb-1.5">
                  {isCopyReceipt
                    ? "สำเนา ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ"
                    : "ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ"}
                </div>

                <div className="text-[10.5px] space-y-0.5 mb-1.5">
                  <div className="flex justify-between">
                    <span>วันที่ {lastReceipt.thaiDateTime}</span>
                    <span>เลขที่ {lastReceipt.billNo}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      ผู้ขาย {lastReceipt.cashierName}
                    </span>
                    <span className="truncate">
                      ผู้สั่ง {lastReceipt.ordererName}
                    </span>
                  </div>
                  <div className="border-b-[0.5px] border-dashed border-black my-0.5" />
                  <p className="truncate">ลูกค้า {lastReceipt.customerName}</p>
                </div>

                <table className="w-full table-fixed text-[10.5px] border-collapse">
                  <thead>
                    <tr className="border-[0.5px] border-black">
                      <th className="py-1 pl-1 text-left font-normal w-[44px]">
                        จำนวน
                      </th>
                      <th className="py-1 text-left font-normal">
                        รายการสินค้า
                      </th>
                      <th className="py-1 text-right font-normal w-[42px] pr-1">
                        ราคา
                      </th>
                      <th className="py-1 text-right font-normal w-[38px]">
                        ส่วนลด
                      </th>
                      <th className="py-1 pr-1 text-right font-normal w-[52px]">
                        รวมเงิน
                      </th>
                    </tr>
                  </thead>
                  <tbody className="border-b-[0.5px] border-black">
                    {lastReceipt.items.map((item) => {
                      const lineTotal = item.quantity * item.product.price;
                      return (
                        <tr key={item.product.id} className="align-top">
                          <td className="py-0.5 pl-1 pr-1 whitespace-nowrap">
                            {item.quantity}.{item.product.unit}
                          </td>
                          <td className="py-0.5 pr-1 break-words">
                            {item.product.name}
                          </td>
                          <td className="py-0.5 text-right whitespace-nowrap pr-1">
                            {item.product.price.toLocaleString()}.
                          </td>
                          <td className="py-0.5 text-right whitespace-nowrap">
                            0.
                          </td>
                          <td className="py-0.5 pr-1 text-right whitespace-nowrap">
                            {lineTotal.toLocaleString()}.V
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="pt-1 text-[10.5px]">
                  <div className="flex justify-between items-start">
                    <div className="w-[40%] space-y-0.5 pr-2">
                      <div className="flex justify-between">
                        <span>ปริมาณ</span>
                        <span>{totalQuantitySum.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>รายการ</span>
                        <span>{lastReceipt.items.length.toFixed(2)}</span>
                      </div>
                    </div>

                    <div className="w-[60%] space-y-0.5 pl-1">
                      <div className="flex justify-between">
                        <span>มูลค่าสินค้า</span>
                        <span>{lastReceipt.subtotalAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ค่าส่ง</span>
                        <span>{lastReceipt.shippingFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ส่วนลด</span>
                        <span>{lastReceipt.discountAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ค่าธรรมเนียมบัตร</span>
                        <span>0.00</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end mt-0.5">
                    <div className="w-[60%] pl-1 pb-0.5 border-b-[0.5px] border-black flex justify-between font-bold text-[11.5px]">
                      <span>ยอดสุทธิ</span>
                      <span>{lastReceipt.netTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="flex justify-between items-start mt-[1.5px] pb-1">
                    <div className="w-[40%] pr-2">
                      <div className="border-t-[0.5px] border-b-[0.5px] border-dashed border-black py-0.5 flex justify-between">
                        <span>มัดจำ</span>
                        <span>0.00</span>
                      </div>
                    </div>

                    <div className="w-[60%]">
                      <div className="border-t-[0.5px] border-b-[0.5px] border-black py-0.5 pl-1 flex justify-between">
                        <span>ชำระ</span>
                        <span>{lastReceipt.receivedAmount.toFixed(2)}</span>
                      </div>
                      <div className="py-0.5 pl-1 border-b-[0.5px] border-black flex justify-between">
                        <span>ทอน</span>
                        <span>{lastReceipt.changeAmount.toFixed(2)}</span>
                      </div>
                      <div className="mt-[1.5px] border-b-[0.5px] border-black" />
                    </div>
                  </div>
                </div>

                <div className="pt-1 text-[10.5px] space-y-0.5">
                  <p className="text-center font-medium pb-0.5 border-b-[0.5px] border-black">
                    **ราคานี้รวมภาษีมูลค่าเพิ่มแล้ว**
                  </p>
                  <p className="pt-0.5">
                    ชำระโดย {lastReceipt.paymentMethod}.- จ่ายเงินแล้ว
                  </p>
                  <p>เปิดให้บริการ ตั้งแต่เวลา 07.00 - 17.00 น. (ปิดทุกวันพุธ)</p>
                  <p className="pb-0.5 border-b-[0.5px] border-black">
                    คืนสินค้าหรือเปลี่ยนสินค้าต้องมีใบเสร็จทุกครั้ง
                  </p>
                  <p className="pt-0.5">9972576026 ไทยพาณิชย์</p>
                  <p>ห้างหุ้นส่วนจำกัดจรูญการเกษตร</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal ดูบิลวันนี้ & ยกเลิกบิล (Void) บนหน้า POS */}
      {isTodayBillsOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-bold text-base text-slate-900">
                  รายการบิลขายวันนี้ (พิมพ์ซ้ำ / ยกเลิกบิล)
                </h2>
                <p className="text-xs text-slate-500">
                  สามารถพิมพ์ใบเสร็จซ้ำ หรือยกเลิกบิลเพื่อคืนสต็อกสินค้าได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTodayBillsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-slate-200">
              {loadingTodayBills ? (
                <p className="p-8 text-center text-xs text-slate-400">
                  กำลังโหลดบิลของวันนี้...
                </p>
              ) : todayOrders.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">
                  ยังไม่มีรายการบิลขายสำหรับวันนี้
                </p>
              ) : (
                todayOrders.map((ord) => {
                  const isVoided = ord.status === "voided";
                  return (
                    <div
                      key={ord.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {ord.bill_no}
                          </span>
                          {isVoided ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
                              ยกเลิกบิลแล้ว
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[10px]">
                              สำเร็จ
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-0.5">
                          {new Date(ord.created_at).toLocaleTimeString("th-TH")}{" "}
                          • {ord.customer_name || "(0) ลูกค้าเงินสด"}
                        </p>
                        {isVoided && ord.void_reason && (
                          <p className="text-rose-600 text-[11px]">
                            เหตุผล: {ord.void_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center space-x-2">
                        <span
                          className={`font-bold text-sm ${
                            isVoided
                              ? "line-through text-slate-400"
                              : "text-emerald-700"
                          }`}
                        >
                          ฿{Number(ord.total_amount).toLocaleString()}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleReprintFromHistoryOrder(ord)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>ใบเสร็จ</span>
                        </button>

                        {!isVoided && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTargetOrder(ord);
                              setVoidReason("ลูกค้าเปลี่ยนรายการ / คีย์ผิด");
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>ยกเลิกบิล</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal ยืนยันยกเลิกบิล (Void Confirmation) */}
      {voidTargetOrder && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-2.5 text-rose-700">
              <Ban className="h-5 w-5" />
              <h3 className="font-bold text-base">
                ยืนยันยกเลิกบิล {voidTargetOrder.bill_no}
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              ยอดเงิน{" "}
              <strong className="text-slate-900">
                ฿{Number(voidTargetOrder.total_amount).toLocaleString()}
              </strong>{" "}
              จะถูกหักออกจากยอดขายสุทธิ และคืนสต็อกสินค้ากลับเข้าคลังอัตโนมัติ
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                เหตุผลการยกเลิกบิล:
              </label>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidTargetOrder(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={isVoiding}
                onClick={() => void handleConfirmVoidFromPos()}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                {isVoiding ? "กำลังยกเลิก..." : "ยืนยันยกเลิกบิลและคืนสต็อก"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}