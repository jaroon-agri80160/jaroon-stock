"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  History,
  Receipt,
  ArrowUpDown,
  RefreshCw,
  Lock,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Search,
  Printer,
  Ban,
  Calendar,
  X,
  CheckCircle2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { OrderRecord } from "@/types";
import SalesSummaryPanel from "@/components/SalesSummaryPanel";

interface StockLogRow {
  id: string;
  change_amount: number;
  balance_after: number;
  action_type: string;
  reference_id: string | null;
  created_at: string;
  products?: { sku: string; name: string } | null;
}

type LogDatePreset = "all" | "today" | "week" | "month" | "custom";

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

function toThaiDateInput(date: Date): string {
  const thaiTime = new Date(
    date.toLocaleString("en-US", { timeZone: "Asia/Bangkok" })
  );
  const year = thaiTime.getFullYear();
  const month = String(thaiTime.getMonth() + 1).padStart(2, "0");
  const day = String(thaiTime.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getLogPresetRange(preset: Exclude<LogDatePreset, "custom" | "all">): {
  start: string;
  end: string;
} {
  const now = new Date();
  const thaiNow = new Date(
    now.toLocaleString("en-US", { timeZone: "Asia/Bangkok" })
  );
  const todayStr = toThaiDateInput(thaiNow);

  if (preset === "today") {
    return { start: todayStr, end: todayStr };
  }

  if (preset === "week") {
    const dayOfWeek = thaiNow.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(thaiNow);
    monday.setDate(thaiNow.getDate() - diffToMonday);
    return { start: toThaiDateInput(monday), end: todayStr };
  }

  const firstOfMonth = new Date(thaiNow.getFullYear(), thaiNow.getMonth(), 1);
  return { start: toThaiDateInput(firstOfMonth), end: todayStr };
}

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

export default function HistoryAuditPage() {
  const { role, currentUser, products, refreshProducts } = useApp();
  const [activeTab, setActiveTab] = useState<"orders" | "logs" | "analytics">(
    "orders"
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [logs, setLogs] = useState<StockLogRow[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // ตัวกรองแท็บประวัติบิลขาย
  const [billSearch, setBillSearch] = useState("");
  const [billTypeFilter, setBillTypeFilter] = useState<
    "all" | "pos" | "online" | "voided"
  >("all");

  // Modal ดูใบเสร็จและพิมพ์ย้อนหลัง (A1)
  const [previewOrder, setPreviewOrder] = useState<OrderRecord | null>(null);
  const [isCopyPrint, setIsCopyPrint] = useState<boolean>(true);

  // Modal ยกเลิกบิล (A3)
  const [voidTargetOrder, setVoidTargetOrder] = useState<OrderRecord | null>(
    null
  );
  const [voidReason, setVoidReason] = useState("ลูกค้าเปลี่ยนรายการ / คีย์ผิด");
  const [isVoiding, setIsVoiding] = useState(false);

  // ตัวกรองแท็บประวัติเข้า-ออกสต็อก (A2: ช่วงวันที่ xx-xx แบบเดียวกับหน้ารายงาน)
  const initialRange = useMemo(() => getLogPresetRange("month"), []);
  const [logDatePreset, setLogDatePreset] = useState<LogDatePreset>("all");
  const [logStartDate, setLogStartDate] = useState<string>(initialRange.start);
  const [logEndDate, setLogEndDate] = useState<string>(initialRange.end);
  const [logActionFilter, setLogActionFilter] = useState<string>("all");
  const [logSearch, setLogSearch] = useState("");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const fetchOrders = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false })
      .limit(200);

    if (!error && data) {
      setOrders(data as OrderRecord[]);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    let query = supabase
      .from("stock_logs")
      .select("*, products(sku, name)")
      .order("created_at", { ascending: false });

    if (logDatePreset !== "all" && logStartDate && logEndDate) {
      const effectiveStart =
        logStartDate <= logEndDate ? logStartDate : logEndDate;
      const effectiveEnd =
        logStartDate <= logEndDate ? logEndDate : logStartDate;

      const startIso = new Date(`${effectiveStart}T00:00:00+07:00`).toISOString();
      const endIso = new Date(`${effectiveEnd}T23:59:59.999+07:00`).toISOString();

      query = query.gte("created_at", startIso).lte("created_at", endIso).limit(500);
    } else {
      query = query.limit(200);
    }

    const { data, error } = await query;
    if (!error && data) {
      setLogs(data as unknown as StockLogRow[]);
    }
  }, [logDatePreset, logStartDate, logEndDate]);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchOrders(), fetchLogs()]);
    setLoading(false);
  }, [fetchOrders, fetchLogs]);

  useEffect(() => {
    if (role !== "admin") return;
    void fetchAllData();
  }, [role, fetchAllData]);

  if (role !== "admin") {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          จำกัดสิทธิ์เฉพาะผู้ดูแลหน้าร้าน (Admin)
        </h1>
      </div>
    );
  }

  const handleSelectLogPreset = (preset: LogDatePreset) => {
    setLogDatePreset(preset);
    if (preset === "today" || preset === "week" || preset === "month") {
      const range = getLogPresetRange(preset);
      setLogStartDate(range.start);
      setLogEndDate(range.end);
    }
  };

  const handlePrintHistoricalReceipt = () => {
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

  const handleConfirmVoidBill = async () => {
    if (!voidTargetOrder || isVoiding) return;
    setIsVoiding(true);

    try {
      if (isSupabaseConfigured) {
        const { error: rpcError } = await supabase.rpc("void_pos_bill", {
          p_order_id: voidTargetOrder.id,
          p_reason: voidReason.trim() || "ยกเลิกบิล",
          p_actor_id: currentUser?.id || null,
        });

        if (rpcError) {
          // Fallback กรณียังไม่ได้รันฟังก์ชัน SQL void_pos_bill
          const { error: updErr } = await supabase
            .from("orders")
            .update({
              status: "voided",
              void_reason: voidReason.trim() || "ยกเลิกบิล",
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

        await Promise.all([fetchAllData(), refreshProducts()]);
      }

      showToast(
        `ยกเลิกบิล ${voidTargetOrder.bill_no} และคืนสต็อกสินค้าเรียบร้อยแล้ว`
      );
      setVoidTargetOrder(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยกเลิกบิล"
      );
    } finally {
      setIsVoiding(false);
    }
  };

  const filteredOrders = orders.filter((ord) => {
    const q = billSearch.toLowerCase();
    const matchesSearch =
      ord.bill_no.toLowerCase().includes(q) ||
      (ord.customer_name || "").toLowerCase().includes(q);
    if (!matchesSearch) return false;

    if (billTypeFilter === "voided") return ord.status === "voided";
    if (billTypeFilter === "pos") return ord.order_type === "pos";
    if (billTypeFilter === "online") return ord.order_type === "online";
    return true;
  });

  const filteredLogs = logs.filter((log) => {
    if (logActionFilter !== "all" && log.action_type !== logActionFilter) {
      return false;
    }
    const sku = log.products?.sku || "";
    const name = log.products?.name || "";
    const ref = log.reference_id || "";
    const q = logSearch.toLowerCase();
    return (
      sku.toLowerCase().includes(q) ||
      name.toLowerCase().includes(q) ||
      ref.toLowerCase().includes(q) ||
      log.action_type.toLowerCase().includes(q)
    );
  });

  // เตรียมข้อมูลสำหรับแสดงในตัวอย่างใบเสร็จย้อนหลัง 80mm
  const previewItems = previewOrder?.order_items || [];
  const previewQtySum = previewItems.reduce(
    (s, it) => s + (Number(it.quantity) || 0),
    0
  );
  const previewSubtotal = previewItems.reduce(
    (s, it) => s + (Number(it.subtotal) || Number(it.unit_price) * Number(it.quantity)),
    0
  );
  const previewShipping = Number(previewOrder?.shipping_fee) || 0;
  const previewDiscount = Number(previewOrder?.discount_amount) || 0;
  const previewNetTotal =
    Number(previewOrder?.total_amount) ||
    Math.max(0, previewSubtotal + previewShipping - previewDiscount);

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center space-x-2 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 text-xs sm:text-sm print:hidden">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ส่วนหัวหน้าประวัติ & รายงาน */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-slate-900 text-emerald-400 rounded-xl shrink-0">
            <History className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              ประวัติรายการและรายงานยอดขาย
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              ตรวจสอบและพิมพ์บิลย้อนหลัง ยกเลิกบิล ความเคลื่อนไหวสต็อก และสรุปยอดขาย
            </p>
          </div>
        </div>

        {activeTab !== "analytics" && (
          <button
            type="button"
            onClick={() => void fetchAllData()}
            className="flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-semibold self-start sm:self-auto transition"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>อัปเดตข้อมูล</span>
          </button>
        )}
      </div>

      {/* แถบเลือกมุมมอง 3 แท็บ */}
      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={`flex items-center space-x-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
            activeTab === "orders"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          <Receipt className="h-4 w-4" />
          <span>ประวัติบิลขาย ({orders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`flex items-center space-x-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
            activeTab === "logs"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          <ArrowUpDown className="h-4 w-4" />
          <span>ประวัติเข้า-ออกสต็อก ({logs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`flex items-center space-x-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
            activeTab === "analytics"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>สรุปยอดขายและรายงาน</span>
        </button>
      </div>

      {/* แท็บที่ 1: ประวัติบิลขาย + ดู/พิมพ์ใบเสร็จย้อนหลัง + ยกเลิกบิล */}
      {activeTab === "orders" && (
        <div className="space-y-3 print:hidden">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-grow">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="ค้นหาเลขที่บิล (เช่น R69-12345) หรือชื่อลูกค้า..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: "all", label: "ทั้งหมด" },
                  { id: "pos", label: "หน้าร้าน (POS)" },
                  { id: "online", label: "ออนไลน์" },
                  { id: "voided", label: "บิลยกเลิก" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBillTypeFilter(opt.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                    billTypeFilter === opt.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-200">
            {filteredOrders.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                ไม่พบประวัติบิลขายตามเงื่อนไขที่เลือก
              </div>
            ) : (
              filteredOrders.map((ord) => {
                const isExpanded = expandedOrderId === ord.id;
                const isVoided = ord.status === "voided";
                return (
                  <div key={ord.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        onClick={() =>
                          setExpandedOrderId(isExpanded ? null : ord.id)
                        }
                        className="space-y-1 cursor-pointer flex-1 min-w-[200px]"
                      >
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {ord.bill_no}
                          </span>
                          <span
                            className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                              ord.order_type === "pos"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {ord.order_type}
                          </span>
                          <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            {ord.payment_method === "cash"
                              ? "เงินสด"
                              : "โอน / QR"}
                          </span>
                          {isVoided && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              ยกเลิกบิล
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {new Date(ord.created_at).toLocaleString("th-TH")}{" "}
                          {ord.customer_name ? `• ${ord.customer_name}` : ""}
                        </p>
                        {isVoided && ord.void_reason && (
                          <p className="text-[11px] text-rose-600">
                            เหตุผลที่ยกเลิก: {ord.void_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-bold text-base mr-1 ${
                            isVoided
                              ? "text-slate-400 line-through"
                              : "text-emerald-600"
                          }`}
                        >
                          ฿{Number(ord.total_amount).toLocaleString()}
                        </span>

                        {/* ปุ่มเปิดดูบิลเก่า / พิมพ์ใบเสร็จย้อนหลัง */}
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewOrder(ord);
                            setIsCopyPrint(true);
                          }}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition"
                        >
                          <Printer className="h-3.5 w-3.5 text-emerald-700" />
                          <span>ดูบิล / พิมพ์</span>
                        </button>

                        {/* ปุ่มยกเลิกบิล (Void) */}
                        {!isVoided && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTargetOrder(ord);
                              setVoidReason("ลูกค้าเปลี่ยนรายการ / คีย์ผิด");
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>ยกเลิกบิล</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : ord.id)
                          }
                          aria-label="แสดงรายละเอียดรายการสินค้า"
                          className="p-1.5 text-slate-400 hover:text-slate-700"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && ord.order_items && (
                      <div className="mt-3 pt-3 border-t border-slate-100 bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
                        {ord.order_items.map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between text-slate-700"
                          >
                            <span>
                              {item.product_name} (x{item.quantity})
                            </span>
                            <span className="font-semibold">
                              ฿{Number(item.subtotal).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* แท็บที่ 2: ประวัติเข้า-ออกสต็อก + ตัวกรองช่วงวันที่ xx-xx */}
      {activeTab === "logs" && (
        <div className="space-y-3 print:hidden">
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
            {/* แถวเลือกช่วงวันที่แบบเดียวกับหน้าสรุปยอดขาย */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
                {(
                  [
                    { id: "all", label: "ล่าสุดทั้งหมด" },
                    { id: "today", label: "วันนี้" },
                    { id: "week", label: "สัปดาห์นี้" },
                    { id: "month", label: "เดือนนี้" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectLogPreset(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      logDatePreset === tab.id
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center space-x-1 font-semibold text-slate-700">
                  <Calendar className="h-4 w-4 text-emerald-600" />
                  <span>ขอบเขตวันที่:</span>
                </span>
                <input
                  type="date"
                  value={logStartDate}
                  onChange={(e) => {
                    setLogDatePreset("custom");
                    setLogStartDate(e.target.value);
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium"
                />
                <span className="text-slate-400">ถึง</span>
                <input
                  type="date"
                  value={logEndDate}
                  onChange={(e) => {
                    setLogDatePreset("custom");
                    setLogEndDate(e.target.value);
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium"
                />
              </div>
            </div>

            {/* แถวค้นหาและตัวกรองประเภทการเคลื่อนไหว */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-grow">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="ค้นหาด้วยรหัสสินค้า, ชื่อสินค้า หรือเลขที่บิลอ้างอิง..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <select
                value={logActionFilter}
                onChange={(e) => setLogActionFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
              >
                <option value="all">ประเภท: ทั้งหมด</option>
                <option value="sale">ขายออก (SALE)</option>
                <option value="restock">รับเข้า (RESTOCK)</option>
                <option value="adjust">ปรับยอด (ADJUST)</option>
                <option value="void_bill">คืนสต็อกยกเลิกบิล (VOID_BILL)</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-slate-900 text-slate-200 text-xs uppercase">
                  <th className="p-3">วัน-เวลา</th>
                  <th className="p-3">สินค้า</th>
                  <th className="p-3">ประเภท</th>
                  <th className="p-3 text-right">เปลี่ยนแปลง</th>
                  <th className="p-3 text-right">คงเหลือหลังทำรายการ</th>
                  <th className="p-3">อ้างอิง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      ไม่พบประวัติการเคลื่อนไหวสต็อกในช่วงเวลาที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3 text-slate-500">
                        {new Date(log.created_at).toLocaleString("th-TH")}
                      </td>
                      <td className="p-3 font-medium text-slate-800">
                        {log.products?.sku} — {log.products?.name}
                      </td>
                      <td className="p-3 uppercase font-semibold text-slate-600">
                        {log.action_type}
                      </td>
                      <td
                        className={`p-3 text-right font-bold ${
                          log.change_amount >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {log.change_amount > 0
                          ? `+${log.change_amount}`
                          : log.change_amount}
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {log.balance_after}
                      </td>
                      <td className="p-3 font-mono text-slate-500">
                        {log.reference_id || "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* แท็บที่ 3: สรุปยอดขายและรายงาน */}
      {activeTab === "analytics" && (
        <div className="print:hidden">
          <SalesSummaryPanel />
        </div>
      )}

      {/* Modal แสดงใบเสร็จย้อนหลังขนาดจริง 8 × 18.5 ซม. และสั่งพิมพ์ */}
      {previewOrder && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl max-h-[94vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 print:hidden">
              <div>
                <span className="font-bold text-sm text-slate-900 block">
                  ใบเสร็จเลขที่ {previewOrder.bill_no}
                </span>
                <span className="text-[11px] text-slate-400">
                  ขนาดกระดาษ 8 × 18.5 ซม.
                </span>
              </div>

              <div className="flex items-center space-x-2">
                <label className="flex items-center space-x-1 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCopyPrint}
                    onChange={(e) => setIsCopyPrint(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>สำเนา</span>
                </label>
                <button
                  type="button"
                  onClick={handlePrintHistoricalReceipt}
                  className="inline-flex items-center space-x-1 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>พิมพ์ใบเสร็จ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOrder(null)}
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
                  {previewOrder.status === "voided"
                    ? "*** ยกเลิกบิล (VOIDED) ***"
                    : isCopyPrint
                    ? "สำเนา ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ"
                    : "ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ"}
                </div>

                <div className="text-[10.5px] space-y-0.5 mb-1.5">
                  <div className="flex justify-between">
                    <span>
                      วันที่{" "}
                      {formatThaiReceiptDate(new Date(previewOrder.created_at))}
                    </span>
                    <span>เลขที่ {previewOrder.bill_no}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      ผู้ขาย {previewOrder.cashier_name || "มัณฑนา"}
                    </span>
                    <span className="truncate">
                      ผู้สั่ง {previewOrder.orderer_name || "รับเอง"}
                    </span>
                  </div>
                  <div className="border-b-[0.5px] border-dashed border-black my-0.5" />
                  <p className="truncate">
                    ลูกค้า {previewOrder.customer_name || "(0) ลูกค้าเงินสด"}
                  </p>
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
                    {previewItems.map((item) => {
                      const matchedProd = products.find(
                        (p) =>
                          p.id === item.product_id ||
                          p.name === item.product_name
                      );
                      const unitName = matchedProd?.unit || "ชิ้น";
                      const unitPrice = Number(item.unit_price) || 0;
                      const lineTotal =
                        Number(item.subtotal) ||
                        unitPrice * (Number(item.quantity) || 1);

                      return (
                        <tr key={item.id} className="align-top">
                          <td className="py-0.5 pl-1 pr-1 whitespace-nowrap">
                            {item.quantity}.{unitName}
                          </td>
                          <td className="py-0.5 pr-1 break-words">
                            {item.product_name}
                          </td>
                          <td className="py-0.5 text-right whitespace-nowrap pr-1">
                            {unitPrice.toLocaleString()}.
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
                        <span>{previewQtySum.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>รายการ</span>
                        <span>{previewItems.length.toFixed(2)}</span>
                      </div>
                    </div>

                    <div className="w-[60%] space-y-0.5 pl-1">
                      <div className="flex justify-between">
                        <span>มูลค่าสินค้า</span>
                        <span>{previewSubtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ค่าส่ง</span>
                        <span>{previewShipping.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ส่วนลด</span>
                        <span>{previewDiscount.toFixed(2)}</span>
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
                      <span>{previewNetTotal.toFixed(2)}</span>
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
                        <span>
                          {(
                            Number(previewOrder.received_amount) ||
                            previewNetTotal
                          ).toFixed(2)}
                        </span>
                      </div>
                      <div className="py-0.5 pl-1 border-b-[0.5px] border-black flex justify-between">
                        <span>ทอน</span>
                        <span>
                          {(Number(previewOrder.change_amount) || 0).toFixed(2)}
                        </span>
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
                    ชำระโดย{" "}
                    {previewOrder.payment_method === "cash"
                      ? "เงินสด"
                      : "โอนเงิน"}
                    .- จ่ายเงินแล้ว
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
              จะถูกหักออกจากยอดขายสุทธิในหน้ารายงาน และคืนสต็อกสินค้ากลับเข้าคลังอัตโนมัติ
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
                onClick={() => void handleConfirmVoidBill()}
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