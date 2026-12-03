"use client";

import React, { useState, useEffect } from "react";
import {
  Search,
  QrCode,
  Plus,
  Minus,
  ShoppingCart,
  PackageCheck,
  Store,
  LogIn,
  CheckCircle2,
  PackageX,
  LayoutGrid,
  List,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import AuthModal from "@/components/AuthModal";
import QrScannerModal from "@/components/QrScannerModal";

type HomeViewMode = "grid" | "list";
const HOME_VIEW_STORAGE_KEY = "jaroon_home_view_mode_v1";

export default function HomePage() {
  const {
    products,
    isLoadingProducts,
    role,
    isOnlineOrderEnabled,
    isPriceVisible,
    adjustStock,
    addToCart,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ทั้งหมด");
  const [viewMode, setViewMode] = useState<HomeViewMode>("grid");
  const [quantities, setQuantities] = useState<{ [key: string]: number }>({});
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem(HOME_VIEW_STORAGE_KEY);
      if (savedMode === "grid" || savedMode === "list") {
        setViewMode(savedMode);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleChangeViewMode = (mode: HomeViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(HOME_VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const categories = [
    "ทั้งหมด",
    ...Array.from(new Set(products.map((p) => p.category))),
  ];

  const filteredProducts = products.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      selectedCategory === "ทั้งหมด" || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleUpdateQty = (id: string, delta: number, maxStock: number) => {
    setQuantities((prev) => {
      const current = prev[id] || 1;
      const next = Math.max(1, Math.min(Math.max(1, maxStock), current + delta));
      return { ...prev, [id]: next };
    });
  };

  const canSeePrice =
    isPriceVisible || role === "admin" || role === "advance";
  const canOrderNow = isOnlineOrderEnabled && role === "user";

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center space-x-2 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 text-xs sm:text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* แถบค้นหาและปุ่มสแกน QR */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <input
              type="text"
              placeholder="ค้นหาชื่อสินค้า หรือ รหัสสินค้า (เช่น AGR-001)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsScannerOpen(true)}
            className="flex items-center justify-center space-x-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg text-sm font-medium transition shrink-0"
          >
            <QrCode className="h-5 w-5 text-emerald-400" />
            <span>สแกน QR Code</span>
          </button>
        </div>

        {/* แถบเลือกหมวดหมู่ + ปุ่มสลับรูปแบบการแสดงผล (การ์ด / ตารางรายการ) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 flex-1 min-w-0">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition ${
                  selectedCategory === cat
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2.5 shrink-0">
            <span className="text-xs text-slate-400 hidden sm:inline">
              พบ {filteredProducts.length} รายการ
            </span>

            <div
              className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200"
              role="group"
              aria-label="เลือกรูปแบบการแสดงผล"
            >
              <button
                type="button"
                onClick={() => handleChangeViewMode("grid")}
                title="แสดงผลแบบการ์ด"
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  viewMode === "grid"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>การ์ด</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode("list")}
                title="แสดงผลแบบรายการ"
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>รายการ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* รายการสินค้า */}
      {isLoadingProducts ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 animate-pulse"
            >
              <div className="flex justify-between">
                <div className="h-5 w-20 bg-slate-200 rounded" />
                <div className="h-5 w-24 bg-slate-200 rounded-full" />
              </div>
              <div className="h-3 w-16 bg-slate-100 rounded" />
              <div className="h-10 w-full bg-slate-200 rounded" />
              <div className="h-6 w-28 bg-slate-200 rounded" />
              <div className="h-9 w-full bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
          <PackageX className="h-10 w-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            ไม่พบสินค้าที่ตรงกับคำค้นหา
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setSelectedCategory("ทั้งหมด");
            }}
            className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-4 py-2 rounded-lg transition"
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* มุมมองที่ 1: แบบการ์ด (Grid) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((product) => {
            const qty = Math.min(
              Math.max(1, product.stock),
              quantities[product.id] || 1
            );
            const isOutOfStock = product.stock <= 0;
            const isLowStock = product.stock > 0 && product.stock <= 15;

            return (
              <div
                key={product.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {product.sku}
                    </span>
                    <span
                      className={`flex items-center space-x-1 text-xs font-medium px-2.5 py-0.5 rounded-full ${
                        isOutOfStock
                          ? "text-rose-700 bg-rose-50"
                          : isLowStock
                          ? "text-amber-700 bg-amber-50"
                          : "text-emerald-700 bg-emerald-50"
                      }`}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      <span>
                        {isOutOfStock
                          ? "สินค้าหมด"
                          : `คงเหลือ ${product.stock} ${product.unit}`}
                      </span>
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 mb-0.5">
                    {product.category}
                  </p>
                  <h2 className="font-semibold text-slate-800 text-sm sm:text-base mb-2 line-clamp-2 min-h-[2.5rem]">
                    {product.name}
                  </h2>

                  {canSeePrice ? (
                    <p className="text-lg font-bold text-emerald-600 mb-3">
                      ฿{product.price.toLocaleString()}
                      <span className="text-xs font-normal text-slate-400">
                        {" "}
                        / {product.unit}
                      </span>
                    </p>
                  ) : (
                    <p className="inline-block text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md mb-3">
                      สอบถามราคาหน้าร้าน
                    </p>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  {role === "admin" && (
                    <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      <span className="text-xs font-medium text-amber-800">
                        ปรับสต็อกด่วน:
                      </span>
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          disabled={product.stock <= 0}
                          onClick={async () => {
                            const res = await adjustStock(product.id, -1);
                            if (!res.ok && res.error) showToast(res.error);
                          }}
                          className="w-6 h-6 flex items-center justify-center bg-white border border-amber-300 rounded text-amber-800 hover:bg-amber-100 disabled:opacity-40 font-bold"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adjustStock(product.id, 1);
                            if (!res.ok && res.error) showToast(res.error);
                          }}
                          className="w-6 h-6 flex items-center justify-center bg-white border border-amber-300 rounded text-amber-800 hover:bg-amber-100 font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  {canOrderNow ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center border border-slate-300 rounded-lg bg-slate-50">
                        <button
                          type="button"
                          disabled={isOutOfStock || qty <= 1}
                          onClick={() =>
                            handleUpdateQty(product.id, -1, product.stock)
                          }
                          className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold text-slate-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={isOutOfStock || qty >= product.stock}
                          onClick={() =>
                            handleUpdateQty(product.id, 1, product.stock)
                          }
                          className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          addToCart(product, qty);
                          showToast(
                            `เพิ่ม "${product.name}" (x${qty}) ลงตะกร้าแล้ว`
                          );
                        }}
                        disabled={isOutOfStock}
                        className="flex-grow flex items-center justify-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white py-2 px-3 rounded-lg text-xs font-medium transition"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        <span>{isOutOfStock ? "สินค้าหมด" : "ใส่ตะกร้า"}</span>
                      </button>
                    </div>
                  ) : isOnlineOrderEnabled && role === "general" ? (
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="w-full flex items-center justify-center space-x-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 py-2 rounded-lg transition"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>เข้าสู่ระบบเพื่อสั่งซื้อ</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-center space-x-1.5 text-xs text-slate-500 bg-slate-100 py-2 rounded-lg">
                      <Store className="h-3.5 w-3.5" />
                      <span>เช็กสต็อกออนไลน์ • สั่งซื้อได้ที่หน้าร้าน</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* มุมมองที่ 2: แบบตารางรายการ (List / Table) */
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-900 text-slate-200 text-xs">
                  <th className="py-3 px-3.5 font-semibold w-32">รหัสสินค้า</th>
                  <th className="py-3 px-3.5 font-semibold min-w-[200px]">
                    ชื่อสินค้า
                  </th>
                  <th className="py-3 px-3.5 font-semibold hidden md:table-cell">
                    หมวดหมู่
                  </th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    ราคาขาย
                  </th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    คงเหลือ
                  </th>
                  {(role === "admin" ||
                    canOrderNow ||
                    (isOnlineOrderEnabled && role === "general")) && (
                    <th className="py-3 px-3.5 font-semibold text-right">
                      ดำเนินการ
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredProducts.map((product) => {
                  const qty = Math.min(
                    Math.max(1, product.stock),
                    quantities[product.id] || 1
                  );
                  const isOutOfStock = product.stock <= 0;
                  const isLowStock = product.stock > 0 && product.stock <= 15;

                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-3.5 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {product.sku}
                      </td>
                      <td className="py-3 px-3.5">
                        <p className="font-semibold text-slate-900">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-slate-400 md:hidden">
                          {product.category}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 text-xs text-slate-500 hidden md:table-cell">
                        {product.category}
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        {canSeePrice ? (
                          <span className="font-bold text-emerald-600">
                            ฿{product.price.toLocaleString()}
                            <span className="text-[11px] font-normal text-slate-400">
                              {" "}
                              / {product.unit}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            สอบถามราคาหน้าร้าน
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            isOutOfStock
                              ? "text-rose-700 bg-rose-50"
                              : isLowStock
                              ? "text-amber-700 bg-amber-50"
                              : "text-emerald-700 bg-emerald-50"
                          }`}
                        >
                          <span>
                            {isOutOfStock
                              ? "หมด"
                              : `${product.stock} ${product.unit}`}
                          </span>
                        </span>
                      </td>

                      {(role === "admin" ||
                        canOrderNow ||
                        (isOnlineOrderEnabled && role === "general")) && (
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          {role === "admin" ? (
                            <div className="inline-flex items-center space-x-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                              <button
                                type="button"
                                disabled={product.stock <= 0}
                                onClick={async () => {
                                  const res = await adjustStock(product.id, -1);
                                  if (!res.ok && res.error) showToast(res.error);
                                }}
                                className="w-6 h-6 flex items-center justify-center bg-white border border-amber-300 rounded text-amber-800 hover:bg-amber-100 disabled:opacity-40 font-bold"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await adjustStock(product.id, 1);
                                  if (!res.ok && res.error) showToast(res.error);
                                }}
                                className="w-6 h-6 flex items-center justify-center bg-white border border-amber-300 rounded text-amber-800 hover:bg-amber-100 font-bold"
                              >
                                +
                              </button>
                            </div>
                          ) : canOrderNow ? (
                            <div className="inline-flex items-center gap-1.5">
                              <div className="flex items-center border border-slate-300 rounded-lg bg-slate-50">
                                <button
                                  type="button"
                                  disabled={isOutOfStock || qty <= 1}
                                  onClick={() =>
                                    handleUpdateQty(
                                      product.id,
                                      -1,
                                      product.stock
                                    )
                                  }
                                  className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="px-2 text-xs font-semibold text-slate-900">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={isOutOfStock || qty >= product.stock}
                                  onClick={() =>
                                    handleUpdateQty(
                                      product.id,
                                      1,
                                      product.stock
                                    )
                                  }
                                  className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  addToCart(product, qty);
                                  showToast(
                                    `เพิ่ม "${product.name}" (x${qty}) ลงตะกร้าแล้ว`
                                  );
                                }}
                                disabled={isOutOfStock}
                                className="inline-flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white py-1.5 px-2.5 rounded-lg text-xs font-medium transition"
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                <span>ใส่ตะกร้า</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIsAuthModalOpen(true)}
                              className="inline-flex items-center space-x-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-lg transition"
                            >
                              <LogIn className="h-3.5 w-3.5" />
                              <span>เข้าสู่ระบบ</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
      />
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </div>
  );
}