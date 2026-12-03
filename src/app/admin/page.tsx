"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Lock, Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function AdminRedirectPage() {
  const { role } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (role === "advance") {
      router.replace("/system");
    }
  }, [role, router]);

  if (role === "advance") {
    return (
      <div className="py-16 text-center text-sm text-slate-500 flex items-center justify-center space-x-2">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
        <span>กำลังย้ายไปยังหน้าตั้งค่าระบบและจัดการสิทธิ์...</span>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3 shadow-sm">
      <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
        <Lock className="h-6 w-6" />
      </div>
      <h1 className="text-lg font-bold text-slate-900">
        จำกัดสิทธิ์เฉพาะผู้ดูแลระบบขั้นสูง (Advance)
      </h1>
      <p className="text-sm text-slate-500">
        หน้าจัดการสิทธิ์ถูกรวมไว้ในเมนู &quot;ตั้งค่าระบบ&quot; สำหรับบัญชี Advance เท่านั้น
      </p>
    </div>
  );
}