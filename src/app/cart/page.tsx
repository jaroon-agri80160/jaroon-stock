"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  CheckCircle2,
  Store,
  Lock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

export default function CartPage() {
  const {
    role,
    currentUser,
    isOnlineOrderEnabled,
    isPriceVisible,
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    refreshProducts,
  } = useApp();

  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedBillNo, setCompletedBillNo] = useState<string | null>(null);

  if (!isOnlineOrderEnabled) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
        <div className="w-12 h-12 bg-slate-100 text-slate-600 rounded-full flex items-center justify-center mx-auto">
          <Store className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          ปิดรับคำสั่งซื้อออนไลน์ชั่วคราว
        </h1>
        <p className="text-sm text-slate-500">
          ขณะนี้ร้านเปิดให้บริการตรวจสอบสต็อกออนไลน์เท่านั้น สามารถติดต่อสั่งซื้อได้ที่หน้าร้าน หจก. จรูญการเกษตร
        </p>
        <Link
          href="/"
          className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับหน้าแรก</span>
        </Link>
      </div>
    );
  }

  if (role !== "user") {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          สงวนสิทธิ์เฉพาะสมาชิก (User)
        </h1>
        <p className="text-sm text-slate-500">
          กรุณาเข้าสู่ระบบด้วยบัญชีสมาชิกเพื่อใช้งานตะกร้าสินค้าและการสั่งซื้อออนไลน์
        </p>
        <Link
          href="/"
          className="inline-flex items-center space-x-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-semibold transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับหน้าแรก</span>
        </Link>
      </div>
    );
  }

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const handleCheckoutOnline = async () => {
    if (cart.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    const thaiYearShort = String((new Date().getFullYear() + 543) % 100).padStart(
      2,
      "0"
    );
    const randomSuffix = String(Math.floor(10000 + Math.random() * 90000));
    const billNo = `ORD-${thaiYearShort}-${randomSuffix}`;

    try {
      if (isSupabaseConfigured) {
        // ตรวจสอบสต็อกล่าสุดในฐานข้อมูลก่อนยืนยัน
        const productIds = cart.map((c) => c.product.id);
        const { data: freshProducts, error: checkErr } = await supabase
          .from("products")
          .select("id, name, stock, price")
          .in("id", productIds);

        if (checkErr || !freshProducts) {
          throw new Error("ไม่สามารถตรวจสอบยอดสต็อกล่าสุดได้");
        }

        const freshMap = new Map(freshProducts.map((p) => [p.id, p]));
        for (const item of cart) {
          const fresh = freshMap.get(item.product.id);
          if (!fresh || Number(fresh.stock) < item.quantity) {
            await refreshProducts();
            throw new Error(
              `สินค้า "${item.product.name}" คงเหลือไม่เพียงพอ กรุณาตรวจสอบจำนวนในตะกร้าอีกครั้ง`
            );
          }
        }

        const { data: orderData, error: orderErr } = await supabase
          .from("orders")
          .insert({
            bill_no: billNo,
            order_type: "online",
            total_amount: totalAmount,
            received_amount: totalAmount,
            change_amount: 0,
            payment_method: "transfer",
            status: "completed",
            customer_id: currentUser?.id || null,
          })
          .select("id")
          .single();

        if (orderErr || !orderData) {
          throw new Error(orderErr?.message || "ไม่สามารถบันทึกคำสั่งซื้อได้");
        }

        const itemsPayload = cart.map((item) => ({
          order_id: orderData.id,
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.product.price,
          subtotal: item.product.price * item.quantity,
        }));

        const { error: itemsErr } = await supabase
          .from("order_items")
          .insert(itemsPayload);

        if (itemsErr) {
          throw new Error(itemsErr.message);
        }

        // ตัดสต็อกและลงประวัติ stock_logs
        for (const item of cart) {
          const fresh = freshMap.get(item.product.id)!;
          const nextStock = Math.max(0, Number(fresh.stock) - item.quantity);

          await supabase
            .from("products")
            .update({ stock: nextStock, updated_at: new Date().toISOString() })
            .eq("id", item.product.id);

          await supabase.from("stock_logs").insert({
            product_id: item.product.id,
            change_amount: -item.quantity,
            balance_after: nextStock,
            action_type: "sale",
            reference_id: billNo,
            actor_id: currentUser?.id || null,
          });
        }

        await refreshProducts();
      }

      clearCart();
      setCompletedBillNo(billNo);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสั่งซื้อ"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completedBillNo) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-sm">
        <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          ส่งคำสั่งซื้อเรียบร้อยแล้ว
        </h1>
        <p className="text-xs sm:text-sm text-slate-600">
          เลขที่คำสั่งซื้อของคุณคือ{" "}
          <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
            {completedBillNo}
          </span>
        </p>
        <p className="text-xs text-slate-500">
          เจ้าหน้าที่จะตรวจสอบรายการและติดต่อยืนยันการจัดส่งให้โดยเร็ว
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>เลือกดูสินค้าเพิ่มเติม</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-emerald-600 text-white rounded-xl">
            <ShoppingCart className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              ตะกร้าสินค้าออนไลน์
            </h1>
            <p className="text-xs text-slate-500">
              ผู้สั่งซื้อ: {currentUser?.full_name || "สมาชิก"} ({role})
            </p>
          </div>
        </div>
        <Link
          href="/"
          className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>เลือกสินค้าเพิ่ม</span>
        </Link>
      </div>

      {errorMsg && (
        <div className="flex items-center space-x-2 bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs sm:text-sm">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {cart.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <ShoppingCart className="h-10 w-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            ยังไม่มีสินค้าในตะกร้า
          </p>
          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition"
          >
            <span>ไปหน้าแรกเพื่อเลือกสินค้า</span>
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="divide-y divide-slate-100">
            {cart.map((item) => (
              <div
                key={item.product.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                    {item.product.sku}
                  </span>
                  <h2 className="font-semibold text-sm text-slate-900 mt-1 truncate">
                    {item.product.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isPriceVisible
                      ? `฿${item.product.price.toLocaleString()} / ${item.product.unit}`
                      : "สอบถามราคาหน้าร้าน"}{" "}
                    • คงเหลือ {item.product.stock} {item.product.unit}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <div className="flex items-center border border-slate-300 rounded-lg bg-slate-50">
                    <button
                      type="button"
                      onClick={() =>
                        updateCartQty(item.product.id, item.quantity - 1)
                      }
                      className="p-2 text-slate-600 hover:text-slate-900"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-xs font-bold text-slate-900">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={item.quantity >= item.product.stock}
                      onClick={() =>
                        updateCartQty(item.product.id, item.quantity + 1)
                      }
                      className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isPriceVisible && (
                    <span className="font-bold text-sm text-emerald-700 w-24 text-right">
                      ฿{(item.product.price * item.quantity).toLocaleString()}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.product.id)}
                    aria-label="ลบรายการ"
                    className="p-2 text-slate-400 hover:text-rose-600 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุเพิ่มเติม / เบอร์ติดต่อกลับ
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="ระบุเบอร์โทรหรือรายละเอียดการรับสินค้า (ถ้ามี)..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-xs text-slate-500 block">
                  ยอดรวมโดยประมาณ
                </span>
                <span className="text-xl font-extrabold text-emerald-700">
                  {isPriceVisible
                    ? `฿${totalAmount.toLocaleString()}`
                    : "รอยืนยันราคาจากหน้าร้าน"}
                </span>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCheckoutOnline}
                className="inline-flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white px-5 py-3 rounded-xl text-sm font-bold shadow-sm transition"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังส่งคำสั่งซื้อ...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>ยืนยันคำสั่งซื้อ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}