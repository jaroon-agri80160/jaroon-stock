"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  X,
  Camera,
  CameraOff,
  Search,
  PackagePlus,
  PackageMinus,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Product } from "@/types";

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductScanned?: (product: Product) => void;
}

export default function QrScannerModal({
  isOpen,
  onClose,
  onProductScanned,
}: QrScannerModalProps) {
  const {
    products,
    role,
    adjustStock,
    addToCart,
    isOnlineOrderEnabled,
    isPriceVisible,
  } = useApp();

  const [manualCode, setManualCode] = useState("");
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const [adjustQty, setAdjustQty] = useState<number>(1);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isRunningRef = useRef<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current && isRunningRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors on unmount
      } finally {
        isRunningRef.current = false;
        setIsCameraActive(false);
      }
    }
  }, []);

  const handleLookupSku = (code: string) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return;

    const found = products.find(
      (p) =>
        p.sku.toLowerCase() === clean || p.name.toLowerCase().includes(clean)
    );
    if (found) {
      setScannedProduct(found);
      setAdjustQty(1);
      setFeedback(null);
      if (onProductScanned) {
        onProductScanned(found);
      }
    } else {
      setScannedProduct(null);
      setFeedback({ text: `ไม่พบรหัสสินค้า "${code}" ในระบบ`, isError: true });
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const html5QrCode = new Html5Qrcode("qr-reader-container");
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          handleLookupSku(decodedText);
        },
        () => {
          // ignore frame decode misses
        }
      );
      isRunningRef.current = true;
      setIsCameraActive(true);
    } catch {
      setCameraError(
        "ไม่สามารถเปิดกล้องได้ (อาจไม่มีกล้อง หรือเบราว์เซอร์บล็อกสิทธิ์) สามารถพิมพ์/ยิงบาร์โค้ดในช่องด้านล่างแทนได้ทันที"
      );
      setIsCameraActive(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => {
      clearTimeout(focusTimer);
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  if (!isOpen) return null;

  const liveProduct = scannedProduct
    ? products.find((p) => p.id === scannedProduct.id) || scannedProduct
    : null;

  // แก้ Bug 6: ทั้ง admin และ advance มองเห็นราคาสินค้าได้เสมอ
  const canSeePrice =
    isPriceVisible || role === "admin" || role === "advance";

  const handleQuickStockChange = async (delta: number) => {
    if (!liveProduct) return;
    const res = await adjustStock(
      liveProduct.id,
      delta,
      delta > 0 ? "restock" : "adjust"
    );
    if (!res.ok) {
      setFeedback({ text: res.error || "เกิดข้อผิดพลาด", isError: true });
    } else {
      setFeedback({
        text:
          delta > 0
            ? `เพิ่มสต็อก +${delta} ${liveProduct.unit} เรียบร้อย`
            : `ตัดสต็อก ${delta} ${liveProduct.unit} เรียบร้อย`,
        isError: false,
      });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center space-x-2">
            <Camera className="h-5 w-5 text-emerald-600" />
            <h3 className="font-bold text-base text-slate-900">
              สแกน QR Code / ยิงบาร์โค้ดสินค้า
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2">
          <div
            id="qr-reader-container"
            className={`w-full rounded-xl overflow-hidden bg-slate-900 ${
              isCameraActive ? "min-h-[240px]" : "h-0"
            }`}
          />

          {!isCameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="w-full flex items-center justify-center space-x-2 bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-xs font-semibold transition"
            >
              <Camera className="h-4 w-4 text-emerald-400" />
              <span>เปิดกล้องสแกน QR Code</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="w-full flex items-center justify-center space-x-2 bg-rose-600 hover:bg-rose-700 text-white py-2 rounded-xl text-xs font-semibold transition"
            >
              <CameraOff className="h-4 w-4" />
              <span>ปิดกล้อง</span>
            </button>
          )}

          {cameraError && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 p-2.5 rounded-lg">
              {cameraError}
            </p>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookupSku(manualCode);
            setManualCode("");
          }}
          className="flex gap-2"
        >
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              placeholder="ยิงบาร์โค้ด หรือพิมพ์รหัส ..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold shrink-0"
          >
            ค้นหา
          </button>
        </form>

        {feedback && (
          <div
            className={`flex items-center space-x-2 text-xs p-2.5 rounded-lg ${
              feedback.isError
                ? "bg-rose-50 text-rose-700 border border-rose-200"
                : "bg-emerald-50 text-emerald-800 border border-emerald-200"
            }`}
          >
            {feedback.isError ? (
              <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {liveProduct && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex justify-between items-start gap-2">
              <div>
                <span className="text-xs font-mono font-bold bg-white border border-slate-200 px-2 py-0.5 rounded text-slate-700">
                  {liveProduct.sku}
                </span>
                <h4 className="font-bold text-slate-900 text-sm mt-1.5">
                  {liveProduct.name}
                </h4>
              </div>
              <div className="text-right shrink-0">
                {canSeePrice ? (
                  <span className="text-base font-bold text-emerald-600 block">
                    ฿{liveProduct.price.toLocaleString()}
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded block">
                    สอบถามราคาหน้าร้าน
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-600">
                  คงเหลือ {liveProduct.stock} {liveProduct.unit}
                </span>
              </div>
            </div>

            {role === "admin" && (
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-800">
                    จำนวนที่ต้องการปรับสต็อก:
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={adjustQty}
                    onChange={(e) =>
                      setAdjustQty(Math.max(1, Number(e.target.value)))
                    }
                    className="w-20 px-2 py-1 text-right font-bold text-slate-900 border border-slate-300 rounded bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickStockChange(adjustQty)}
                    className="flex items-center justify-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg text-xs font-semibold"
                  >
                    <PackagePlus className="h-4 w-4" />
                    <span>เติมสต็อก (+{adjustQty})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickStockChange(-adjustQty)}
                    className="flex items-center justify-center space-x-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 py-2 rounded-lg text-xs font-semibold"
                  >
                    <PackageMinus className="h-4 w-4" />
                    <span>เบิกออก (-{adjustQty})</span>
                  </button>
                </div>
              </div>
            )}

            {isOnlineOrderEnabled &&
              role === "user" &&
              liveProduct.stock > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    addToCart(liveProduct, 1);
                    setFeedback({
                      text: `เพิ่ม "${liveProduct.name}" ลงตะกร้าแล้ว`,
                      isError: false,
                    });
                  }}
                  className="w-full flex items-center justify-center space-x-1.5 bg-slate-900 hover:bg-slate-800 text-white py-2 rounded-lg text-xs font-semibold"
                >
                  <ShoppingCart className="h-4 w-4 text-emerald-400" />
                  <span>หยิบใส่ตะกร้า 1 {liveProduct.unit}</span>
                </button>
              )}
          </div>
        )}
      </div>
    </div>
  );
}