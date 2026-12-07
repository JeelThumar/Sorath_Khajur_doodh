export interface Product {
  id: string;
  name: string;
  price: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface AuthSession {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface SaleEntry {
  id: string;
  orderId?: string;
  product: string;
  price: number;
  quantity: number;
  total: number;
  isFree?: boolean;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  userName: string;
  createdAt: string; // ISO string
}

export type DashboardFilter =
  | "today"
  | "yesterday"
  | "last7"
  | "thisMonth"
  | "all"
  | "custom";

export interface ChartDatum {
  label: string;
  value: number;
  subLabel?: string;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  userName: string;
  createdAt: string; // ISO string
}
