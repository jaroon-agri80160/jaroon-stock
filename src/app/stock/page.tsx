"use client";

import React, { useState, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import {
  TableProperties,
  Search,
  Plus,
  Trash2,
  QrCode,
  FileSpreadsheet,
  Upload,
  Download,
  Lock,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { Product } from "@/types";
import QrStickerModal from "@/components/QrStickerModal";

type StockFilter = "all" | "low" | "out";
type DuplicateSkuMode = "auto_new" | "skip";

interface ColumnMapping {
  sku: string;
  name: string;
  category: string;
  unit: string;
  price: string;
  stock: string;
}

const ITEMS_PER_PAGE = 50;

export default function StockManagementPage() {
  const { role, currentUser, products, setProducts, refreshProducts } = useApp();

  const [searchTerm, setSearchTerm] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [qrModalProducts, setQrModalProducts] = useState<Product[] | null>(
    null
  );
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  // State เพิ่มสินค้าใหม่ (SKU เว้นว่างเพื่อสร้างอัตโนมัติได้)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("ปุ๋ยและเคมีเกษตร");
  const [newUnit, setNewUnit] = useState("กระสอบ");
  const [newPrice, setNewPrice] = useState<number>(0);
  const [newStock, setNewStock] = useState<number>(0);

  // State สำหรับระบบนำเข้า Excel + จับคู่คอลัมน์ + จัดการ SKU ซ้ำ
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importRows, setImportRows] = useState<Record<string, unknown>[] | null>(
    null
  );
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [columnMap, setColumnMap] = useState<ColumnMapping>({
    sku: "",
    name: "",
    category: "",
    unit: "",
    price: "",
    stock: "",
  });
  const [duplicateMode, setDuplicateMode] = useState<DuplicateSkuMode | null>(
    null
  );
  const [importErrorMsg, setImportErrorMsg] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 3500);
  };

  // สร้างรหัส SKU ถัดไปที่ไม่ซ้ำกับชุดรหัสที่ส่งเข้ามา
  const generateUniqueSku = (
    usedSkusUpper: Set<string>,
    startSeqRef: { val: number }
  ) => {
    while (true) {
      startSeqRef.val += 1;
      const candidate = `AGR-${String(startSeqRef.val).padStart(4, "0")}`;
      if (!usedSkusUpper.has(candidate.toUpperCase())) {
        usedSkusUpper.add(candidate.toUpperCase());
        return candidate;
      }
    }
  };

  const getInitialMaxSeq = () =>
    products.reduce((max, p) => {
      const match = p.sku.match(/^AGR-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        return num > max ? num : max;
      }
      return max;
    }, 0);

  // วิเคราะห์ SKU ซ้ำแบบเรียลไทม์ขณะจับคู่คอลัมน์
  const importPreviewAnalysis = useMemo(() => {
    if (!importRows || importRows.length === 0) {
      return { duplicateSkus: [] as string[], emptySkuCount: 0, validRowCount: 0 };
    }

    const existingSkuSet = new Set(
      products.map((p) => p.sku.trim().toUpperCase())
    );
    const seenInFile = new Set<string>();
    const duplicateList: string[] = [];
    let emptySkuCount = 0;
    let validRowCount = 0;

    for (const row of importRows) {
      const nameVal = columnMap.name
        ? String(row[columnMap.name] ?? "").trim()
        : "";
      if (!nameVal) continue;
      validRowCount += 1;

      const rawSku = columnMap.sku
        ? String(row[columnMap.sku] ?? "").trim()
        : "";

      if (!rawSku) {
        emptySkuCount += 1;
      } else {
        const upper = rawSku.toUpperCase();
        if (existingSkuSet.has(upper) || seenInFile.has(upper)) {
          if (!duplicateList.includes(rawSku)) {
            duplicateList.push(rawSku);
          }
        }
        seenInFile.add(upper);
      }
    }

    return {
      duplicateSkus: duplicateList,
      emptySkuCount,
      validRowCount,
    };
  }, [importRows, columnMap, products]);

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
          กรุณาเข้าสู่ระบบด้วยบัญชี{" "}
          <span className="text-amber-600 font-semibold">Admin</span>{" "}
          เพื่อเข้าใช้งานหน้าจัดการคลังสินค้า
        </p>
      </div>
    );
  }

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (stockFilter === "low") return p.stock > 0 && p.stock <= 15;
    if (stockFilter === "out") return p.stock <= 0;
    return true;
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleCellBlur = async (
    product: Product,
    field: keyof Product,
    rawValue: string
  ) => {
    const nextValue =
      field === "price" || field === "stock"
        ? Math.max(0, Number(rawValue) || 0)
        : rawValue.trim();

    if (nextValue === product[field]) return;
    if (!isSupabaseConfigured) {
      showToast("โหมดทดสอบ: ไม่ได้เชื่อมต่อฐานข้อมูล", true);
      return;
    }

    const { error } = await supabase
      .from("products")
      .update({ [field]: nextValue, updated_at: new Date().toISOString() })
      .eq("id", product.id);

    if (error) {
      showToast(`บันทึกไม่สำเร็จ: ${error.message}`, true);
      return;
    }

    if (field === "stock") {
      const diff = Number(nextValue) - product.stock;
      if (diff !== 0) {
        await supabase.from("stock_logs").insert({
          product_id: product.id,
          change_amount: diff,
          balance_after: Number(nextValue),
          action_type: "adjust",
          reference_id: product.sku,
          actor_id: currentUser?.id || null,
        });
      }
    }

    await refreshProducts();
    showToast(`อัปเดต ${product.sku} เรียบร้อย`);
  };

  // เพิ่มสินค้าใหม่ (หากไม่ได้ใส่ SKU ระบบสร้างรหัสอัตโนมัติให้ทันที)
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast("กรุณาระบุชื่อสินค้า", true);
      return;
    }

    const usedSkus = new Set(products.map((p) => p.sku.trim().toUpperCase()));
    const seqRef = { val: getInitialMaxSeq() };
    let finalSku = newSku.trim().toUpperCase();

    if (!finalSku) {
      finalSku = generateUniqueSku(usedSkus, seqRef);
    } else if (usedSkus.has(finalSku)) {
      showToast(
        `รหัส SKU "${finalSku}" มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่นหรือเว้นว่างเพื่อสร้างอัตโนมัติ`,
        true
      );
      return;
    }

    if (!isSupabaseConfigured) {
      const localNew: Product = {
        id: `local-${Date.now()}`,
        sku: finalSku,
        name: newName.trim(),
        category: newCategory.trim() || "ทั่วไป",
        unit: newUnit.trim() || "ชิ้น",
        price: Math.max(0, newPrice),
        stock: Math.max(0, newStock),
      };
      setProducts((prev) => [localNew, ...prev]);
      setNewSku("");
      setNewName("");
      setNewPrice(0);
      setNewStock(0);
      setIsAddOpen(false);
      showToast(`เพิ่มสินค้าใหม่ (${finalSku}) เรียบร้อยแล้ว`);
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .insert({
        sku: finalSku,
        name: newName.trim(),
        category: newCategory.trim() || "ทั่วไป",
        unit: newUnit.trim() || "ชิ้น",
        price: Math.max(0, newPrice),
        stock: Math.max(0, newStock),
      })
      .select("id")
      .single();

    if (error) {
      showToast(`เพิ่มสินค้าไม่สำเร็จ: ${error.message}`, true);
      return;
    }

    if (data && newStock > 0) {
      await supabase.from("stock_logs").insert({
        product_id: data.id,
        change_amount: newStock,
        balance_after: newStock,
        action_type: "restock",
        reference_id: finalSku,
        actor_id: currentUser?.id || null,
      });
    }

    setNewSku("");
    setNewName("");
    setNewPrice(0);
    setNewStock(0);
    setIsAddOpen(false);
    await refreshProducts();
    showToast(`เพิ่มสินค้าใหม่ (${finalSku}) เรียบร้อยแล้ว`);
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`ยืนยันการลบสินค้า "${product.name}" (${product.sku}) ?`))
      return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id);

    if (error) {
      showToast(`ลบไม่สำเร็จ: ${error.message}`, true);
      return;
    }

    setSelectedIds((prev) => prev.filter((id) => id !== product.id));
    await refreshProducts();
    showToast(`ลบสินค้า ${product.sku} แล้ว`);
  };

  const handleExportExcel = () => {
    const rows = filteredProducts.map((p) => ({
      SKU: p.sku,
      ชื่อสินค้า: p.name,
      หมวดหมู่: p.category,
      หน่วยนับ: p.unit,
      ราคาขาย: p.price,
      คงเหลือ: p.stock,
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Stock");
    XLSX.writeFile(
      workbook,
      `jaroon-stock-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  // ขั้นตอนที่ 1: อ่านไฟล์ Excel/CSV แล้วเปิด Modal จับคู่คอลัมน์เสมอ
  const handleSelectImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      if (rawRows.length === 0) {
        showToast("ไม่พบข้อมูลแถวสินค้าในไฟล์ที่อัปโหลด", true);
        return;
      }

      // รวมชื่อหัวคอลัมน์ทั้งหมดจากทุกแถวเผื่อแถวแรกบางช่องว่าง
      const headerSet = new Set<string>();
      rawRows.forEach((r) => {
        Object.keys(r).forEach((k) => {
          if (!k.startsWith("__EMPTY")) headerSet.add(k);
        });
      });
      const headers =
        headerSet.size > 0 ? Array.from(headerSet) : Object.keys(rawRows[0]);

      const autoDetect = (keywords: string[]) =>
        headers.find((h) =>
          keywords.some((kw) => h.toLowerCase().includes(kw.toLowerCase()))
        ) || "";

      setImportHeaders(headers);
      setImportRows(rawRows);
      setImportErrorMsg(null);
      setDuplicateMode(null);
      setColumnMap({
        sku: autoDetect(["sku", "รหัส", "code", "barcode", "บาร์โค้ด"]),
        name:
          autoDetect(["ชื่อสินค้า", "ชื่อ", "name", "product", "item", "รายการ"]) ||
          headers[0] ||
          "",
        category: autoDetect(["หมวด", "ประเภท", "category", "group"]),
        unit: autoDetect(["หน่วย", "unit"]),
        price: autoDetect(["ราคา", "price", "ขาย"]),
        stock: autoDetect(["คงเหลือ", "จำนวน", "สต็อก", "stock", "qty"]),
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "ไม่สามารถอ่านไฟล์ Excel ได้",
        true
      );
    } finally {
      e.target.value = "";
    }
  };

  // ขั้นตอนที่ 2: ยืนยันการนำเข้าหลังจากจับคู่คอลัมน์และตรวจสอบ SKU ซ้ำแล้ว
  const handleConfirmImport = async () => {
    if (!importRows) return;
    setImportErrorMsg(null);

    if (!columnMap.name) {
      setImportErrorMsg("กรุณาเลือกคอลัมน์ที่ตรงกับ 'ชื่อสินค้า'");
      return;
    }

    const usedSkus = new Set(products.map((p) => p.sku.trim().toUpperCase()));
    const seqRef = { val: getInitialMaxSeq() };

    const duplicateFound: string[] = [];
    const rowsToInsert: Array<{
      sku: string;
      name: string;
      category: string;
      unit: string;
      price: number;
      stock: number;
      updated_at: string;
    }> = [];

    let skippedCount = 0;
    let autoGeneratedCount = 0;

    for (const row of importRows) {
      const nameVal = String(row[columnMap.name] ?? "").trim();
      if (!nameVal) continue;

      const rawSku = columnMap.sku
        ? String(row[columnMap.sku] ?? "").trim()
        : "";
      const categoryVal = columnMap.category
        ? String(row[columnMap.category] ?? "").trim()
        : "";
      const unitVal = columnMap.unit
        ? String(row[columnMap.unit] ?? "").trim()
        : "";
      const priceVal = columnMap.price
        ? Math.max(0, Number(row[columnMap.price]) || 0)
        : 0;
      const stockVal = columnMap.stock
        ? Math.max(0, Math.floor(Number(row[columnMap.stock]) || 0))
        : 0;

      let finalSku = rawSku.toUpperCase();

      if (!finalSku) {
        // A2: ไม่ได้ระบุ SKU -> สร้างรหัสอัตโนมัติ
        finalSku = generateUniqueSku(usedSkus, seqRef);
        autoGeneratedCount += 1;
      } else if (usedSkus.has(finalSku)) {
        // A3: SKU ซ้ำกับที่มีอยู่ในระบบหรือซ้ำในไฟล์
        if (!duplicateMode) {
          duplicateFound.push(`${rawSku} (${nameVal})`);
          continue;
        }
        if (duplicateMode === "skip") {
          skippedCount += 1;
          continue;
        }
        // duplicateMode === "auto_new": แปลงเป็นรหัสและสินค้าใหม่อัตโนมัติ
        finalSku = generateUniqueSku(usedSkus, seqRef);
        autoGeneratedCount += 1;
      } else {
        usedSkus.add(finalSku);
      }

      rowsToInsert.push({
        sku: finalSku,
        name: nameVal,
        category: categoryVal || "ทั่วไป",
        unit: unitVal || "ชิ้น",
        price: priceVal,
        stock: stockVal,
        updated_at: new Date().toISOString(),
      });
    }

    if (!duplicateMode && duplicateFound.length > 0) {
      setImportErrorMsg(
        `พบ SKU ซ้ำกับในระบบ/ในไฟล์จำนวน ${duplicateFound.length} รายการ เช่น ${duplicateFound
          .slice(0, 4)
          .join(", ")} — กรุณาเลือกวิธีจัดการด้านล่าง ("แปลงเป็นรหัส SKU และสินค้าใหม่อัตโนมัติ" หรือ "ข้ามรายการที่ SKU ซ้ำ")`
      );
      return;
    }

    if (rowsToInsert.length === 0) {
      setImportErrorMsg("ไม่มีรายการสินค้าใหม่สำหรับนำเข้า");
      return;
    }

    setIsImporting(true);
    try {
      if (!isSupabaseConfigured) {
        const localAdded: Product[] = rowsToInsert.map((r, idx) => ({
          id: `imp-${Date.now()}-${idx}`,
          sku: r.sku,
          name: r.name,
          category: r.category,
          unit: r.unit,
          price: r.price,
          stock: r.stock,
        }));
        setProducts((prev) => [...localAdded, ...prev]);
        setImportRows(null);
        showToast(`นำเข้าสินค้าใหม่สำเร็จ ${localAdded.length} รายการ`);
        return;
      }

      const { data, error } = await supabase
        .from("products")
        .insert(rowsToInsert)
        .select("id, sku, stock");

      if (error || !data || data.length === 0) {
        throw new Error(
          error?.message ||
            "บันทึกไม่สำเร็จ กรุณาล็อกอินด้วยบัญชี Admin จริงในระบบ"
        );
      }

      // บันทึกประวัติสต็อกตั้งต้นสำหรับรายการที่สต็อก > 0
      const logRows = data
        .filter((item) => Number(item.stock) > 0)
        .map((item) => ({
          product_id: item.id,
          change_amount: Number(item.stock),
          balance_after: Number(item.stock),
          action_type: "restock",
          reference_id: item.sku,
          actor_id: currentUser?.id || null,
        }));

      if (logRows.length > 0) {
        await supabase.from("stock_logs").insert(logRows);
      }

      await refreshProducts();
      setImportRows(null);

      const extraInfo: string[] = [];
      if (autoGeneratedCount > 0) {
        extraInfo.push(`สร้างรหัส SKU ใหม่อัตโนมัติ ${autoGeneratedCount} รายการ`);
      }
      if (skippedCount > 0) {
        extraInfo.push(`ข้ามรายการซ้ำ ${skippedCount} รายการ`);
      }
      showToast(
        `นำเข้าสินค้าสำเร็จ ${data.length} รายการ${
          extraInfo.length > 0 ? ` (${extraInfo.join(", ")})` : ""
        }`
      );
    } catch (err) {
      setImportErrorMsg(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการนำเข้า Excel"
      );
    } finally {
      setIsImporting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedProducts = products.filter((p) => selectedIds.includes(p.id));

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center space-x-2 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm print:hidden ${
            toast.isError
              ? "bg-rose-950 text-rose-100 border-rose-700"
              : "bg-slate-900 text-white border-slate-700"
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* แถบเครื่องมือด้านบน */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-emerald-600 text-white rounded-xl">
              <TableProperties className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg text-slate-900">
                จัดการคลังสินค้า (Live Spreadsheet)
              </h1>
              <p className="text-xs text-slate-500">
                ทั้งหมด {products.length.toLocaleString()} รายการ • แสดงหน้า{" "}
                {safePage}/{totalPages}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setQrModalProducts(
                  selectedProducts.length > 0
                    ? selectedProducts
                    : paginatedProducts.slice(0, 12)
                )
              }
              className="hidden lg:inline-flex items-center space-x-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 px-3.5 py-2 rounded-xl text-xs font-bold transition"
            >
              <QrCode className="h-4 w-4" />
              <span>
                พิมพ์ QR{" "}
                {selectedProducts.length > 0
                  ? `(${selectedProducts.length})`
                  : ""}
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleSelectImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-xl text-xs font-semibold transition"
            >
              <Upload className="h-4 w-4" />
              <span>นำเข้า Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-xl text-xs font-semibold transition"
            >
              <Download className="h-4 w-4" />
              <span>ส่งออก Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddOpen((prev) => !prev)}
              className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มสินค้า</span>
            </button>
          </div>
        </div>

        {/* ฟอร์มเพิ่มสินค้าใหม่ (รองรับไม่ใส่ SKU เพื่อสร้างอัตโนมัติ) */}
        {isAddOpen && (
          <form
            onSubmit={(e) => void handleCreateProduct(e)}
            className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs"
          >
            <input
              type="text"
              placeholder="รหัส SKU (ว่าง=สร้างอัตโนมัติ)"
              value={newSku}
              onChange={(e) => setNewSku(e.target.value)}
              className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              required
              placeholder="ชื่อสินค้า *"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="sm:col-span-2 px-2.5 py-2 bg-white border border-slate-300 rounded-lg"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="หมวดหมู่"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-2/3 px-2.5 py-2 bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="หน่วย"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="w-1/3 px-2 py-2 bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                placeholder="ราคา"
                value={newPrice || ""}
                onChange={(e) => setNewPrice(Number(e.target.value))}
                className="w-1/2 px-2 py-2 bg-white border border-slate-300 rounded-lg text-right"
              />
              <input
                type="number"
                min={0}
                placeholder="สต็อก"
                value={newStock || ""}
                onChange={(e) => setNewStock(Number(e.target.value))}
                className="w-1/2 px-2 py-2 bg-white border border-slate-300 rounded-lg text-right"
              />
            </div>
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-lg"
            >
              บันทึกสินค้า
            </button>
          </form>
        )}

        {/* ช่องค้นหาและตัวกรองสถานะ */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-grow">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="ค้นหารหัส SKU ชื่อสินค้า หรือหมวดหมู่..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: "ทั้งหมด" },
                { id: "low", label: "ใกล้หมด (≤ 15)" },
                { id: "out", label: "สินค้าหมด (0)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStockFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  stockFilter === tab.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ตารางแก้ไขข้อมูลสินค้าแบบ Live Spreadsheet */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-3 w-8">
                  <FileSpreadsheet className="h-4 w-4 text-slate-400" />
                </th>
                <th className="py-3 px-3 font-semibold">รหัส SKU</th>
                <th className="py-3 px-3 font-semibold min-w-[200px]">
                  ชื่อสินค้า
                </th>
                <th className="py-3 px-3 font-semibold">หมวดหมู่</th>
                <th className="py-3 px-3 font-semibold w-24">หน่วย</th>
                <th className="py-3 px-3 font-semibold w-28 text-right">
                  ราคา (บาท)
                </th>
                <th className="py-3 px-3 font-semibold w-24 text-right">
                  คงเหลือ
                </th>
                <th className="py-3 px-3 font-semibold text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => toggleSelect(p.id)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                  </td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-700">
                    {p.sku}
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      defaultValue={p.name}
                      onBlur={(e) =>
                        void handleCellBlur(p, "name", e.target.value)
                      }
                      className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-500 rounded font-medium text-slate-900"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      defaultValue={p.category}
                      onBlur={(e) =>
                        void handleCellBlur(p, "category", e.target.value)
                      }
                      className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-500 rounded text-slate-600"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      defaultValue={p.unit}
                      onBlur={(e) =>
                        void handleCellBlur(p, "unit", e.target.value)
                      }
                      className="w-full px-2 py-1 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-500 rounded text-slate-600"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min={0}
                      defaultValue={p.price}
                      onBlur={(e) =>
                        void handleCellBlur(p, "price", e.target.value)
                      }
                      className="w-full px-2 py-1 text-right bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-500 rounded font-bold text-emerald-700"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min={0}
                      defaultValue={p.stock}
                      onBlur={(e) =>
                        void handleCellBlur(p, "stock", e.target.value)
                      }
                      className={`w-full px-2 py-1 text-right bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-emerald-500 rounded font-bold ${
                        p.stock <= 0
                          ? "text-rose-600"
                          : p.stock <= 15
                          ? "text-amber-600"
                          : "text-slate-900"
                      }`}
                    />
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => setQrModalProducts([p])}
                      title="พิมพ์ QR Code"
                      className="hidden lg:inline-flex p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition"
                    >
                      <QrCode className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p)}
                      title="ลบสินค้า"
                      className="inline-flex p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* แถบเปลี่ยนหน้า (Pagination) */}
        {totalPages > 1 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              แสดง {(safePage - 1) * ITEMS_PER_PAGE + 1}–
              {Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length)} จาก{" "}
              {filteredProducts.length.toLocaleString()} รายการ
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>ก่อนหน้า</span>
              </button>
              <span className="font-bold text-slate-700">
                หน้า {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold disabled:opacity-40"
              >
                <span>ถัดไป</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal จับคู่คอลัมน์ก่อนนำเข้าไฟล์ Excel/CSV */}
      {importRows && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center space-x-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    จับคู่คอลัมน์จากไฟล์ ({importRows.length} แถว)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    พบรายการที่มีชื่อสินค้า {importPreviewAnalysis.validRowCount} รายการ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportRows(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* ตารางจับคู่คอลัมน์ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  {
                    key: "sku",
                    label: "รหัสสินค้า / SKU (เว้นว่าง = สร้างอัตโนมัติ)",
                  },
                  { key: "name", label: "ชื่อสินค้า *" },
                  { key: "category", label: "หมวดหมู่" },
                  { key: "unit", label: "หน่วยนับ" },
                  { key: "price", label: "ราคาขาย" },
                  { key: "stock", label: "จำนวนสต็อกคงเหลือ" },
                ] as { key: keyof ColumnMapping; label: string }[]
              ).map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <label className="font-semibold text-slate-700 block">
                    {label}
                  </label>
                  <select
                    value={columnMap[key]}
                    onChange={(e) => {
                      setImportErrorMsg(null);
                      setColumnMap((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }));
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-slate-50 text-slate-900 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">
                      {key === "sku"
                        ? "-- สร้างรหัส SKU อัตโนมัติ (AGR-xxxx) --"
                        : "-- ไม่ระบุ (ใช้ค่าเริ่มต้น) --"}
                    </option>
                    {importHeaders.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {/* ตัวอย่างข้อมูล 3 แถวแรกจากไฟล์ */}
            <div className="border border-slate-200 rounded-xl overflow-hidden text-[11px]">
              <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 font-semibold text-slate-600">
                ตัวอย่างข้อมูล 3 แถวแรกตามคอลัมน์ที่เลือก
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600">
                      <th className="p-2">SKU</th>
                      <th className="p-2">ชื่อสินค้า</th>
                      <th className="p-2">หมวดหมู่</th>
                      <th className="p-2">หน่วย</th>
                      <th className="p-2 text-right">ราคา</th>
                      <th className="p-2 text-right">สต็อก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importRows.slice(0, 3).map((r, i) => (
                      <tr key={i}>
                        <td className="p-2 font-mono text-slate-700">
                          {(columnMap.sku && String(r[columnMap.sku] || "")) || (
                            <span className="text-emerald-600 italic">
                              (อัตโนมัติ)
                            </span>
                          )}
                        </td>
                        <td className="p-2 font-medium text-slate-900">
                          {columnMap.name ? String(r[columnMap.name] || "-") : "-"}
                        </td>
                        <td className="p-2 text-slate-600">
                          {columnMap.category
                            ? String(r[columnMap.category] || "ทั่วไป")
                            : "ทั่วไป"}
                        </td>
                        <td className="p-2 text-slate-600">
                          {columnMap.unit
                            ? String(r[columnMap.unit] || "ชิ้น")
                            : "ชิ้น"}
                        </td>
                        <td className="p-2 text-right">
                          {columnMap.price ? Number(r[columnMap.price] || 0) : 0}
                        </td>
                        <td className="p-2 text-right">
                          {columnMap.stock ? Number(r[columnMap.stock] || 0) : 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* การจัดการกรณีพบ SKU ซ้ำในระบบหรือในไฟล์ */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              {/* แถวบน: แถบแจ้งเตือน */}
              {importPreviewAnalysis.duplicateSkus.length > 0 ? (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 flex items-start space-x-2.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      แจ้งเตือน พบ SKU ซ้ำกับในระบบ / ในไฟล์{" "}
                      {importPreviewAnalysis.duplicateSkus.length} รายการ
                    </p>
                    <p className="text-[11px] text-rose-700">
                      ตัวอย่างรหัสที่ซ้ำ{" "}
                      {importPreviewAnalysis.duplicateSkus
                        .slice(0, 5)
                        .join(", ")}
                      {importPreviewAnalysis.duplicateSkus.length > 5
                        ? " ..."
                        : ""}{" "}
                      — กรุณาเลือกวิธีจัดการด้านล่าง
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-900 flex items-center space-x-2">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    แจ้งเตือน: ระบบไม่อนุญาตให้ทับข้อมูลเดิม
                    หากพบ SKU ซ้ำกับในระบบ / ในไฟล์ ให้เลือกวิธีจัดการด้านล่าง
                  </span>
                </div>
              )}

              {/* แถวล่าง: ตัวเลือก 2 ตัว (แปลง กับ ข้าม) */}
              <div className="space-y-1.5">
                <span className="font-bold text-slate-800 block">
                  การจัดการเมื่อพบ SKU ซ้ำกับในระบบ / ในไฟล์:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-start space-x-2 p-2.5 rounded-lg border cursor-pointer transition ${
                      duplicateMode === "auto_new"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold"
                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="duplicateMode"
                      checked={duplicateMode === "auto_new"}
                      onChange={() => {
                        setDuplicateMode("auto_new");
                        setImportErrorMsg(null);
                      }}
                      className="mt-0.5"
                    />
                    <span>แปลงเป็นรหัส SKU และสินค้าใหม่อัตโนมัติ</span>
                  </label>

                  <label
                    className={`flex items-start space-x-2 p-2.5 rounded-lg border cursor-pointer transition ${
                      duplicateMode === "skip"
                        ? "bg-amber-50 border-amber-400 text-amber-900 font-semibold"
                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="duplicateMode"
                      checked={duplicateMode === "skip"}
                      onChange={() => {
                        setDuplicateMode("skip");
                        setImportErrorMsg(null);
                      }}
                      className="mt-0.5"
                    />
                    <span>ข้ามรายการที่ SKU ซ้ำ</span>
                  </label>
                </div>
              </div>
            </div>

            {importErrorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-800 flex items-start space-x-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{importErrorMsg}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setImportRows(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmImport()}
                disabled={isImporting}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white"
              >
                {isImporting ? "กำลังนำเข้าข้อมูล..." : "ยืนยันนำเข้าข้อมูล"}
              </button>
            </div>
          </div>
        </div>
      )}

      <QrStickerModal
        isOpen={qrModalProducts !== null}
        onClose={() => setQrModalProducts(null)}
        products={qrModalProducts || []}
      />
    </div>
  );
}