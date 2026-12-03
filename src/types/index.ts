export type UserRole = "general" | "user" | "admin" | "advance";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  stock: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItemRecord {
  id: string;
  product_id?: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface OrderRecord {
  id: string;
  bill_no: string;
  order_type: "pos" | "online";
  total_amount: number;
  received_amount: number;
  change_amount: number;
  payment_method: string;
  status: string;
  created_at: string;
  customer_name?: string | null;
  orderer_name?: string | null;
  shipping_fee?: number | null;
  discount_amount?: number | null;
  cashier_name?: string | null;
  void_reason?: string | null;
  voided_at?: string | null;
  order_items?: OrderItemRecord[];
}