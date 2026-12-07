import { AuthSession, ExpenseEntry, SaleEntry, User } from "@/types";
import { DEFAULT_USERS, STORAGE_KEYS } from "./constants";

const EMPTY_SALES: SaleEntry[] = [];
let cachedSalesRaw: string | null | undefined = undefined;
let cachedSalesList: SaleEntry[] = EMPTY_SALES;

const EMPTY_EXPENSES: ExpenseEntry[] = [];
let cachedExpensesRaw: string | null | undefined = undefined;
let cachedExpensesList: ExpenseEntry[] = EMPTY_EXPENSES;

let cachedSessionRaw: string | null | undefined = undefined;
let cachedSessionValue: AuthSession | null = null;

const storageListeners = new Set<() => void>();

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function subscribeStorage(listener: () => void): () => void {
  storageListeners.add(listener);
  if (isBrowser()) {
    window.addEventListener("storage", listener);
  }
  return () => {
    storageListeners.delete(listener);
    if (isBrowser()) {
      window.removeEventListener("storage", listener);
    }
  };
}

export function notifyStorageChange(): void {
  for (const listener of storageListeners) {
    listener();
  }
}

export function generateId(prefix = "id"): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ensureDefaultUsers(): User[] {
  if (!isBrowser()) return DEFAULT_USERS;
  const existing = safeParse<User[] | null>(
    window.localStorage.getItem(STORAGE_KEYS.USERS),
    null
  );
  if (!existing || existing.length === 0) {
    window.localStorage.setItem(
      STORAGE_KEYS.USERS,
      JSON.stringify(DEFAULT_USERS)
    );
    return DEFAULT_USERS;
  }

  const byId = new Map(existing.map((u) => [u.id, u]));
  let changed = false;
  for (const def of DEFAULT_USERS) {
    const cur = byId.get(def.id);
    if (
      !cur ||
      cur.email !== def.email ||
      cur.password !== def.password ||
      cur.name !== def.name
    ) {
      byId.set(def.id, def);
      changed = true;
    }
  }
  const merged = Array.from(byId.values());
  if (changed) {
    window.localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(merged));
  }
  return merged;
}

export function authenticateUser(
  email: string,
  password: string
): AuthSession | null {
  const users = ensureDefaultUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPassword = password.trim();
  const matched = users.find(
    (u) =>
      u.email.trim().toLowerCase() === normalizedEmail &&
      u.password === normalizedPassword
  );
  if (!matched) return null;
  return {
    id: matched.id,
    name: matched.name,
    email: matched.email,
    phone: matched.phone,
  };
}

export function getStoredSession(): AuthSession | null {
  if (!isBrowser()) return null;
  const raw = window.localStorage.getItem(STORAGE_KEYS.SESSION);
  if (raw === cachedSessionRaw) {
    return cachedSessionValue;
  }
  cachedSessionRaw = raw;
  cachedSessionValue = safeParse<AuthSession | null>(raw, null);
  return cachedSessionValue;
}

export function saveStoredSession(session: AuthSession): void {
  if (!isBrowser()) return;
  const serialized = JSON.stringify(session);
  cachedSessionRaw = serialized;
  cachedSessionValue = session;
  window.localStorage.setItem(STORAGE_KEYS.SESSION, serialized);
  notifyStorageChange();
}

export function clearStoredSession(): void {
  if (!isBrowser()) return;
  cachedSessionRaw = null;
  cachedSessionValue = null;
  window.localStorage.removeItem(STORAGE_KEYS.SESSION);
  notifyStorageChange();
}

export function getSales(): SaleEntry[] {
  if (!isBrowser()) return EMPTY_SALES;
  const raw = window.localStorage.getItem(STORAGE_KEYS.SALES);
  if (raw === cachedSalesRaw) {
    return cachedSalesList;
  }
  cachedSalesRaw = raw;
  const sales = safeParse<SaleEntry[]>(raw, EMPTY_SALES);
  cachedSalesList = [...sales].sort((a, b) => {
    const aKey = `${a.date}T${a.time}`;
    const bKey = `${b.date}T${b.time}`;
    if (bKey !== aKey) return bKey.localeCompare(aKey);
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });
  return cachedSalesList;
}

export function getServerEmptySales(): SaleEntry[] {
  return EMPTY_SALES;
}

export function saveSales(sales: SaleEntry[]): void {
  if (!isBrowser()) return;
  const serialized = JSON.stringify(sales);
  cachedSalesRaw = undefined;
  window.localStorage.setItem(STORAGE_KEYS.SALES, serialized);
  notifyStorageChange();
}

export function addSale(
  entry: Omit<SaleEntry, "id" | "createdAt">
): SaleEntry {
  const newEntry: SaleEntry = {
    ...entry,
    id: generateId("sale"),
    createdAt: new Date().toISOString(),
  };
  const current = getSales();
  saveSales([newEntry, ...current]);
  return newEntry;
}

export function updateSale(updated: SaleEntry): SaleEntry[] {
  const current = getSales();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveSales(next);
  return getSales();
}

export function deleteSale(id: string): SaleEntry[] {
  const current = getSales();
  const next = current.filter((item) => item.id !== id);
  saveSales(next);
  return getSales();
}

export function getExpenses(): ExpenseEntry[] {
  if (!isBrowser()) return EMPTY_EXPENSES;
  const raw = window.localStorage.getItem(STORAGE_KEYS.EXPENSES);
  if (raw === cachedExpensesRaw) {
    return cachedExpensesList;
  }
  cachedExpensesRaw = raw;
  const expenses = safeParse<ExpenseEntry[]>(raw, EMPTY_EXPENSES);
  cachedExpensesList = [...expenses].sort((a, b) => {
    const aKey = `${a.date}T${a.time}`;
    const bKey = `${b.date}T${b.time}`;
    if (bKey !== aKey) return bKey.localeCompare(aKey);
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });
  return cachedExpensesList;
}

export function getServerEmptyExpenses(): ExpenseEntry[] {
  return EMPTY_EXPENSES;
}

export function saveExpenses(expenses: ExpenseEntry[]): void {
  if (!isBrowser()) return;
  const serialized = JSON.stringify(expenses);
  cachedExpensesRaw = undefined;
  window.localStorage.setItem(STORAGE_KEYS.EXPENSES, serialized);
  notifyStorageChange();
}

export function addExpense(
  entry: Omit<ExpenseEntry, "id" | "createdAt">
): ExpenseEntry {
  const newEntry: ExpenseEntry = {
    ...entry,
    id: generateId("exp"),
    createdAt: new Date().toISOString(),
  };
  const current = getExpenses();
  saveExpenses([newEntry, ...current]);
  return newEntry;
}

export function updateExpense(updated: ExpenseEntry): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveExpenses(next);
  return getExpenses();
}

export function deleteExpense(id: string): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.filter((item) => item.id !== id);
  saveExpenses(next);
  return getExpenses();
}
