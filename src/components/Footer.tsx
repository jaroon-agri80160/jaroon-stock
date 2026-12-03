import React from "react";
import { MapPin, Building2 } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          {/* ฝั่งซ้าย: ชื่อห้างหุ้นส่วน ชื่อภาษาอังกฤษ และที่อยู่ */}
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-white">
              <Building2 className="h-4 w-4 text-emerald-500 shrink-0" />
              <h3 className="font-bold text-sm sm:text-base leading-snug">
                ห้างหุ้นส่วนจำกัด จรูญการเกษตร
              </h3>
            </div>
            <div className="flex items-start space-x-2 text-xs text-slate-400 pt-0.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                384, 241/1 หมู่ที่ 1 ตำบลนบพิตำ อำเภอนบพิตำ จังหวัดนครศรีธรรมราช 80160
              </span>
            </div>
          </div>

          {/* ฝั่งขวา: ข้อมูลระบบและลิขสิทธิ์ */}
          <div className="md:text-right space-y-1 text-xs text-slate-400 border-t md:border-t-0 border-slate-800 pt-3 md:pt-0 shrink-0">
            <p className="text-slate-300 font-medium">
              ระบบจัดการคลังสินค้า
            </p>
            <p className="text-[11px] text-slate-500">
              &copy; {new Date().getFullYear()} ห้างหุ้นส่วนจำกัด จรูญการเกษตร. สงวนลิขสิทธิ์.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}