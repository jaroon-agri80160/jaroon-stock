"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  Calendar,
  TrendingUp,
  Receipt,
  Banknote,
  QrCode,
  Ban,
  Download,
  RefreshCw,
  Award,
  BarChart3,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

type DatePreset = "today" | "week" | "month" | "custom";

interface OrderItemRow {
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

interface OrderRow {
  id: string;
  bill_no: string;
  order_type: string;
  total_amount: number;
  payment_method: string;
  status: string;
  created_at: string;
  order_items?: OrderItemRow[];
}

interface DailyBreakdown {
  dateKey: string;
  dateLabel: string;
  billCount: number;
  cashTotal: number;
  transferTotal: number;
  creditTotal: number;
  netTotal: number;
}

interface TopProduct {
  name: string;
  totalQty: number;
  totalRevenue: number;
}

// แปลง Date เป็น YYYY-MM-DD ตามเวลาประเทศไทย
function toThaiDateInput(date: Date): string {
  const thaiTime = new Date(
    date.toLocaleString("en-US", { timeZone: "Asia/Bangkok" })
  );
  const year = thaiTime.getFullYear();
  const month = String(thaiTime.getMonth() + 1).padStart(2, "0");
  const day = String(thaiTime.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// คำนวณช่วงวันที่เริ่มต้น-สิ้นสุดตาม Preset
function getPresetRange(preset: Exclude<DatePreset, "custom">): {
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
    // เริ่มต้นสัปดาห์วันจันทร์ ถึง วันปัจจุบัน
    const dayOfWeek = thaiNow.getDay(); // 0 = อาทิตย์, 1 = จันทร์
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(thaiNow);
    monday.setDate(thaiNow.getDate() - diffToMonday);
    return { start: toThaiDateInput(monday), end: todayStr };
  }

  // month: วันที่ 1 ของเดือนปัจจุบัน ถึง วันปัจจุบัน
  const firstOfMonth = new Date(thaiNow.getFullYear(), thaiNow.getMonth(), 1);
  return { start: toThaiDateInput(firstOfMonth), end: todayStr };
}

export default function SalesSummaryPanel() {
  const initialRange = useMemo(() => getPresetRange("today"), []);
  const [preset, setPreset] = useState<DatePreset>("today");
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // เปลี่ยน Preset รายวัน / รายสัปดาห์ / รายเดือน
  const handleSelectPreset = (nextPreset: Exclude<DatePreset, "custom">) => {
    const range = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  // ดึงข้อมูลบิลตามช่วงวันที่เลือก
  const fetchSalesByRange = useCallback(async () => {
    if (!startDate || !endDate) return;

    // ป้องกันกรณีเลือกวันเริ่มต้นมากกว่าวันสิ้นสุด
    const effectiveStart = startDate <= endDate ? startDate : endDate;
    const effectiveEnd = startDate <= endDate ? endDate : startDate;

    setIsLoading(true);
    setErrorMsg(null);

    try {
      if (!isSupabaseConfigured) {
        setOrders([]);
        setErrorMsg("ยังไม่ได้เชื่อมต่อฐานข้อมูล Supabase");
        return;
      }

      const startIso = new Date(`${effectiveStart}T00:00:00+07:00`).toISOString();
      const endIso = new Date(`${effectiveEnd}T23:59:59.999+07:00`).toISOString();

      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, bill_no, order_type, total_amount, payment_method, status, created_at, order_items(product_name, quantity, unit_price, subtotal)"
        )
        .gte("created_at", startIso)
        .lte("created_at", endIso)
        .order("created_at", { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      setOrders((data as OrderRow[]) || []);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลยอดขายได้";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchSalesByRange();
  }, [fetchSalesByRange]);

  // คำนวณตัวเลขสรุปทั้งหมด
  const analytics = useMemo(() => {
    const completedOrders = orders.filter((o) => o.status !== "voided");
    const voidedOrders = orders.filter((o) => o.status === "voided");

    let netSales = 0;
    let cashTotal = 0;
    let transferTotal = 0;
    let creditTotal = 0;

    const dailyMap = new Map<string, DailyBreakdown>();
    const productMap = new Map<string, TopProduct>();

    completedOrders.forEach((order) => {
      const amount = Number(order.total_amount) || 0;
      netSales += amount;

      const method = (order.payment_method || "cash").toLowerCase();
      if (method === "cash") {
        cashTotal += amount;
      } else if (method === "transfer" || method === "qr") {
        transferTotal += amount;
      } else {
        creditTotal += amount;
      }

      // จัดกลุ่มรายวันตามเวลาไทย
      const d = new Date(order.created_at);
      const dateKey = toThaiDateInput(d);
      const dateLabel = d.toLocaleDateString("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

      const existingDay = dailyMap.get(dateKey) || {
        dateKey,
        dateLabel,
        billCount: 0,
        cashTotal: 0,
        transferTotal: 0,
        creditTotal: 0,
        netTotal: 0,
      };

      existingDay.billCount += 1;
      existingDay.netTotal += amount;
      if (method === "cash") existingDay.cashTotal += amount;
      else if (method === "transfer" || method === "qr")
        existingDay.transferTotal += amount;
      else existingDay.creditTotal += amount;

      dailyMap.set(dateKey, existingDay);

      // รวมยอดสินค้าขายดีจาก order_items
      (order.order_items || []).forEach((item) => {
        const key = item.product_name || "ไม่ระบุชื่อสินค้า";
        const currentProd = productMap.get(key) || {
          name: key,
          totalQty: 0,
          totalRevenue: 0,
        };
        currentProd.totalQty += Number(item.quantity) || 0;
        currentProd.totalRevenue += Number(item.subtotal) || 0;
        productMap.set(key, currentProd);
      });
    });

    const voidedAmount = voidedOrders.reduce(
      (sum, o) => sum + (Number(o.total_amount) || 0),
      0
    );

    const avgPerBill =
      completedOrders.length > 0 ? netSales / completedOrders.length : 0;

    const dailyList = Array.from(dailyMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, 10);

    return {
      netSales,
      completedCount: completedOrders.length,
      avgPerBill,
      cashTotal,
      transferTotal,
      creditTotal,
      voidedCount: voidedOrders.length,
      voidedAmount,
      dailyList,
      topProducts,
    };
  }, [orders]);

  // ส่งออกรายงานสรุปยอดขายเป็นไฟล์ Excel
  const handleExportReport = () => {
    const summarySheet = XLSX.utils.json_to_sheet([
      {
        ช่วงวันที่เริ่มต้น: startDate,
        ช่วงวันที่สิ้นสุด: endDate,
        ยอดขายสุทธิ_บาท: analytics.netSales,
        จำนวนบิลสำเร็จ: analytics.completedCount,
        เฉลี่ยต่อบิล_บาท: Number(analytics.avgPerBill.toFixed(2)),
        ยอดเงินสด_บาท: analytics.cashTotal,
        ยอดเงินโอน_QR_บาท: analytics.transferTotal,
        ยอดขายเชื่อ_อื่นๆ_บาท: analytics.creditTotal,
        จำนวนบิลยกเลิก: analytics.voidedCount,
        มูลค่าบิลยกเลิก_บาท: analytics.voidedAmount,
      },
    ]);

    const dailySheet = XLSX.utils.json_to_sheet(
      analytics.dailyList.map((d) => ({
        วันที่: d.dateLabel,
        จำนวนบิล: d.billCount,
        เงินสด: d.cashTotal,
        เงินโอน_QR: d.transferTotal,
        ขายเชื่อ_อื่นๆ: d.creditTotal,
        ยอดขายรวมสุทธิ: d.netTotal,
      }))
    );

    const topProductSheet = XLSX.utils.json_to_sheet(
      analytics.topProducts.map((p, idx) => ({
        อันดับ: idx + 1,
        ชื่อสินค้า: p.name,
        จำนวนที่ขายได้: p.totalQty,
        ยอดขายรวม_บาท: p.totalRevenue,
      }))
    );

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, summarySheet, "สรุปภาพรวม");
    XLSX.utils.book_append_sheet(wb, dailySheet, "ยอดขายรายวัน");
    XLSX.utils.book_append_sheet(wb, topProductSheet, "สินค้าขายดี");

    XLSX.writeFile(wb, `Jaroon_Sales_Report_${startDate}_to_${endDate}.xlsx`);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
      {/* ส่วนหัว + ปุ่มเลือกช่วงเวลา */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-start space-x-3">
          <div className="bg-emerald-100 text-emerald-700 p-2.5 rounded-xl shrink-0">
            <BarChart3 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              สรุปและคำนวณยอดขาย (Sales Analytics)
            </h2>
            <p className="text-xs text-slate-500">
              คำนวณยอดขายสุทธิ แยกประเภทการรับเงิน และอันดับสินค้าขายดีตามช่วงเวลา
            </p>
          </div>
        </div>

        {/* แถบเลือกช่วงเวลา: รายวัน / รายสัปดาห์ / รายเดือน / กำหนดเอง */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            {(
              [
                { id: "today", label: "รายวัน (วันนี้)" },
                { id: "week", label: "รายสัปดาห์" },
                { id: "month", label: "รายเดือน" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectPreset(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  preset === tab.id
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            disabled={orders.length === 0}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>ส่งออกรายงาน Excel</span>
          </button>
        </div>
      </div>

      {/* ช่องเลือกช่วงวันเอง (Custom Date Range) */}
      <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center space-x-1.5 font-semibold text-slate-700">
            <Calendar className="h-4 w-4 text-emerald-600" />
            <span>เลือกช่วงวันที่:</span>
          </span>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset("custom");
              setStartDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-emerald-500"
          />

          <span className="text-slate-400 font-medium">ถึง</span>

          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset("custom");
              setEndDate(e.target.value);
            }}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:border-emerald-500"
          />
        </div>

        <button
          type="button"
          onClick={fetchSalesByRange}
          disabled={isLoading}
          className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>{isLoading ? "กำลังคำนวณ..." : "อัปเดตยอด"}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* การ์ดตัวเลขสรุป 4 ช่องหลัก */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-xs font-semibold">ยอดขายสุทธิ (ไม่รวมบิลยกเลิก)</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-800">
            ฿{analytics.netSales.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-1">
            เฉลี่ย ฿{analytics.avgPerBill.toLocaleString("th-TH", { maximumFractionDigits: 0 })} / บิล
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-slate-600 mb-1">
            <span className="text-xs font-semibold">จำนวนบิลสำเร็จ</span>
            <Receipt className="h-4 w-4 text-sky-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {analytics.completedCount.toLocaleString()} <span className="text-sm font-medium text-slate-500">ใบ</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            ช่วง {startDate} ถึง {endDate}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-slate-600 mb-1">
            <span className="text-xs font-semibold">แยกตามช่องทางรับเงิน</span>
            <Banknote className="h-4 w-4 text-amber-600" />
          </div>
          <div className="space-y-1 mt-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">เงินสด:</span>
              <span className="font-bold text-slate-800">
                ฿{analytics.cashTotal.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 inline-flex items-center gap-1">
                <QrCode className="h-3 w-3 text-sky-600" /> โอน / QR:
              </span>
              <span className="font-bold text-sky-700">
                ฿{analytics.transferTotal.toLocaleString()}
              </span>
            </div>
            {analytics.creditTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">ขายเชื่อ / อื่นๆ:</span>
                <span className="font-bold text-amber-700">
                  ฿{analytics.creditTotal.toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4">
          <div className="flex items-center justify-between text-rose-700 mb-1">
            <span className="text-xs font-semibold">บิลยกเลิก (Voided)</span>
            <Ban className="h-4 w-4" />
          </div>
          <p className="text-2xl font-extrabold text-rose-700">
            {analytics.voidedCount} <span className="text-sm font-medium">ใบ</span>
          </p>
          <p className="text-[11px] text-rose-600 mt-1">
            มูลค่าที่ยกเลิก: ฿{analytics.voidedAmount.toLocaleString()}
          </p>
        </div>
      </div>

      {/* ตารางสรุปยอดรายวัน + อันดับสินค้าขายดี */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
        {/* ตารางแยกยอดขายรายวัน (2 คอลัมน์บนจอใหญ่) */}
        <div className="lg:col-span-2 border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800">
              ตารางสรุปยอดขายแยกตามวัน ({analytics.dailyList.length} วันที่มีรายการ)
            </h3>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-900 text-slate-200 sticky top-0">
                <tr>
                  <th className="p-2.5">วันที่</th>
                  <th className="p-2.5 text-center">จำนวนบิล</th>
                  <th className="p-2.5 text-right">เงินสด</th>
                  <th className="p-2.5 text-right">โอน / QR</th>
                  <th className="p-2.5 text-right">รวมสุทธิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {analytics.dailyList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400">
                      ไม่พบยอดขายในช่วงวันที่เลือก
                    </td>
                  </tr>
                ) : (
                  analytics.dailyList.map((day) => (
                    <tr key={day.dateKey} className="hover:bg-slate-50">
                      <td className="p-2.5 font-semibold text-slate-800">
                        {day.dateLabel}
                      </td>
                      <td className="p-2.5 text-center text-slate-600">
                        {day.billCount}
                      </td>
                      <td className="p-2.5 text-right text-slate-700">
                        ฿{day.cashTotal.toLocaleString()}
                      </td>
                      <td className="p-2.5 text-right text-sky-700">
                        ฿{day.transferTotal.toLocaleString()}
                      </td>
                      <td className="p-2.5 text-right font-bold text-emerald-700">
                        ฿{day.netTotal.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* อันดับสินค้าขายดีในช่วงเวลานั้น */}
        <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center space-x-1.5">
            <Award className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold text-slate-800">
              สินค้าทำยอดสูงสุด (Top 10)
            </h3>
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto max-h-72 p-2">
            {analytics.topProducts.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">
                ยังไม่มีข้อมูลสินค้าในช่วงเวลานี้
              </p>
            ) : (
              analytics.topProducts.map((prod, idx) => (
                <div
                  key={prod.name}
                  className="p-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 rounded-lg"
                >
                  <div className="min-w-0 flex items-center space-x-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        idx === 0
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <p className="font-medium text-slate-800 truncate">
                        {prod.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        ขายได้ {prod.totalQty.toLocaleString()} หน่วย
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-700 shrink-0">
                    ฿{prod.totalRevenue.toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}