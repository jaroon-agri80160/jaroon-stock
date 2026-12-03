import type { Metadata } from "next";
import { Sarabun } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sarabun",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ห้างหุ้นส่วนจำกัด จรูญการเกษตร | ระบบคลังสินค้าและจุดขาย (POS)",
  description:
    "ระบบจัดการคลังสินค้า ตรวจสอบสต็อก และจุดขายหน้าร้าน ห้างหุ้นส่วนจำกัด จรูญการเกษตร",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={sarabun.variable}>
      <body
        className={`${sarabun.className} min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased`}
      >
        <AppProvider>
          <Navbar />
          <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </main>
          <Footer />
        </AppProvider>
      </body>
    </html>
  );
}