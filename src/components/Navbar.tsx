"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShoppingCart,
  Menu,
  X,
  TableProperties,
  Store,
  LogIn,
  LogOut,
  UserCircle2,
  ScanBarcode,
  History,
  Settings,
  ChevronRight,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import AuthModal from "@/components/AuthModal";

const DESKTOP_LINK_THEMES: Record<string, { active: string; inactive: string }> =
  {
    "/": {
      active:
        "bg-emerald-600/25 text-emerald-300 border-emerald-500/50 font-semibold shadow-xs",
      inactive:
        "bg-emerald-500/10 text-emerald-200 border-emerald-500/20 hover:bg-emerald-500/20 hover:text-white font-semibold",
    },
    "/pos": {
      active:
        "bg-blue-600/25 text-blue-300 border-blue-500/50 font-semibold shadow-xs",
      inactive:
        "bg-blue-500/10 text-blue-200 border-blue-500/20 hover:bg-blue-500/20 hover:text-white font-semibold",
    },
    "/stock": {
      active:
        "bg-amber-600/25 text-amber-300 border-amber-500/50 font-semibold shadow-xs",
      inactive:
        "bg-amber-500/10 text-amber-200 border-amber-500/20 hover:bg-amber-500/20 hover:text-white font-semibold",
    },
    "/history": {
      active:
        "bg-purple-600/25 text-purple-300 border-purple-500/50 font-semibold shadow-xs",
      inactive:
        "bg-purple-500/10 text-purple-200 border-purple-500/20 hover:bg-purple-500/20 hover:text-white font-semibold",
    },
    "/system": {
      active:
        "bg-indigo-600/25 text-indigo-300 border-indigo-500/50 font-semibold shadow-xs",
      inactive:
        "bg-indigo-500/10 text-indigo-200 border-indigo-500/20 hover:bg-indigo-500/20 hover:text-white font-semibold",
    },
  };

const DRAWER_LINK_THEMES: Record<string, { active: string; inactive: string }> =
  {
    "/": {
      active:
        "bg-emerald-600/25 text-emerald-300 border-emerald-500/50 font-semibold",
      inactive:
        "bg-emerald-500/10 text-emerald-200 border-emerald-500/20 hover:bg-emerald-500/20 hover:text-white",
    },
    "/cart": {
      active:
        "bg-orange-600/25 text-orange-300 border-orange-500/50 font-semibold",
      inactive:
        "bg-orange-500/10 text-orange-200 border-orange-500/20 hover:bg-orange-500/20 hover:text-white",
    },
    "/pos": {
      active: "bg-blue-600/25 text-blue-300 border-blue-500/50 font-semibold",
      inactive:
        "bg-blue-500/10 text-blue-200 border-blue-500/20 hover:bg-blue-500/20 hover:text-white",
    },
    "/stock": {
      active:
        "bg-amber-600/25 text-amber-300 border-amber-500/50 font-semibold",
      inactive:
        "bg-amber-500/10 text-amber-200 border-amber-500/20 hover:bg-amber-500/20 hover:text-white",
    },
    "/history": {
      active:
        "bg-purple-600/25 text-purple-300 border-purple-500/50 font-semibold",
      inactive:
        "bg-purple-500/10 text-purple-200 border-purple-500/20 hover:bg-purple-500/20 hover:text-white",
    },
    "/system": {
      active:
        "bg-indigo-600/25 text-indigo-300 border-indigo-500/50 font-semibold",
      inactive:
        "bg-indigo-500/10 text-indigo-200 border-indigo-500/20 hover:bg-indigo-500/20 hover:text-white",
    },
  };

export default function Navbar() {
  const pathname = usePathname();
  const {
    role,
    currentUser,
    signOut,
    isOnlineOrderEnabled,
    totalCartItems,
  } = useApp();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  useEffect(() => {
    setIsDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsDrawerOpen(false);
    };

    if (isDrawerOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDrawerOpen]);

  const isAdmin = role === "admin";
  const isAdvance = role === "advance";
  const canShowCart = isOnlineOrderEnabled && role === "user";

  const getDesktopLinkClass = (href: string) => {
    const isActive = pathname === href;
    const theme = DESKTOP_LINK_THEMES[href] || {
      active:
        "bg-emerald-600/25 text-emerald-300 border-emerald-500/50 font-semibold shadow-xs",
      inactive:
        "bg-slate-800/60 text-slate-200 border-slate-700/60 hover:bg-slate-800 hover:text-white font-semibold",
    };

    return `flex items-center space-x-1.5 text-xs px-3 py-2 rounded-lg border transition-colors whitespace-nowrap ${
      isActive ? theme.active : theme.inactive
    }`;
  };

  const getDrawerLinkClass = (href: string) => {
    const isActive = pathname === href;
    const theme = DRAWER_LINK_THEMES[href] || {
      active:
        "bg-emerald-600/20 text-emerald-300 border-emerald-500/40 font-semibold",
      inactive:
        "bg-slate-800/50 text-slate-200 border-slate-700/50 hover:bg-slate-800/80 hover:text-white",
    };

    return `flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium border transition-colors ${
      isActive ? theme.active : theme.inactive
    }`;
  };

  return (
    <>
      <header className="sticky top-0 z-40 shadow-md print:hidden">
        <nav className="bg-slate-900 text-white border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center h-16 gap-3">
              {/* โลโก้หลัก (/logo.png) */}
              <Link
                href="/"
                className="flex items-center space-x-2.5 min-w-0 shrink"
              >
                <div className="bg-white p-1.5 rounded-lg shrink-0 shadow-xs">
                  <img
                    src="/logo.png"
                    alt="โลโก้ ห้างหุ้นส่วนจำกัด จรูญการเกษตร"
                    className="h-7 w-7 sm:h-8 sm:w-8 object-contain"
                  />
                </div>
              </Link>

              {/* เมนูสำหรับหน้าจอ PC */}
              <div className="hidden lg:flex items-center space-x-1.5">
                <Link href="/" className={getDesktopLinkClass("/")}>
                  <Store className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>หน้าแรก</span>
                </Link>

                {isAdmin && (
                  <>
                    <Link href="/pos" className={getDesktopLinkClass("/pos")}>
                      <ScanBarcode className="h-4 w-4 shrink-0 text-blue-400" />
                      <span>จุดขายหน้าร้าน POS</span>
                    </Link>

                    <Link
                      href="/stock"
                      className={getDesktopLinkClass("/stock")}
                    >
                      <TableProperties className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>คลังสินค้า</span>
                    </Link>

                    <Link
                      href="/history"
                      className={getDesktopLinkClass("/history")}
                    >
                      <History className="h-4 w-4 shrink-0 text-purple-400" />
                      <span>ประวัติและรายงาน</span>
                    </Link>
                  </>
                )}

                {(isAdmin || isAdvance) && (
                  <Link
                    href="/system"
                    className={getDesktopLinkClass("/system")}
                  >
                    <Settings className="h-4 w-4 shrink-0 text-indigo-400" />
                    <span>ตั้งค่าระบบ</span>
                  </Link>
                )}

                {canShowCart && (
                  <Link
                    href="/cart"
                    className={`relative p-2 rounded-lg border transition-colors ml-1 ${
                      pathname === "/cart"
                        ? "bg-orange-600/25 text-orange-300 border-orange-500/50 shadow-xs"
                        : "bg-orange-500/10 hover:bg-orange-500/20 text-orange-200 hover:text-white border-orange-500/20"
                    }`}
                    aria-label="ตะกร้าสินค้า"
                  >
                    <ShoppingCart className="h-4 w-4 text-orange-400" />
                    {totalCartItems > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 bg-amber-500 text-slate-950 text-[10px] font-extrabold px-1.5 py-0.2 rounded-full">
                        {totalCartItems}
                      </span>
                    )}
                  </Link>
                )}

                {currentUser ? (
                  <div className="flex items-center space-x-2 pl-2.5 ml-1.5 border-l border-slate-700">
                    <div className="text-right max-w-[130px]">
                      <span className="text-xs font-semibold text-white block truncate">
                        {currentUser.full_name}
                      </span>
                      <span className="text-[10px] uppercase font-semibold px-1.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/70">
                        {role}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={signOut}
                      title="ออกจากระบบ"
                      className="flex items-center space-x-1 px-2.5 py-2 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 hover:text-rose-200 border border-rose-800/60 rounded-lg text-xs font-semibold transition-colors shadow-2xs"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>ออกจากระบบ</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAuthModalOpen(true)}
                    className="flex items-center space-x-1.5 bg-sky-600 hover:bg-sky-500 text-white px-3 py-2 rounded-lg text-xs font-semibold transition-colors ml-1.5 whitespace-nowrap shadow-xs"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>เข้าสู่ระบบ</span>
                  </button>
                )}
              </div>

              {/* ปุ่มควบคุมบนมือถือและแท็บเล็ต */}
              <div className="flex lg:hidden items-center space-x-2 shrink-0">
                {canShowCart && (
                  <Link
                    href="/cart"
                    className={`relative p-2 rounded-lg border transition-colors ${
                      pathname === "/cart"
                        ? "bg-orange-600/25 text-orange-300 border-orange-500/50"
                        : "bg-orange-500/10 hover:bg-orange-500/20 text-orange-200 border-orange-500/20"
                    }`}
                    aria-label="ตะกร้าสินค้า"
                  >
                    <ShoppingCart className="h-5 w-5 text-orange-400" />
                    {totalCartItems > 0 && (
                      <span className="absolute top-0.5 right-0.5 bg-amber-500 text-slate-950 text-[10px] font-extrabold px-1.5 py-0.2 rounded-full">
                        {totalCartItems}
                      </span>
                    )}
                  </Link>
                )}

                {!currentUser && (
                  <button
                    type="button"
                    onClick={() => setIsAuthModalOpen(true)}
                    className="p-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors"
                    aria-label="เข้าสู่ระบบ"
                  >
                    <UserCircle2 className="h-5 w-5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(true)}
                  aria-label="เปิดเมนูหลัก"
                  aria-expanded={isDrawerOpen}
                  className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-slate-800 active:scale-95 transition"
                >
                  <Menu className="h-6 w-6" />
                </button>
              </div>
            </div>
          </div>
        </nav>
      </header>

      {/* Slide-over Right Drawer สำหรับมือถือและแท็บเล็ต */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-300 ease-out print:hidden ${
          isDrawerOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-hidden={!isDrawerOpen}
      >
        <div
          onClick={() => setIsDrawerOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        />

        <aside
          className={`fixed top-0 right-0 bottom-0 w-[82%] max-w-xs bg-slate-900 text-white border-l border-slate-800 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
            isDrawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="bg-white p-1 rounded-lg shrink-0">
                <img
                  src="/logo.png"
                  alt="โลโก้ หจก. จรูญการเกษตร"
                  className="h-6 w-6 object-contain"
                />
              </div>
              <span className="font-bold text-sm tracking-wide text-slate-100">
                เมนูนำทาง
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              aria-label="ปิดเมนูหลัก"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="p-4 border-b border-slate-800/80 bg-slate-950/40 shrink-0">
            {currentUser ? (
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-full bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                  <UserCircle2 className="h-6 w-6 text-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    {currentUser.full_name}
                  </p>
                  <div className="flex items-center space-x-2 mt-0.5">
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-900/80 text-emerald-300 border border-emerald-700/70">
                      {role}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">
                      {currentUser.email}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-400">
                  เข้าสู่ระบบเพื่อสั่งซื้อสินค้าหรือจัดการคลัง
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    setIsAuthModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center space-x-2 bg-sky-600 hover:bg-sky-500 active:scale-[0.99] text-white py-2.5 px-4 rounded-xl text-sm font-semibold shadow-sm transition"
                >
                  <LogIn className="h-4 w-4" />
                  <span>เข้าสู่ระบบ / สมัครสมาชิก</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            <div className="space-y-1.5">
              <p className="px-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                เมนูหลัก
              </p>
              <Link
                href="/"
                onClick={() => setIsDrawerOpen(false)}
                className={getDrawerLinkClass("/")}
              >
                <span className="flex items-center space-x-3">
                  <Store className="h-4 w-4 text-emerald-400" />
                  <span>หน้าแรก</span>
                </span>
                <ChevronRight className="h-4 w-4 opacity-60" />
              </Link>

              {canShowCart && (
                <Link
                  href="/cart"
                  onClick={() => setIsDrawerOpen(false)}
                  className={getDrawerLinkClass("/cart")}
                >
                  <span className="flex items-center space-x-3">
                    <ShoppingCart className="h-4 w-4 text-orange-400" />
                    <span>ตะกร้าสินค้า</span>
                  </span>
                  {totalCartItems > 0 ? (
                    <span className="bg-amber-500 text-slate-950 text-xs font-extrabold px-2 py-0.5 rounded-full">
                      {totalCartItems}
                    </span>
                  ) : (
                    <ChevronRight className="h-4 w-4 opacity-60" />
                  )}
                </Link>
              )}
            </div>

            {(isAdmin || isAdvance) && (
              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                <p className="px-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  ระบบจัดการร้านและตั้งค่า
                </p>

                {isAdmin && (
                  <>
                    <Link
                      href="/pos"
                      onClick={() => setIsDrawerOpen(false)}
                      className={getDrawerLinkClass("/pos")}
                    >
                      <span className="flex items-center space-x-3">
                        <ScanBarcode className="h-4 w-4 text-blue-400" />
                        <span>จุดขายหน้าร้าน POS</span>
                      </span>
                      <ChevronRight className="h-4 w-4 opacity-60" />
                    </Link>

                    <Link
                      href="/stock"
                      onClick={() => setIsDrawerOpen(false)}
                      className={getDrawerLinkClass("/stock")}
                    >
                      <span className="flex items-center space-x-3">
                        <TableProperties className="h-4 w-4 text-amber-400" />
                        <span>คลังสินค้า</span>
                      </span>
                      <ChevronRight className="h-4 w-4 opacity-60" />
                    </Link>

                    <Link
                      href="/history"
                      onClick={() => setIsDrawerOpen(false)}
                      className={getDrawerLinkClass("/history")}
                    >
                      <span className="flex items-center space-x-3">
                        <History className="h-4 w-4 text-purple-400" />
                        <span>ประวัติและรายงาน</span>
                      </span>
                      <ChevronRight className="h-4 w-4 opacity-60" />
                    </Link>
                  </>
                )}

                <Link
                  href="/system"
                  onClick={() => setIsDrawerOpen(false)}
                  className={getDrawerLinkClass("/system")}
                >
                  <span className="flex items-center space-x-3">
                    <Settings className="h-4 w-4 text-indigo-400" />
                    <span>ตั้งค่าระบบ</span>
                  </span>
                  <ChevronRight className="h-4 w-4 opacity-60" />
                </Link>
              </div>
            )}
          </div>

          {currentUser && (
            <div className="p-4 border-t border-slate-800 bg-slate-950/40 shrink-0">
              <button
                type="button"
                onClick={() => {
                  signOut();
                  setIsDrawerOpen(false);
                }}
                className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/60 text-sm font-semibold transition"
              >
                <LogOut className="h-4 w-4" />
                <span>ออกจากระบบ</span>
              </button>
            </div>
          )}
        </aside>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}