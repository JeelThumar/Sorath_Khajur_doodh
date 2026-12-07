import { AuthSession, ExpenseEntry, SaleEntry, User } from "@/types";
import { DEFAULT_USERS, STORAGE_KEYS } from "./constants";
import { getSupabaseClient } from "./supabase";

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

function shiftDateBackOneDay(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return dateStr;
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

function migratePre6AmEntries<T extends { date: string; time: string }>(
  items: T[]
): { items: T[]; changed: boolean } {
  let changed = false;
  const migrated = items.map((item) => {
    const hour = Number(item.time?.split(":")[0]);
    if (!Number.isNaN(hour) && hour >= 0 && hour < 6 && item.date) {
      const prevDate = shiftDateBackOneDay(item.date);
      if (prevDate !== item.date) {
        changed = true;
        return { ...item, date: prevDate };
      }
    }
    return item;
  });
  return { items: migrated, changed };
}

export function migratePre6AmEntriesOnce(): void {
  if (!isBrowser()) return;
  if (window.localStorage.getItem(STORAGE_KEYS.TIMING_MIGRATED) === "1") {
    return;
  }

  const rawSales = window.localStorage.getItem(STORAGE_KEYS.SALES);
  if (rawSales) {
    const sales = safeParse<SaleEntry[]>(rawSales, EMPTY_SALES);
    const { items: migratedSales, changed } = migratePre6AmEntries(sales);
    if (changed) {
      cachedSalesRaw = undefined;
      window.localStorage.setItem(
        STORAGE_KEYS.SALES,
        JSON.stringify(migratedSales)
      );
    }
  }

  const rawExpenses = window.localStorage.getItem(STORAGE_KEYS.EXPENSES);
  if (rawExpenses) {
    const expenses = safeParse<ExpenseEntry[]>(rawExpenses, EMPTY_EXPENSES);
    const { items: migratedExpenses, changed } = migratePre6AmEntries(expenses);
    if (changed) {
      cachedExpensesRaw = undefined;
      window.localStorage.setItem(
        STORAGE_KEYS.EXPENSES,
        JSON.stringify(migratedExpenses)
      );
    }
  }

  window.localStorage.setItem(STORAGE_KEYS.TIMING_MIGRATED, "1");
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
  migratePre6AmEntriesOnce();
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
  void pushSaleToSupabase(newEntry);
  return newEntry;
}

export function updateSale(updated: SaleEntry): SaleEntry[] {
  const current = getSales();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveSales(next);
  void pushSaleToSupabase(updated);
  return getSales();
}

export function deleteSale(id: string): SaleEntry[] {
  const current = getSales();
  const next = current.filter((item) => item.id !== id);
  saveSales(next);
  void removeSaleFromSupabase(id);
  return getSales();
}

export function getExpenses(): ExpenseEntry[] {
  if (!isBrowser()) return EMPTY_EXPENSES;
  migratePre6AmEntriesOnce();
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
  void pushExpenseToSupabase(newEntry);
  return newEntry;
}

export function updateExpense(updated: ExpenseEntry): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveExpenses(next);
  void pushExpenseToSupabase(updated);
  return getExpenses();
}

export function deleteExpense(id: string): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.filter((item) => item.id !== id);
  saveExpenses(next);
  void removeExpenseFromSupabase(id);
  return getExpenses();
}

interface SupabaseSaleRow {
  id: string;
  order_id: string | null;
  product: string;
  price: number;
  quantity: number;
  total: number;
  is_free: boolean | null;
  date: string;
  time: string;
  user_name: string;
  created_at: string;
}

interface SupabaseExpenseRow {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string | null;
  date: string;
  time: string;
  user_name: string;
  created_at: string;
}

function mapSaleToRow(sale: SaleEntry): SupabaseSaleRow {
  return {
    id: sale.id,
    order_id: sale.orderId ?? null,
    product: sale.product,
    price: sale.price,
    quantity: sale.quantity,
    total: sale.total,
    is_free: Boolean(sale.isFree),
    date: sale.date,
    time: sale.time,
    user_name: sale.userName,
    created_at: sale.createdAt,
  };
}

function mapRowToSale(row: SupabaseSaleRow): SaleEntry {
  return {
    id: row.id,
    orderId: row.order_id ?? undefined,
    product: row.product,
    price: Number(row.price),
    quantity: Number(row.quantity),
    total: Number(row.total),
    isFree: Boolean(row.is_free),
    date: row.date,
    time: row.time,
    userName: row.user_name,
    createdAt: row.created_at,
  };
}

function mapExpenseToRow(exp: ExpenseEntry): SupabaseExpenseRow {
  return {
    id: exp.id,
    title: exp.title,
    category: exp.category,
    amount: exp.amount,
    notes: exp.notes ?? null,
    date: exp.date,
    time: exp.time,
    user_name: exp.userName,
    created_at: exp.createdAt,
  };
}

function mapRowToExpense(row: SupabaseExpenseRow): ExpenseEntry {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    amount: Number(row.amount),
    notes: row.notes ?? undefined,
    date: row.date,
    time: row.time,
    userName: row.user_name,
    createdAt: row.created_at,
  };
}

async function pushSaleToSupabase(sale: SaleEntry): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from("sales")
    .upsert(mapSaleToRow(sale), { onConflict: "id" });
  if (error) {
    console.error("Failed to sync sale to Supabase:", error.message);
  }
}

async function removeSaleFromSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from("sales").delete().eq("id", id);
  if (error) {
    console.error("Failed to delete sale from Supabase:", error.message);
  }
}

async function pushExpenseToSupabase(expense: ExpenseEntry): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from("expenses")
    .upsert(mapExpenseToRow(expense), { onConflict: "id" });
  if (error) {
    console.error("Failed to sync expense to Supabase:", error.message);
  }
}

async function removeExpenseFromSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) {
    console.error("Failed to delete expense from Supabase:", error.message);
  }
}

let inFlightSync: Promise<void> | null = null;

export async function syncFromSupabase(): Promise<void> {
  if (!isBrowser()) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    try {
      const [salesRes, expensesRes] = await Promise.all([
        supabase
          .from("sales")
          .select("*")
          .order("date", { ascending: false })
          .order("time", { ascending: false }),
        supabase
          .from("expenses")
          .select("*")
          .order("date", { ascending: false })
          .order("time", { ascending: false }),
      ]);

      if (!salesRes.error && salesRes.data) {
        const remoteSales = (salesRes.data as SupabaseSaleRow[]).map(
          mapRowToSale
        );
        const remoteIds = new Set(remoteSales.map((s) => s.id));
        const localOnlySales = getSales().filter((s) => !remoteIds.has(s.id));

        if (localOnlySales.length > 0) {
          const { error: uploadErr } = await supabase
            .from("sales")
            .upsert(localOnlySales.map(mapSaleToRow), { onConflict: "id" });
          if (uploadErr) {
            console.error(
              "Failed to upload local sales to Supabase:",
              uploadErr.message
            );
          }
        }

        saveSales([...localOnlySales, ...remoteSales]);
      } else if (salesRes.error) {
        console.error(
          "Failed to fetch sales from Supabase:",
          salesRes.error.message
        );
      }

      if (!expensesRes.error && expensesRes.data) {
        const remoteExpenses = (expensesRes.data as SupabaseExpenseRow[]).map(
          mapRowToExpense
        );
        const remoteIds = new Set(remoteExpenses.map((e) => e.id));
        const localOnlyExpenses = getExpenses().filter(
          (e) => !remoteIds.has(e.id)
        );

        if (localOnlyExpenses.length > 0) {
          const { error: uploadErr } = await supabase
            .from("expenses")
            .upsert(localOnlyExpenses.map(mapExpenseToRow), {
              onConflict: "id",
            });
          if (uploadErr) {
            console.error(
              "Failed to upload local expenses to Supabase:",
              uploadErr.message
            );
          }
        }

        saveExpenses([...localOnlyExpenses, ...remoteExpenses]);
      } else if (expensesRes.error) {
        console.error(
          "Failed to fetch expenses from Supabase:",
          expensesRes.error.message
        );
      }
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}
