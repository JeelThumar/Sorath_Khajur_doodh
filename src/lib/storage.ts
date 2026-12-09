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

function getBusinessSortKey(date: string, time: string): string {
  const [hhStr = "00", mmStr = "00"] = (time || "").split(":");
  const hh = Number(hhStr);
  const normalizedHour = !Number.isNaN(hh) && hh >= 0 && hh < 6 ? hh + 24 : hh;
  const hhKey = Number.isNaN(normalizedHour)
    ? hhStr
    : String(normalizedHour).padStart(2, "0");
  return `${date}T${hhKey}:${mmStr}`;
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
    const aKey = getBusinessSortKey(a.date, a.time);
    const bKey = getBusinessSortKey(b.date, b.time);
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
  addPendingIds(STORAGE_KEYS.PENDING_SALE_UPDATES, [newEntry.id]);
  void pushSaleToSupabase(newEntry);
  return newEntry;
}

export function updateSale(updated: SaleEntry): SaleEntry[] {
  const current = getSales();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveSales(next);
  addPendingIds(STORAGE_KEYS.PENDING_SALE_UPDATES, [updated.id]);
  void pushSaleToSupabase(updated);
  return getSales();
}

export function deleteSale(id: string): SaleEntry[] {
  return deleteSalesByIds([id]);
}

export function deleteSalesByIds(ids: string[]): SaleEntry[] {
  if (ids.length === 0) return getSales();
  const idSet = new Set(ids);
  const current = getSales();
  const next = current.filter((item) => !idSet.has(item.id));
  saveSales(next);
  clearPendingIds(STORAGE_KEYS.PENDING_SALE_UPDATES, ids);
  addPendingIds(STORAGE_KEYS.PENDING_SALE_DELETES, ids);
  void removeSalesFromSupabase(ids);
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
    const aKey = getBusinessSortKey(a.date, a.time);
    const bKey = getBusinessSortKey(b.date, b.time);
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
  addPendingIds(STORAGE_KEYS.PENDING_EXPENSE_UPDATES, [newEntry.id]);
  void pushExpenseToSupabase(newEntry);
  return newEntry;
}

export function updateExpense(updated: ExpenseEntry): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.map((item) => (item.id === updated.id ? updated : item));
  saveExpenses(next);
  addPendingIds(STORAGE_KEYS.PENDING_EXPENSE_UPDATES, [updated.id]);
  void pushExpenseToSupabase(updated);
  return getExpenses();
}

export function deleteExpense(id: string): ExpenseEntry[] {
  const current = getExpenses();
  const next = current.filter((item) => item.id !== id);
  saveExpenses(next);
  clearPendingIds(STORAGE_KEYS.PENDING_EXPENSE_UPDATES, [id]);
  addPendingIds(STORAGE_KEYS.PENDING_EXPENSE_DELETES, [id]);
  void removeExpensesFromSupabase([id]);
  return getExpenses();
}

function getIdList(storageKey: string): string[] {
  if (!isBrowser()) return [];
  return safeParse<string[]>(window.localStorage.getItem(storageKey), []);
}

function saveIdList(storageKey: string, ids: string[]): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(storageKey, JSON.stringify(ids));
}

function addPendingIds(storageKey: string, ids: string[]): void {
  if (!isBrowser() || ids.length === 0) return;
  const existing = new Set(getIdList(storageKey));
  for (const id of ids) existing.add(id);
  saveIdList(storageKey, Array.from(existing));
}

function clearPendingIds(storageKey: string, ids: string[]): void {
  if (!isBrowser() || ids.length === 0) return;
  const removed = new Set(ids);
  const remaining = getIdList(storageKey).filter((id) => !removed.has(id));
  saveIdList(storageKey, remaining);
}

function markKnownRemoteIds(storageKey: string, ids: string[]): void {
  if (!isBrowser() || ids.length === 0) return;
  const existing = new Set(getIdList(storageKey));
  for (const id of ids) existing.add(id);
  saveIdList(storageKey, Array.from(existing));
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
    return;
  }
  clearPendingIds(STORAGE_KEYS.PENDING_SALE_UPDATES, [sale.id]);
  markKnownRemoteIds(STORAGE_KEYS.KNOWN_REMOTE_SALES, [sale.id]);
}

async function removeSalesFromSupabase(ids: string[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || ids.length === 0) return;
  const { error } = await supabase.from("sales").delete().in("id", ids);
  if (error) {
    console.error("Failed to delete sale(s) from Supabase:", error.message);
    return;
  }
  clearPendingIds(STORAGE_KEYS.PENDING_SALE_DELETES, ids);
}

async function pushExpenseToSupabase(expense: ExpenseEntry): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from("expenses")
    .upsert(mapExpenseToRow(expense), { onConflict: "id" });
  if (error) {
    console.error("Failed to sync expense to Supabase:", error.message);
    return;
  }
  clearPendingIds(STORAGE_KEYS.PENDING_EXPENSE_UPDATES, [expense.id]);
  markKnownRemoteIds(STORAGE_KEYS.KNOWN_REMOTE_EXPENSES, [expense.id]);
}

async function removeExpensesFromSupabase(ids: string[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || ids.length === 0) return;
  const { error } = await supabase.from("expenses").delete().in("id", ids);
  if (error) {
    console.error("Failed to delete expense(s) from Supabase:", error.message);
    return;
  }
  clearPendingIds(STORAGE_KEYS.PENDING_EXPENSE_DELETES, ids);
}

const SUPABASE_PAGE_SIZE = 1000;

async function fetchAllTableRows<Row>(table: "sales" | "expenses"): Promise<{
  rows: Row[] | null;
  error: string | null;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { rows: null, error: null };

  const all: Row[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order("date", { ascending: false })
      .order("time", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + SUPABASE_PAGE_SIZE - 1);

    if (error) {
      return { rows: null, error: error.message };
    }

    const batch = (data ?? []) as Row[];
    all.push(...batch);
    if (batch.length < SUPABASE_PAGE_SIZE) {
      break;
    }
    from += SUPABASE_PAGE_SIZE;
  }

  return { rows: all, error: null };
}

let inFlightSync: Promise<void> | null = null;

export async function syncFromSupabase(): Promise<void> {
  if (!isBrowser()) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    try {
      const pendingSaleDeletes = getIdList(STORAGE_KEYS.PENDING_SALE_DELETES);
      if (pendingSaleDeletes.length > 0) {
        await removeSalesFromSupabase(pendingSaleDeletes);
      }

      const pendingExpenseDeletes = getIdList(
        STORAGE_KEYS.PENDING_EXPENSE_DELETES
      );
      if (pendingExpenseDeletes.length > 0) {
        await removeExpensesFromSupabase(pendingExpenseDeletes);
      }

      const pendingSaleUpdateIds = new Set(
        getIdList(STORAGE_KEYS.PENDING_SALE_UPDATES)
      );
      if (pendingSaleUpdateIds.size > 0) {
        const toPush = getSales().filter((s) => pendingSaleUpdateIds.has(s.id));
        if (toPush.length > 0) {
          const { error: updateErr } = await supabase
            .from("sales")
            .upsert(toPush.map(mapSaleToRow), { onConflict: "id" });
          if (!updateErr) {
            clearPendingIds(
              STORAGE_KEYS.PENDING_SALE_UPDATES,
              toPush.map((s) => s.id)
            );
            markKnownRemoteIds(
              STORAGE_KEYS.KNOWN_REMOTE_SALES,
              toPush.map((s) => s.id)
            );
          } else {
            console.error(
              "Failed to flush pending sale updates to Supabase:",
              updateErr.message
            );
          }
        }
      }

      const pendingExpenseUpdateIds = new Set(
        getIdList(STORAGE_KEYS.PENDING_EXPENSE_UPDATES)
      );
      if (pendingExpenseUpdateIds.size > 0) {
        const toPush = getExpenses().filter((e) =>
          pendingExpenseUpdateIds.has(e.id)
        );
        if (toPush.length > 0) {
          const { error: updateErr } = await supabase
            .from("expenses")
            .upsert(toPush.map(mapExpenseToRow), { onConflict: "id" });
          if (!updateErr) {
            clearPendingIds(
              STORAGE_KEYS.PENDING_EXPENSE_UPDATES,
              toPush.map((e) => e.id)
            );
            markKnownRemoteIds(
              STORAGE_KEYS.KNOWN_REMOTE_EXPENSES,
              toPush.map((e) => e.id)
            );
          } else {
            console.error(
              "Failed to flush pending expense updates to Supabase:",
              updateErr.message
            );
          }
        }
      }

      const [salesRes, expensesRes] = await Promise.all([
        fetchAllTableRows<SupabaseSaleRow>("sales"),
        fetchAllTableRows<SupabaseExpenseRow>("expenses"),
      ]);

      if (salesRes.rows) {
        const remoteSales = salesRes.rows.map(mapRowToSale);
        const remoteIds = new Set(remoteSales.map((s) => s.id));
        const knownRemoteSaleIds = new Set(
          getIdList(STORAGE_KEYS.KNOWN_REMOTE_SALES)
        );
        const stillPendingDeletes = new Set(
          getIdList(STORAGE_KEYS.PENDING_SALE_DELETES)
        );
        const stillPendingUpdates = new Set(
          getIdList(STORAGE_KEYS.PENDING_SALE_UPDATES)
        );
        const localById = new Map(getSales().map((s) => [s.id, s]));

        // Only upload local entries that were never seen on the server before and aren't pending delete
        const localOnlyToUpload = getSales().filter(
          (s) =>
            !remoteIds.has(s.id) &&
            !knownRemoteSaleIds.has(s.id) &&
            !stillPendingDeletes.has(s.id)
        );

        let uploadedIds: string[] = [];
        if (localOnlyToUpload.length > 0) {
          const { error: uploadErr } = await supabase
            .from("sales")
            .upsert(localOnlyToUpload.map(mapSaleToRow), { onConflict: "id" });
          if (uploadErr) {
            console.error(
              "Failed to upload local sales to Supabase:",
              uploadErr.message
            );
          } else {
            uploadedIds = localOnlyToUpload.map((s) => s.id);
            clearPendingIds(STORAGE_KEYS.PENDING_SALE_UPDATES, uploadedIds);
          }
        }

        const mergedSales = [
          ...localOnlyToUpload,
          ...remoteSales
            .filter((s) => !stillPendingDeletes.has(s.id))
            .map((s) =>
              stillPendingUpdates.has(s.id) ? (localById.get(s.id) ?? s) : s
            ),
        ];
        saveIdList(
          STORAGE_KEYS.KNOWN_REMOTE_SALES,
          remoteSales.map((s) => s.id).concat(uploadedIds)
        );
        saveSales(mergedSales);
      } else if (salesRes.error) {
        console.error("Failed to fetch sales from Supabase:", salesRes.error);
      }

      if (expensesRes.rows) {
        const remoteExpenses = expensesRes.rows.map(mapRowToExpense);
        const remoteIds = new Set(remoteExpenses.map((e) => e.id));
        const knownRemoteExpenseIds = new Set(
          getIdList(STORAGE_KEYS.KNOWN_REMOTE_EXPENSES)
        );
        const stillPendingDeletes = new Set(
          getIdList(STORAGE_KEYS.PENDING_EXPENSE_DELETES)
        );
        const stillPendingUpdates = new Set(
          getIdList(STORAGE_KEYS.PENDING_EXPENSE_UPDATES)
        );
        const localById = new Map(getExpenses().map((e) => [e.id, e]));

        const localOnlyToUpload = getExpenses().filter(
          (e) =>
            !remoteIds.has(e.id) &&
            !knownRemoteExpenseIds.has(e.id) &&
            !stillPendingDeletes.has(e.id)
        );

        let uploadedIds: string[] = [];
        if (localOnlyToUpload.length > 0) {
          const { error: uploadErr } = await supabase
            .from("expenses")
            .upsert(localOnlyToUpload.map(mapExpenseToRow), {
              onConflict: "id",
            });
          if (uploadErr) {
            console.error(
              "Failed to upload local expenses to Supabase:",
              uploadErr.message
            );
          } else {
            uploadedIds = localOnlyToUpload.map((e) => e.id);
            clearPendingIds(STORAGE_KEYS.PENDING_EXPENSE_UPDATES, uploadedIds);
          }
        }

        const mergedExpenses = [
          ...localOnlyToUpload,
          ...remoteExpenses
            .filter((e) => !stillPendingDeletes.has(e.id))
            .map((e) =>
              stillPendingUpdates.has(e.id) ? (localById.get(e.id) ?? e) : e
            ),
        ];
        saveIdList(
          STORAGE_KEYS.KNOWN_REMOTE_EXPENSES,
          remoteExpenses.map((e) => e.id).concat(uploadedIds)
        );
        saveExpenses(mergedExpenses);
      } else if (expensesRes.error) {
        console.error(
          "Failed to fetch expenses from Supabase:",
          expensesRes.error
        );
      }
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}
