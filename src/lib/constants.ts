import { Product, User } from "@/types";

export const PRODUCTS: Product[] = [
  {
    id: "white-chocolate-strawberry",
    name: "White Chocolate Strawberry",
    price: 80,
  },
  {
    id: "dark-chocolate-strawberry",
    name: "Dark Chocolate Strawberry",
    price: 80,
  },
  {
    id: "white-and-dark-strawberry",
    name: "White and Dark Strawberry",
    price: 100,
  },
  { id: "khajur-doodh", name: "Khajur Doodh", price: 60 },
  { id: "thabdi-khajur-doodh", name: "Thabdi Khajur Doodh", price: 70 },
  { id: "dry-fruits-khajur-doodh", name: "Dry Fruits Khajur Doodh", price: 80 },
  { id: "thabdi-plate", name: "Thabdi Plate", price: 80 },
  { id: "special-khajur-doodh", name: "Special Khajur Doodh", price: 90 },
  { id: "extra-thabdi", name: "Extra Thabdi", price: 20 },
];

export const DEFAULT_USERS: User[] = [
  {
    id: "user-meet",
    name: "Meet",
    email: "meetgajjar9976@gmail.com",
    phone: "[ADD MEET'S PHONE NUMBER]",
    password: "Meet@1678",
  },
  {
    id: "user-jeel",
    name: "Jeel",
    email: "jeelthumar26@gmail.com",
    phone: "[ADD JEEL'S PHONE NUMBER]",
    password: "Jeel@2612",
  },
];

export const EXPENSE_CATEGORIES: string[] = [
  "Milk & Dairy",
  "Khajur & Dry Fruits",
  "Sugar & Spices",
  "Packaging & Cups",
  "Gas & Electricity",
  "Staff & Wages",
  "Rent & Maintenance",
  "Other",
];

export const STORAGE_KEYS = {
  USERS: "kd_users_v1",
  SESSION: "kd_session_v1",
  SALES: "kd_sales_v1",
  EXPENSES: "kd_expenses_v1",
  TIMING_MIGRATED: "kd_timing_migrated_v1",
  PENDING_SALE_DELETES: "kd_pending_sale_deletes_v1",
  PENDING_EXPENSE_DELETES: "kd_pending_expense_deletes_v1",
  PENDING_SALE_UPDATES: "kd_pending_sale_updates_v1",
  PENDING_EXPENSE_UPDATES: "kd_pending_expense_updates_v1",
  KNOWN_REMOTE_SALES: "kd_known_remote_sales_v1",
  KNOWN_REMOTE_EXPENSES: "kd_known_remote_expenses_v1",
} as const;
