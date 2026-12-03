"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Settings,
  Database,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShoppingBag,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Search,
  Users,
  Loader2,
} from "lucide-react";
import { useApp, UserRole } from "@/context/AppContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { UserProfile } from "@/types";

export default function SystemSettingsPage() {
  const {
    role,
    currentUser,
    isOnlineOrderEnabled,
    setIsOnlineOrderEnabled,
    isPriceVisible,
    setIsPriceVisible,
    isDbConnected,
    isEnvLoaded,
    dbError,
    refreshProducts,
  } = useApp();

  const [pingMs, setPingMs] = useState<number | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [isSavingSwitch, setIsSavingSwitch] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  // State สำหรับจัดการสิทธิ์ผู้ใช้งาน (เฉพาะ Advance ภายในหน้าตั้งค่าระบบ)
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const showNotice = (text: string, isError = false) => {
    setNotice({ text, isError });
    setTimeout(() => setNotice(null), 3000);
  };

  const runDbPing = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setIsPinging(true);
    const start = performance.now();
    await refreshProducts();
    const elapsed = Math.round(performance.now() - start);
    setPingMs(elapsed);
    setIsPinging(false);
  }, [refreshProducts]);

  const fetchUsers = useCallback(async () => {
    if (!isSupabaseConfigured || role !== "advance") return;
    setIsLoadingUsers(true);
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      showNotice(`ดึงรายชื่อผู้ใช้งานไม่สำเร็จ: ${error.message}`, true);
    } else if (data) {
      setUsers(
        data.map((u) => ({
          id: u.id,
          email: u.email,
          full_name: u.full_name || u.email,
          role: u.role as UserRole,
          created_at: u.created_at,
        }))
      );
    }
    setIsLoadingUsers(false);
  }, [role]);

  useEffect(() => {
    if (role === "admin" || role === "advance") {
      void runDbPing();
    }
    if (role === "advance") {
      void fetchUsers();
    }
  }, [role, runDbPing, fetchUsers]);

  // ล็อกสิทธิ์: เฉพาะ admin และ advance เท่านั้น
  if (role !== "admin" && role !== "advance") {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ
        </h1>
        <p className="text-sm text-slate-500">
          กรุณาเข้าสู่ระบบด้วยบัญชี Admin หรือ Advance เพื่อเข้าใช้งานหน้าตั้งค่าระบบ
        </p>
      </div>
    );
  }

  const handleToggleOnlineOrder = async () => {
    if (isSavingSwitch) return;
    setIsSavingSwitch(true);
    const nextVal = !isOnlineOrderEnabled;
    const res = await setIsOnlineOrderEnabled(nextVal);
    setIsSavingSwitch(false);

    if (!res.ok) {
      showNotice(res.error || "บันทึกไม่สำเร็จ", true);
    } else {
      showNotice(
        nextVal
          ? "เปิดระบบสั่งซื้อออนไลน์เรียบร้อยแล้ว"
          : "ปิดระบบสั่งซื้อออนไลน์เรียบร้อยแล้ว"
      );
    }
  };

  const handleTogglePriceVisible = async () => {
    if (isSavingSwitch) return;
    setIsSavingSwitch(true);
    const nextVal = !isPriceVisible;
    const res = await setIsPriceVisible(nextVal);
    setIsSavingSwitch(false);

    if (!res.ok) {
      showNotice(res.error || "บันทึกไม่สำเร็จ", true);
    } else {
      showNotice(
        nextVal
          ? "เปิดแสดงราคาสินค้าหน้าร้านแล้ว"
          : "ซ่อนราคาสินค้าหน้าร้านแล้ว"
      );
    }
  };

  const handleRoleChange = async (targetUserId: string, newRole: UserRole) => {
    // แก้ Bug 6: ป้องกัน Advance ลดสิทธิ์บัญชีตัวเอง
    if (targetUserId === currentUser?.id) {
      showNotice("ไม่สามารถเปลี่ยนระดับสิทธิ์ของบัญชีที่กำลังใช้งานอยู่ได้", true);
      return;
    }

    setUpdatingUserId(targetUserId);
    const { error } = await supabase
      .from("profiles")
      .update({ role: newRole })
      .eq("id", targetUserId);

    setUpdatingUserId(null);

    if (error) {
      showNotice(`อัปเดตสิทธิ์ไม่สำเร็จ: ${error.message}`, true);
      return;
    }

    setUsers((prev) =>
      prev.map((u) => (u.id === targetUserId ? { ...u, role: newRole } : u))
    );
    showNotice(`อัปเดตสิทธิ์เป็น ${newRole.toUpperCase()} เรียบร้อยแล้ว`);
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.toLowerCase();
    const matchesSearch =
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q);
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {notice && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center space-x-2 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm ${
            notice.isError
              ? "bg-rose-950 text-rose-100 border-rose-700"
              : "bg-slate-900 text-white border-slate-700"
          }`}
        >
          {notice.isError ? (
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* หัวข้อหน้าตั้งค่าระบบ */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-slate-900 text-emerald-400 rounded-xl">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              ตั้งค่าระบบและตรวจสอบการเชื่อมต่อ
            </h1>
            <p className="text-xs text-slate-500">
              ระดับสิทธิ์ปัจจุบัน {" "}
              <span className="font-bold uppercase text-emerald-700">
                {role}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* ส่วนที่ 1: แสดงสถานะการเชื่อมต่อ Database (แสดงเหมือนกันทั้ง Admin และ Advance) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <Database className="h-5 w-5 text-emerald-600" />
            <h2 className="font-bold text-base text-slate-900">
              สถานะการเชื่อมต่อฐานข้อมูล (Supabase Database)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void runDbPing()}
            disabled={isPinging}
            className="inline-flex items-center space-x-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg transition"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isPinging ? "animate-spin" : ""}`}
            />
            <span>ทดสอบการเชื่อมต่อ</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block mb-1">Environment Config</span>
            <span className="font-bold text-slate-900 flex items-center space-x-1.5">
              {isEnvLoaded ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>โหลดค่า URL & Key ครบ</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-rose-600" />
                  <span>ไม่พบค่าเชื่อมต่อ .env</span>
                </>
              )}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block mb-1">สถานะฐานข้อมูล</span>
            <span className="font-bold text-slate-900 flex items-center space-x-1.5">
              {isDbConnected ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-emerald-700">เชื่อมต่อปกติ (Online)</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 text-rose-600" />
                  <span className="text-rose-700">ขาดการเชื่อมต่อ</span>
                </>
              )}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block mb-1">ความเร็วตอบสนอง (Ping)</span>
            <span className="font-bold text-slate-900">
              {pingMs !== null ? `${pingMs} ms` : "-"}
            </span>
          </div>
        </div>

        {dbError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl">
            รายละเอียดข้อผิดพลาด: {dbError}
          </p>
        )}
      </div>

      {/* ส่วนที่ 2 (เฉพาะ Admin): สวิตช์ควบคุมหน้าร้าน */}
      {role === "admin" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-base text-slate-900">
            ควบคุมการแสดงผลและระบบสั่งซื้อหน้าร้าน
          </h2>

          <div className="divide-y divide-slate-100">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-start space-x-3">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg mt-0.5">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">
                    เปิด-ปิดระบบสั่งซื้อออนไลน์
                  </h3>
                  <p className="text-xs text-slate-500">
                    อนุญาตให้ลูกค้าสมาชิก (User) หยิบสินค้าใส่ตะกร้าและส่งคำสั่งซื้อออนไลน์
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isOnlineOrderEnabled}
                disabled={isSavingSwitch}
                onClick={() => void handleToggleOnlineOrder()}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  isOnlineOrderEnabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200 ${
                    isOnlineOrderEnabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-start space-x-3">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-lg mt-0.5">
                  {isPriceVisible ? (
                    <Eye className="h-5 w-5" />
                  ) : (
                    <EyeOff className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">
                    เปิด-ปิดการแสดงราคาสินค้าหน้าร้าน
                  </h3>
                  <p className="text-xs text-slate-500">
                    หากปิดไว้ บุคคลทั่วไปและสมาชิกจะเห็นข้อความ &quot;สอบถามราคาหน้าร้าน&quot; แทนตัวเลขราคา
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isPriceVisible}
                disabled={isSavingSwitch}
                onClick={() => void handleTogglePriceVisible()}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  isPriceVisible ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200 ${
                    isPriceVisible ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ส่วนที่ 3 (เฉพาะ Advance): จัดการสิทธิ์บัญชีผู้ใช้งานในระบบ (ย้ายมาจากแถบนำทาง) */}
      {role === "advance" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-base text-slate-900">
                  จัดการสิทธิ์ผู้ใช้งานในระบบ (User Role Management)
                </h2>
                <p className="text-xs text-slate-500">
                  กำหนดระดับสิทธิ์ของบัญชีสมาชิกแต่ละราย (User / Admin / Advance)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchUsers()}
              disabled={isLoadingUsers}
              className="inline-flex items-center space-x-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingUsers ? "animate-spin" : ""}`}
              />
              <span>รีเฟรชรายชื่อ</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-grow">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ค้นหาชื่อหรืออีเมลผู้ใช้งาน..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: "all", label: "ทั้งหมด" },
                  { id: "user", label: "User" },
                  { id: "admin", label: "Admin" },
                  { id: "advance", label: "Advance" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    roleFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {isLoadingUsers ? (
            <div className="py-10 text-center text-slate-500 text-xs flex items-center justify-center space-x-2">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>กำลังโหลดรายชื่อผู้ใช้งาน...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-10 text-center text-slate-500 text-xs space-y-2">
              <Users className="h-8 w-8 text-slate-300 mx-auto" />
              <p>ไม่พบบัญชีผู้ใช้งานตามเงื่อนไขที่เลือก</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">ชื่อผู้ใช้งาน / อีเมล</th>
                    <th className="py-3 px-4 font-semibold">สิทธิ์ปัจจุบัน</th>
                    <th className="py-3 px-4 font-semibold text-right">
                      เปลี่ยนระดับสิทธิ์
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 flex items-center gap-2">
                            <span>{u.full_name}</span>
                            {isSelf && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                บัญชีของคุณ (ล็อกสิทธิ์)
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500">{u.email}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block text-[11px] uppercase font-bold px-2.5 py-0.5 rounded-full ${
                              u.role === "advance"
                                ? "bg-purple-100 text-purple-800"
                                : u.role === "admin"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <select
                            aria-label={`เปลี่ยนสิทธิ์ของ ${u.email}`}
                            disabled={isSelf || updatingUserId === u.id}
                            value={u.role}
                            onChange={(e) =>
                              void handleRoleChange(
                                u.id,
                                e.target.value as UserRole
                              )
                            }
                            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-500"
                          >
                            <option value="user">User (ลูกค้าสมาชิก)</option>
                            <option value="admin">Admin (ผู้ดูแลหน้าร้าน)</option>
                            <option value="advance">
                              Advance (ผู้ดูแลระบบขั้นสูง)
                            </option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}