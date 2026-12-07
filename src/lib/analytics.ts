import { ChartDatum, DashboardFilter, SaleEntry } from "@/types";
import { PRODUCTS, DEFAULT_USERS } from "./constants";
import { getBusinessDateString } from "./format";

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export function filterSalesByPeriod(
  sales: SaleEntry[],
  filter: DashboardFilter,
  customStart?: string,
  customEnd?: string
): SaleEntry[] {
  const today = getBusinessDateString();
  const monthPrefix = today.slice(0, 7);

  if (filter === "today") {
    return sales.filter((s) => s.date === today);
  }

  if (filter === "yesterday") {
    const yesterday = shiftDate(today, -1);
    return sales.filter((s) => s.date === yesterday);
  }

  if (filter === "last7") {
    const start = shiftDate(today, -6);
    return sales.filter((s) => s.date >= start && s.date <= today);
  }

  if (filter === "thisMonth") {
    return sales.filter((s) => s.date.startsWith(monthPrefix));
  }

  if (filter === "custom") {
    return sales.filter((s) => {
      if (customStart && s.date < customStart) return false;
      if (customEnd && s.date > customEnd) return false;
      return true;
    });
  }

  return sales;
}

export function computeSummaryMetrics(
  filteredSales: SaleEntry[],
  allSales: SaleEntry[]
) {
  const today = getBusinessDateString();
  const monthPrefix = today.slice(0, 7);

  const totalSales = filteredSales.reduce((acc, s) => acc + s.total, 0);
  const totalQuantity = filteredSales.reduce((acc, s) => acc + s.quantity, 0);
  const totalEntries = filteredSales.length;

  const todaysSales = allSales
    .filter((s) => s.date === today)
    .reduce((acc, s) => acc + s.total, 0);

  const thisMonthSales = allSales
    .filter((s) => s.date.startsWith(monthPrefix))
    .reduce((acc, s) => acc + s.total, 0);

  return {
    totalSales,
    totalQuantity,
    totalEntries,
    todaysSales,
    thisMonthSales,
  };
}

export function getBestSellingProduct(sales: SaleEntry[]): {
  name: string;
  quantity: number;
  revenue: number;
} | null {
  if (sales.length === 0) return null;
  const map = new Map<string, { quantity: number; revenue: number }>();
  for (const s of sales) {
    const prev = map.get(s.product) ?? { quantity: 0, revenue: 0 };
    map.set(s.product, {
      quantity: prev.quantity + s.quantity,
      revenue: prev.revenue + s.total,
    });
  }
  let best: { name: string; quantity: number; revenue: number } | null = null;
  for (const [name, stats] of map.entries()) {
    if (!best || stats.quantity > best.quantity || (stats.quantity === best.quantity && stats.revenue > best.revenue)) {
      best = { name, ...stats };
    }
  }
  return best;
}

export function getDailySalesTrend(sales: SaleEntry[]): ChartDatum[] {
  const map = new Map<string, number>();
  for (const s of sales) {
    map.set(s.date, (map.get(s.date) ?? 0) + s.total);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, value]) => ({
      label: date.slice(5), // MM-DD
      value,
      subLabel: date,
    }));
}

export function getMonthlySales(sales: SaleEntry[]): ChartDatum[] {
  const map = new Map<string, number>();
  for (const s of sales) {
    const ym = s.date.slice(0, 7);
    map.set(ym, (map.get(ym) ?? 0) + s.total);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([ym, value]) => ({
      label: ym,
      value,
    }));
}

export function getSalesByProduct(sales: SaleEntry[]): ChartDatum[] {
  const map = new Map<string, number>();
  for (const p of PRODUCTS) map.set(p.name, 0);
  for (const s of sales) {
    map.set(s.product, (map.get(s.product) ?? 0) + s.total);
  }
  return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
}

export function getQuantityByProduct(sales: SaleEntry[]): ChartDatum[] {
  const map = new Map<string, number>();
  for (const p of PRODUCTS) map.set(p.name, 0);
  for (const s of sales) {
    map.set(s.product, (map.get(s.product) ?? 0) + s.quantity);
  }
  return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
}

export function getSalesByUser(sales: SaleEntry[]): ChartDatum[] {
  const map = new Map<string, number>();
  for (const u of DEFAULT_USERS) map.set(u.name, 0);
  for (const s of sales) {
    map.set(s.userName, (map.get(s.userName) ?? 0) + s.total);
  }
  return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
}

export function getSalesByTimeOfDay(sales: SaleEntry[]): ChartDatum[] {
  const buckets: { label: string; minHour: number; maxHour: number }[] = [
    { label: "Morning (6–12)", minHour: 6, maxHour: 11 },
    { label: "Afternoon (12–17)", minHour: 12, maxHour: 16 },
    { label: "Evening (17–21)", minHour: 17, maxHour: 20 },
    { label: "Night (21–6)", minHour: 21, maxHour: 29 },
  ];

  const totals = new Map<string, number>(buckets.map((b) => [b.label, 0]));

  for (const s of sales) {
    const hour = Number(s.time.split(":")[0]);
    if (Number.isNaN(hour)) continue;
    const normalizedHour = hour < 6 ? hour + 24 : hour;
    const bucket = buckets.find(
      (b) => normalizedHour >= b.minHour && normalizedHour <= b.maxHour
    );
    if (bucket) {
      totals.set(bucket.label, (totals.get(bucket.label) ?? 0) + s.total);
    }
  }

  return buckets.map((b) => ({
    label: b.label,
    value: totals.get(b.label) ?? 0,
  }));
}
