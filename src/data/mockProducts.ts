import { Product } from "@/types";

export const INITIAL_PRODUCTS: Product[] = [
  { id: "1", sku: "AGR-001", name: "ปุ๋ยเคมี สูตร 15-15-15 (กระสอบ 50 กก.)", category: "ปุ๋ย", unit: "กระสอบ", price: 1150, stock: 120 },
  { id: "2", sku: "AGR-002", name: "ปุ๋ยยูเรีย 46-0-0 (กระสอบ 50 กก.)", category: "ปุ๋ย", unit: "กระสอบ", price: 980, stock: 85 },
  { id: "3", sku: "AGR-003", name: "ปุ๋ยอินทรีย์อัดเม็ด สูตรบำรุงดิน (25 กก.)", category: "ปุ๋ย", unit: "กระสอบ", price: 320, stock: 60 },
  { id: "4", sku: "AGR-004", name: "ไกลโฟเสต 48% ยาฆ่าหญ้า (ขนาด 4 ลิตร)", category: "เคมีเกษตร", unit: "แกลลอน", price: 420, stock: 45 },
  { id: "5", sku: "AGR-005", name: "กลูโฟซิเนต-แอมโมเนียม 15% (ขนาด 4 ลิตร)", category: "เคมีเกษตร", unit: "แกลลอน", price: 540, stock: 38 },
  { id: "6", sku: "AGR-006", name: "สารจับใบสูตรเข้มข้น (ขนาด 1 ลิตร)", category: "เคมีเกษตร", unit: "ขวด", price: 180, stock: 200 },
  { id: "7", sku: "AGR-007", name: "เมล็ดพันธุ์ข้าวโพดเลี้ยงสัตว์ (ถุง 10 กก.)", category: "เมล็ดพันธุ์", unit: "ถุง", price: 1350, stock: 30 },
  { id: "8", sku: "AGR-008", name: "ถังพ่นยาแบตเตอรี่ 16 ลิตร พร้อมหัวฉีด", category: "อุปกรณ์", unit: "เครื่อง", price: 1290, stock: 12 },
];