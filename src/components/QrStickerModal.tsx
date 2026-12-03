"use client";

import React, { useState, useEffect, useMemo } from "react";
import { QRCodeSVG } from "qrcode.react";
import { X, Printer, QrCode, Copy, Check, ZoomIn, ZoomOut } from "lucide-react";
import { Product } from "@/types";

interface QrStickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

type PaperPresetId =
  | "a4"
  | "80x50"
  | "50x30"
  | "40x30"
  | "32x25"
  | "custom";

type PaperOrientation = "portrait" | "landscape";

type CardPresetId =
  | "match_paper"
  | "80x50"
  | "60x40"
  | "50x30"
  | "40x30"
  | "32x25"
  | "custom";

const PAPER_PRESETS: Record<
  Exclude<PaperPresetId, "custom">,
  {
    label: string;
    widthMm: number;
    heightMm: number;
    defaultMarginMm: number;
    defaultGapMm: number;
  }
> = {
  a4: {
    label: "กระดาษแผ่น A4 (210 × 297 mm)",
    widthMm: 210,
    heightMm: 297,
    defaultMarginMm: 8,
    defaultGapMm: 3,
  },
  "80x50": {
    label: "สติกเกอร์ม้วน / ตัดสำเร็จ 80 × 50 mm",
    widthMm: 80,
    heightMm: 50,
    defaultMarginMm: 0,
    defaultGapMm: 0,
  },
  "50x30": {
    label: "สติกเกอร์ม้วน / ตัดสำเร็จ 50 × 30 mm",
    widthMm: 50,
    heightMm: 30,
    defaultMarginMm: 0,
    defaultGapMm: 0,
  },
  "40x30": {
    label: "สติกเกอร์ม้วน / ตัดสำเร็จ 40 × 30 mm",
    widthMm: 40,
    heightMm: 30,
    defaultMarginMm: 0,
    defaultGapMm: 0,
  },
  "32x25": {
    label: "สติกเกอร์ม้วน / ตัดสำเร็จ 32 × 25 mm",
    widthMm: 32,
    heightMm: 25,
    defaultMarginMm: 0,
    defaultGapMm: 0,
  },
};

const CARD_PRESETS: Record<
  Exclude<CardPresetId, "match_paper" | "custom">,
  { label: string; widthMm: number; heightMm: number }
> = {
  "80x50": { label: "80 × 50 mm (ใหญ่ชัดเจน)", widthMm: 80, heightMm: 50 },
  "60x40": { label: "60 × 40 mm (กลาง)", widthMm: 60, heightMm: 40 },
  "50x30": { label: "50 × 30 mm (มาตรฐาน)", widthMm: 50, heightMm: 30 },
  "40x30": { label: "40 × 30 mm (กะทัดรัด)", widthMm: 40, heightMm: 30 },
  "32x25": { label: "32 × 25 mm (ดวงเล็ก)", widthMm: 32, heightMm: 25 },
};

const STICKER_PREFS_KEY = "jaroon_qr_sticker_prefs_v3";
const MM_TO_PX = 3.7795275591;

function sanitizePositiveIntInput(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export default function QrStickerModal({
  isOpen,
  onClose,
  products,
}: QrStickerModalProps) {
  // ค่าจริง (ตัวเลข) สำหรับคำนวณ Layout และสั่งพิมพ์
  const [paperPreset, setPaperPreset] = useState<PaperPresetId>("a4");
  const [paperOrientation, setPaperOrientation] =
    useState<PaperOrientation>("portrait");
  const [paperWidthMm, setPaperWidthMm] = useState<number>(210);
  const [paperHeightMm, setPaperHeightMm] = useState<number>(297);
  const [marginMm, setMarginMm] = useState<number>(8);
  const [gapMm, setGapMm] = useState<number>(3);

  const [cardPreset, setCardPreset] = useState<CardPresetId>("50x30");
  const [cardWidthMm, setCardWidthMm] = useState<number>(50);
  const [cardHeightMm, setCardHeightMm] = useState<number>(30);
  const [copiesPerProduct, setCopiesPerProduct] = useState<number>(1);

  // ค่าข้อความในช่อง Input (แยกต่างหากเพื่อให้ลบและพิมพ์ตัวเลขใหม่ได้ลื่นไหลไม่เด้งกลับ)
  const [paperWidthInput, setPaperWidthInput] = useState<string>("210");
  const [paperHeightInput, setPaperHeightInput] = useState<string>("297");
  const [marginInput, setMarginInput] = useState<string>("8");
  const [gapInput, setGapInput] = useState<string>("3");
  const [cardWidthInput, setCardWidthInput] = useState<string>("50");
  const [cardHeightInput, setCardHeightInput] = useState<string>("30");
  const [copiesInput, setCopiesInput] = useState<string>("1");

  const [stickerShowPrice, setStickerShowPrice] = useState<boolean>(true);
  const [stickerShowStoreName, setStickerShowStoreName] = useState<boolean>(true);
  const [zoomPercent, setZoomPercent] = useState<number>(90);
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  // โหลดค่าตั้งค่าสติกเกอร์ที่บันทึกไว้ล่าสุด
  useEffect(() => {
    try {
      const saved =
        window.localStorage.getItem(STICKER_PREFS_KEY) ||
        window.localStorage.getItem("jaroon_qr_sticker_prefs_v2");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.paperPreset) setPaperPreset(parsed.paperPreset);
        if (
          parsed.paperOrientation === "portrait" ||
          parsed.paperOrientation === "landscape"
        ) {
          setPaperOrientation(parsed.paperOrientation);
        } else if (
          typeof parsed.paperWidthMm === "number" &&
          typeof parsed.paperHeightMm === "number"
        ) {
          setPaperOrientation(
            parsed.paperWidthMm > parsed.paperHeightMm ? "landscape" : "portrait"
          );
        }

        if (typeof parsed.paperWidthMm === "number") {
          setPaperWidthMm(parsed.paperWidthMm);
          setPaperWidthInput(String(parsed.paperWidthMm));
        }
        if (typeof parsed.paperHeightMm === "number") {
          setPaperHeightMm(parsed.paperHeightMm);
          setPaperHeightInput(String(parsed.paperHeightMm));
        }
        if (typeof parsed.marginMm === "number") {
          setMarginMm(parsed.marginMm);
          setMarginInput(String(parsed.marginMm));
        }
        if (typeof parsed.gapMm === "number") {
          setGapMm(parsed.gapMm);
          setGapInput(String(parsed.gapMm));
        }
        if (parsed.cardPreset) setCardPreset(parsed.cardPreset);
        if (typeof parsed.cardWidthMm === "number") {
          setCardWidthMm(parsed.cardWidthMm);
          setCardWidthInput(String(parsed.cardWidthMm));
        }
        if (typeof parsed.cardHeightMm === "number") {
          setCardHeightMm(parsed.cardHeightMm);
          setCardHeightInput(String(parsed.cardHeightMm));
        }
        if (typeof parsed.stickerShowPrice === "boolean")
          setStickerShowPrice(parsed.stickerShowPrice);
        if (typeof parsed.stickerShowStoreName === "boolean")
          setStickerShowStoreName(parsed.stickerShowStoreName);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // บันทึกค่าตั้งค่าสติกเกอร์ลง localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STICKER_PREFS_KEY,
        JSON.stringify({
          paperPreset,
          paperOrientation,
          paperWidthMm,
          paperHeightMm,
          marginMm,
          gapMm,
          cardPreset,
          cardWidthMm,
          cardHeightMm,
          stickerShowPrice,
          stickerShowStoreName,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    paperPreset,
    paperOrientation,
    paperWidthMm,
    paperHeightMm,
    marginMm,
    gapMm,
    cardPreset,
    cardWidthMm,
    cardHeightMm,
    stickerShowPrice,
    stickerShowStoreName,
  ]);

  useEffect(() => {
    if (isOpen) {
      setCopiesPerProduct(1);
      setCopiesInput("1");
      setCopiedSku(null);
    }
  }, [isOpen, products]);

  const applyPaperDimensions = (nextW: number, nextH: number) => {
    setPaperWidthMm(nextW);
    setPaperHeightMm(nextH);
    setPaperWidthInput(String(nextW));
    setPaperHeightInput(String(nextH));
    if (cardPreset === "match_paper") {
      setCardWidthMm(nextW);
      setCardHeightMm(nextH);
      setCardWidthInput(String(nextW));
      setCardHeightInput(String(nextH));
    }
  };

  const handlePaperPresetChange = (next: PaperPresetId) => {
    setPaperPreset(next);
    if (next !== "custom") {
      const cfg = PAPER_PRESETS[next];
      const nextOrientation: PaperOrientation =
        cfg.widthMm > cfg.heightMm ? "landscape" : "portrait";
      setPaperOrientation(nextOrientation);
      setPaperWidthMm(cfg.widthMm);
      setPaperHeightMm(cfg.heightMm);
      setPaperWidthInput(String(cfg.widthMm));
      setPaperHeightInput(String(cfg.heightMm));
      setMarginMm(cfg.defaultMarginMm);
      setMarginInput(String(cfg.defaultMarginMm));
      setGapMm(cfg.defaultGapMm);
      setGapInput(String(cfg.defaultGapMm));

      if (next !== "a4") {
        setCardPreset("match_paper");
        setCardWidthMm(cfg.widthMm);
        setCardHeightMm(cfg.heightMm);
        setCardWidthInput(String(cfg.widthMm));
        setCardHeightInput(String(cfg.heightMm));
        setZoomPercent(120);
      } else {
        setZoomPercent(85);
      }
    }
  };

  const handleOrientationChange = (nextOrientation: PaperOrientation) => {
    setPaperOrientation(nextOrientation);
    const w = Math.max(20, paperWidthMm);
    const h = Math.max(15, paperHeightMm);

    if (nextOrientation === "portrait" && w > h) {
      applyPaperDimensions(h, w);
    } else if (nextOrientation === "landscape" && h > w) {
      applyPaperDimensions(h, w);
    }
  };

  const handleCardPresetChange = (next: CardPresetId) => {
    setCardPreset(next);
    if (next === "match_paper") {
      setCardWidthMm(paperWidthMm);
      setCardHeightMm(paperHeightMm);
      setCardWidthInput(String(paperWidthMm));
      setCardHeightInput(String(paperHeightMm));
    } else if (next !== "custom") {
      const cfg = CARD_PRESETS[next];
      setCardWidthMm(cfg.widthMm);
      setCardHeightMm(cfg.heightMm);
      setCardWidthInput(String(cfg.widthMm));
      setCardHeightInput(String(cfg.heightMm));
    }
  };

  const commitPaperWidth = () => {
    const val = clampInt(paperWidthInput, 20, 500, paperWidthMm);
    setPaperWidthMm(val);
    setPaperWidthInput(String(val));
    setPaperOrientation(val > paperHeightMm ? "landscape" : "portrait");
    if (cardPreset === "match_paper") {
      setCardWidthMm(val);
      setCardWidthInput(String(val));
    }
  };

  const commitPaperHeight = () => {
    const val = clampInt(paperHeightInput, 15, 500, paperHeightMm);
    setPaperHeightMm(val);
    setPaperHeightInput(String(val));
    setPaperOrientation(paperWidthMm > val ? "landscape" : "portrait");
    if (cardPreset === "match_paper") {
      setCardHeightMm(val);
      setCardHeightInput(String(val));
    }
  };

  const commitCardWidth = () => {
    const maxW = Math.max(18, paperWidthMm);
    const val = clampInt(cardWidthInput, 18, maxW, Math.min(cardWidthMm, maxW));
    setCardWidthMm(val);
    setCardWidthInput(String(val));
  };

  const commitCardHeight = () => {
    const maxH = Math.max(15, paperHeightMm);
    const val = clampInt(cardHeightInput, 15, maxH, Math.min(cardHeightMm, maxH));
    setCardHeightMm(val);
    setCardHeightInput(String(val));
  };

  const commitMargin = () => {
    const val = clampInt(marginInput, 0, 40, marginMm);
    setMarginMm(val);
    setMarginInput(String(val));
  };

  const commitGap = () => {
    const val = clampInt(gapInput, 0, 30, gapMm);
    setGapMm(val);
    setGapInput(String(val));
  };

  const commitCopies = () => {
    const val = clampInt(copiesInput, 1, 100, copiesPerProduct);
    setCopiesPerProduct(val);
    setCopiesInput(String(val));
  };

  const handleCopySku = async (sku: string) => {
    try {
      await navigator.clipboard.writeText(sku);
      setCopiedSku(sku);
      setTimeout(() => setCopiedSku(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrint = () => {
    commitPaperWidth();
    commitPaperHeight();
    commitMargin();
    commitGap();
    commitCopies();
    if (cardPreset !== "match_paper") {
      commitCardWidth();
      commitCardHeight();
    }

    document.body.dataset.printMode = "sticker";
    const cleanup = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);

    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 150);
    });
  };

  const safePaperW = Math.max(20, Number(paperWidthMm) || 50);
  const safePaperH = Math.max(15, Number(paperHeightMm) || 30);
  const safeMargin = Math.max(0, Number(marginMm) || 0);
  const safeGap = Math.max(0, Number(gapMm) || 0);

  const effectiveCardW =
    cardPreset === "match_paper"
      ? safePaperW
      : Math.min(safePaperW, Math.max(18, Number(cardWidthMm) || 50));
  const effectiveCardH =
    cardPreset === "match_paper"
      ? safePaperH
      : Math.min(safePaperH, Math.max(15, Number(cardHeightMm) || 30));

  const printableStickers: Product[] = useMemo(() => {
    const list: Product[] = [];
    const safeCopies = Math.max(1, Math.min(100, copiesPerProduct));
    for (const product of products) {
      for (let i = 0; i < safeCopies; i++) {
        list.push(product);
      }
    }
    return list;
  }, [products, copiesPerProduct]);

  // คำนวณจำนวนคอลัมน์และแถวที่วางได้จริงบน 1 แผ่นกระดาษ
  const layoutCalc = useMemo(() => {
    const usableW = Math.max(1, safePaperW - safeMargin * 2);
    const usableH = Math.max(1, safePaperH - safeMargin * 2);

    const cols = Math.max(
      1,
      Math.floor((usableW + safeGap) / (effectiveCardW + safeGap))
    );
    const rows = Math.max(
      1,
      Math.floor((usableH + safeGap) / (effectiveCardH + safeGap))
    );
    const perPage = cols * rows;

    const pages: Product[][] = [];
    for (let i = 0; i < printableStickers.length; i += perPage) {
      pages.push(printableStickers.slice(i, i + perPage));
    }

    return { cols, rows, perPage, pages };
  }, [
    safePaperW,
    safePaperH,
    safeMargin,
    safeGap,
    effectiveCardW,
    effectiveCardH,
    printableStickers,
  ]);

  if (!isOpen) return null;

  const isTinyCard = effectiveCardH <= 28 || effectiveCardW <= 38;
  const isCompactCard =
    !isTinyCard && (effectiveCardH <= 36 || effectiveCardW <= 55);
  const qrSizePx = Math.max(
    42,
    Math.min(115, Math.round((effectiveCardH - 6) * MM_TO_PX * 0.72))
  );
  const scaleFactor = zoomPercent / 100;

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      {/* กำหนดขนาดหน้ากระดาษ @page ตามขนาดและแนวกระดาษที่เลือกจริงตอนกดพิมพ์ */}
      <style>{`
        @media print {
          @page {
            size: ${safePaperW}mm ${safePaperH}mm;
            margin: 0;
          }
          body[data-print-mode="sticker"],
          body[data-print-mode="sticker"] #qr-sticker-print-area,
          body[data-print-mode="sticker"] #qr-sticker-print-area * {
            visibility: visible !important;
          }
          body[data-print-mode="sticker"] #qr-sticker-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: ${safePaperW}mm !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body[data-print-mode="sticker"] .sticker-sheet-page {
            width: ${safePaperW}mm !important;
            height: ${safePaperH}mm !important;
            transform: none !important;
            border: none !important;
            box-shadow: none !important;
            page-break-after: always;
            break-after: page;
          }
          body[data-print-mode="sticker"] .sticker-sheet-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* ส่วนหัว Modal */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-base sm:text-lg text-slate-900">
                พิมพ์สติกเกอร์ QR Code
              </h2>
              <p className="text-xs text-slate-500">
                เลือก {products.length} รายการ • รวม {printableStickers.length} ดวง ({layoutCalc.pages.length} แผ่น • วางได้ {layoutCalc.cols}×{layoutCalc.rows} = {layoutCalc.perPage} ดวง/แผ่น)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* แถบตั้งค่าขนาดกระดาษ + แนวกระดาษ + ขนาดการ์ดสติกเกอร์ + ตัวเลือกแสดงข้อมูล */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3 text-xs print:hidden">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. ขนาดกระดาษ & แนวกระดาษ */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
              <label className="font-bold text-slate-800 block">
                1. ขนาดกระดาษ & แนวกระดาษ
              </label>
              <select
                value={paperPreset}
                onChange={(e) =>
                  handlePaperPresetChange(e.target.value as PaperPresetId)
                }
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
              >
                {Object.entries(PAPER_PRESETS).map(([id, cfg]) => (
                  <option key={id} value={id}>
                    {cfg.label}
                  </option>
                ))}
                <option value="custom">กำหนดขนาดกระดาษเอง (mm)</option>
              </select>

              {/* ปุ่มเลือกแนวกระดาษ (แนวตั้ง / แนวนอน) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOrientationChange("portrait")}
                  className={`flex items-center justify-center space-x-1.5 py-1.5 rounded-lg border font-semibold transition ${
                    paperOrientation === "portrait"
                      ? "bg-emerald-50 border-emerald-600 text-emerald-800"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span className="inline-block w-2.5 h-3.5 border-[1.5px] border-current rounded-[1px]" />
                  <span>แนวตั้ง</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOrientationChange("landscape")}
                  className={`flex items-center justify-center space-x-1.5 py-1.5 rounded-lg border font-semibold transition ${
                    paperOrientation === "landscape"
                      ? "bg-emerald-50 border-emerald-600 text-emerald-800"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span className="inline-block w-3.5 h-2.5 border-[1.5px] border-current rounded-[1px]" />
                  <span>แนวนอน</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    กว้างกระดาษ (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={paperWidthInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      setPaperPreset("custom");
                      setPaperWidthInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num) && num >= 20) {
                        setPaperWidthMm(num);
                        setPaperOrientation(
                          num > paperHeightMm ? "landscape" : "portrait"
                        );
                        if (cardPreset === "match_paper") {
                          setCardWidthMm(num);
                          setCardWidthInput(String(num));
                        }
                      }
                    }}
                    onBlur={commitPaperWidth}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    สูงกระดาษ (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={paperHeightInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      setPaperPreset("custom");
                      setPaperHeightInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num) && num >= 15) {
                        setPaperHeightMm(num);
                        setPaperOrientation(
                          paperWidthMm > num ? "landscape" : "portrait"
                        );
                        if (cardPreset === "match_paper") {
                          setCardHeightMm(num);
                          setCardHeightInput(String(num));
                        }
                      }
                    }}
                    onBlur={commitPaperHeight}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* 2. ขนาดการ์ดสติกเกอร์ */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
              <label className="font-bold text-slate-800 block">
                2. ขนาดดวงสติกเกอร์ (Card Size)
              </label>
              <select
                value={cardPreset}
                onChange={(e) =>
                  handleCardPresetChange(e.target.value as CardPresetId)
                }
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
              >
                <option value="match_paper">
                  พอดีเต็มแผ่นกระดาษ ({safePaperW} × {safePaperH} mm)
                </option>
                {Object.entries(CARD_PRESETS).map(([id, cfg]) => (
                  <option key={id} value={id}>
                    {cfg.label}
                  </option>
                ))}
                <option value="custom">กำหนดขนาดดวงเอง (mm)</option>
              </select>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    กว้างดวง (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      cardPreset === "match_paper"
                        ? String(safePaperW)
                        : cardWidthInput
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      if (cardPreset === "match_paper") {
                        setCardHeightInput(String(safePaperH));
                      }
                      setCardPreset("custom");
                      setCardWidthInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num) && num >= 18) {
                        setCardWidthMm(num);
                      }
                    }}
                    onBlur={commitCardWidth}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    สูงดวง (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      cardPreset === "match_paper"
                        ? String(safePaperH)
                        : cardHeightInput
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      if (cardPreset === "match_paper") {
                        setCardWidthInput(String(safePaperW));
                      }
                      setCardPreset("custom");
                      setCardHeightInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num) && num >= 15) {
                        setCardHeightMm(num);
                      }
                    }}
                    onBlur={commitCardHeight}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* 3. ระยะขอบและจำนวนดวง */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-2">
              <label className="font-bold text-slate-800 block">
                3. ระยะขอบกระดาษ & จำนวนพิมพ์
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    ขอบ (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={marginInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      setMarginInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num)) {
                        setMarginMm(Math.min(40, Math.max(0, num)));
                      }
                    }}
                    onBlur={commitMargin}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    ช่องไฟ (mm)
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={gapInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      setGapInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num)) {
                        setGapMm(Math.min(30, Math.max(0, num)));
                      }
                    }}
                    onBlur={commitGap}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-right font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">
                    ดวง/รายการ
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={copiesInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const clean = sanitizePositiveIntInput(e.target.value);
                      setCopiesInput(clean);
                      const num = parseInt(clean, 10);
                      if (!Number.isNaN(num) && num >= 1) {
                        setCopiesPerProduct(Math.min(100, num));
                      }
                    }}
                    onBlur={commitCopies}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="w-full px-2 py-1 border border-emerald-400 rounded text-right font-mono font-bold text-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-500">
                  ย่อ/ขยายตัวอย่าง:
                </span>
                <div className="inline-flex items-center space-x-1">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomPercent((z) => Math.max(40, z - 15))
                    }
                    className="p-1 bg-slate-100 hover:bg-slate-200 rounded"
                    title="ย่อ"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono font-bold w-10 text-center">
                    {zoomPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomPercent((z) => Math.min(180, z + 15))
                    }
                    className="p-1 bg-slate-100 hover:bg-slate-200 rounded"
                    title="ขยาย"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 4. ข้อมูลบนสติกเกอร์ & ปุ่มพิมพ์ */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex flex-col justify-between space-y-2">
              <div className="space-y-1.5">
                <span className="font-bold text-slate-800 block">
                  4. ข้อมูลบนสติกเกอร์ภายในร้าน
                </span>
                <label className="flex items-center space-x-1.5 cursor-pointer text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={stickerShowPrice}
                    onChange={(e) => setStickerShowPrice(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>แสดงราคาขายจริงบนสติกเกอร์</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={stickerShowStoreName}
                    onChange={(e) => setStickerShowStoreName(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>แสดงชื่อร้าน (หจก. จรูญการเกษตร)</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handlePrint}
                disabled={printableStickers.length === 0}
                className="w-full inline-flex items-center justify-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white px-4 py-2 rounded-lg font-bold shadow-xs transition"
              >
                <Printer className="h-4 w-4" />
                <span>สั่งพิมพ์สติกเกอร์ ({printableStickers.length} ดวง)</span>
              </button>
            </div>
          </div>
        </div>

        {/* พื้นที่แสดงตัวอย่างตามขนาดกระดาษจริง (True-to-Scale Paper Preview) */}
        <div className="p-6 overflow-auto flex-grow bg-slate-200/80 flex flex-col items-center">
          {printableStickers.length === 0 ? (
            <div className="text-center py-12 text-sm text-slate-500">
              ไม่มีรายการสินค้าสำหรับสร้างสติกเกอร์ QR Code
            </div>
          ) : (
            <div id="qr-sticker-print-area" className="space-y-6">
              {layoutCalc.pages.map((pageItems, pageIdx) => (
                <div key={pageIdx} className="flex flex-col items-center">
                  {/* ป้ายบอกขนาดแผ่นกระดาษจริง (ซ่อนตอนพิมพ์) */}
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-600 bg-white/90 px-3 py-0.5 rounded-full border border-slate-300 print:hidden">
                    แผ่นที่ {pageIdx + 1}/{layoutCalc.pages.length} • ขนาดกระดาษ{" "}
                    {safePaperW} × {safePaperH} mm (
                    {paperOrientation === "landscape" ? "แนวนอน" : "แนวตั้ง"}) •
                    ดวงละ {effectiveCardW} × {effectiveCardH} mm
                  </div>

                  {/* ตัวแผ่นกระดาษสัดส่วนจริง (mm -> px) */}
                  <div
                    className="sticker-sheet-page bg-white shadow-lg border border-slate-400 box-border overflow-hidden"
                    style={{
                      width: `${safePaperW * MM_TO_PX * scaleFactor}px`,
                      height: `${safePaperH * MM_TO_PX * scaleFactor}px`,
                      padding: `${safeMargin * MM_TO_PX * scaleFactor}px`,
                    }}
                  >
                    <div
                      className="grid content-start justify-start"
                      style={{
                        gridTemplateColumns: `repeat(${layoutCalc.cols}, ${
                          effectiveCardW * MM_TO_PX * scaleFactor
                        }px)`,
                        gap: `${safeGap * MM_TO_PX * scaleFactor}px`,
                      }}
                    >
                      {pageItems.map((item, idx) => {
                        const actualPrice = Number(item.price ?? 0);
                        const unitText = item.unit || "ชิ้น";
                        const scaledQrSize = Math.max(
                          28,
                          Math.round(qrSizePx * scaleFactor)
                        );

                        return (
                          <div
                            key={`${item.id}-${pageIdx}-${idx}`}
                            style={{
                              width: `${
                                effectiveCardW * MM_TO_PX * scaleFactor
                              }px`,
                              height: `${
                                effectiveCardH * MM_TO_PX * scaleFactor
                              }px`,
                              padding: `${
                                (isTinyCard ? 1.5 : 2.5) *
                                MM_TO_PX *
                                scaleFactor
                              }px`,
                            }}
                            className="bg-white border border-dashed border-slate-400 print:border-slate-300 rounded-[4px] flex items-center gap-1.5 text-slate-900 box-border overflow-hidden"
                          >
                            <div className="shrink-0 bg-white flex items-center justify-center">
                              <QRCodeSVG
                                value={item.sku}
                                size={scaledQrSize}
                                level="M"
                              />
                            </div>

                            <div className="min-w-0 flex-1 flex flex-col justify-center gap-[1.5px] h-full overflow-hidden">
                              {stickerShowStoreName && (
                                <p
                                  style={{
                                    fontSize: `${Math.max(
                                      6.5,
                                      (isTinyCard ? 7.5 : 9) * scaleFactor
                                    )}px`,
                                  }}
                                  className="font-bold text-slate-600 truncate leading-tight shrink-0"
                                >
                                  หจก. จรูญการเกษตร
                                </p>
                              )}

                              <div className="flex items-center justify-between gap-0.5 shrink-0">
                                <span
                                  style={{
                                    fontSize: `${Math.max(
                                      7.5,
                                      (isTinyCard ? 9 : 11) * scaleFactor
                                    )}px`,
                                  }}
                                  className="font-mono font-extrabold text-slate-900 truncate leading-tight"
                                >
                                  {item.sku}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopySku(item.sku)}
                                  title="คัดลอกรหัสสินค้า"
                                  className="p-0.5 text-slate-400 hover:text-slate-700 rounded print:hidden shrink-0"
                                >
                                  {copiedSku === item.sku ? (
                                    <Check className="h-3 w-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>

                              <p
                                style={{
                                  fontSize: `${Math.max(
                                    7.5,
                                    (isTinyCard
                                      ? 8.5
                                      : isCompactCard
                                      ? 10
                                      : 11.5) * scaleFactor
                                  )}px`,
                                }}
                                className={`font-semibold text-slate-800 leading-tight ${
                                  isTinyCard &&
                                  stickerShowStoreName &&
                                  stickerShowPrice
                                    ? "line-clamp-1"
                                    : "line-clamp-2"
                                }`}
                              >
                                {item.name}
                              </p>

                              {stickerShowPrice && (
                                <p
                                  style={{
                                    fontSize: `${Math.max(
                                      8,
                                      (isTinyCard ? 9.5 : 11.5) * scaleFactor
                                    )}px`,
                                  }}
                                  className="font-extrabold text-emerald-700 leading-tight truncate shrink-0"
                                >
                                  ฿{actualPrice.toLocaleString()}
                                  <span className="font-normal text-slate-500">
                                    /{unitText}
                                  </span>
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}