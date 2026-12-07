"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  IndianRupee,
  ShoppingBag,
  Receipt,
  CalendarDays,
  CalendarRange,
  Award,
  PlusCircle,
  ArrowRight,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  ChartCard,
  HorizontalBarChart,
  TrendLineChart,
  VerticalBarChart,
} from "@/components/Charts";
import { DashboardFilter } from "@/types";
import {
  getSales,
  getServerEmptySales,
  subscribeStorage,
} from "@/lib/storage";
import {
  computeSummaryMetrics,
  filterSalesByPeriod,
  getBestSellingProduct,
  getDailySalesTrend,
  getMonthlySales,
  getQuantityByProduct,
  getSalesByProduct,
  getSalesByTimeOfDay,
  getSalesByUser,
} from "@/lib/analytics";
import {
  formatDisplayDate,
  formatDisplayTime,
  formatINR,
  getBusinessDateString,
} from "@/lib/format";

const FILTER_OPTIONS: { key: DashboardFilter; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last7", label: "Last 7 Days" },
  { key: "thisMonth", label: "This Month" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom Date Range" },
];

export default function DashboardPage() {
  const sales = useSyncExternalStore(
    subscribeStorage,
    getSales,
    getServerEmptySales
  );
  const [filter, setFilter] = useState<DashboardFilter>("all");
  const [customStart, setCustomStart] = useState(() => getBusinessDateString());
  const [customEnd, setCustomEnd] = useState(() => getBusinessDateString());

  const filteredSales = useMemo(
    () => filterSalesByPeriod(sales, filter, customStart, customEnd),
    [sales, filter, customStart, customEnd]
  );

  const summary = useMemo(
    () => computeSummaryMetrics(filteredSales, sales),
    [filteredSales, sales]
  );

  const bestSeller = useMemo(
    () => getBestSellingProduct(filteredSales),
    [filteredSales]
  );

  const dailyTrend = useMemo(
    () => getDailySalesTrend(filteredSales),
    [filteredSales]
  );
  const monthlySales = useMemo(
    () => getMonthlySales(filteredSales),
    [filteredSales]
  );
  const salesByProduct = useMemo(
    () => getSalesByProduct(filteredSales),
    [filteredSales]
  );
  const quantityByProduct = useMemo(
    () => getQuantityByProduct(filteredSales),
    [filteredSales]
  );
  const salesByUser = useMemo(
    () => getSalesByUser(filteredSales),
    [filteredSales]
  );
  const salesByTimeOfDay = useMemo(
    () => getSalesByTimeOfDay(filteredSales),
    [filteredSales]
  );

  const recentEntries = useMemo(() => filteredSales.slice(0, 6), [filteredSales]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header & Quick CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Sales Dashboard
            </h1>
            <p className="text-sm text-stone-500">
              Real-time analytics for your Khajur Doodh business
            </p>
          </div>
          <Link
            href="/sales/new"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-amber-700"
          >
            <PlusCircle className="h-4 w-4" />
            New Sale Entry
          </Link>
        </div>

        {/* Filter Bar */}
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                    active
                      ? "bg-amber-600 text-white shadow-xs"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {filter === "custom" && (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-stone-600">
                  From:
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-9 rounded-lg border border-stone-300 px-2.5 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-stone-600">
                  To:
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-9 rounded-lg border border-stone-300 px-2.5 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
          <SummaryCard
            title="Total Sales"
            value={formatINR(summary.totalSales)}
            icon={<IndianRupee className="h-5 w-5 text-amber-700" />}
            accent="bg-amber-50"
          />
          <SummaryCard
            title="Total Quantity Sold"
            value={`${summary.totalQuantity} pcs`}
            icon={<ShoppingBag className="h-5 w-5 text-emerald-700" />}
            accent="bg-emerald-50"
          />
          <SummaryCard
            title="Total Entries"
            value={String(summary.totalEntries)}
            icon={<Receipt className="h-5 w-5 text-blue-700" />}
            accent="bg-blue-50"
          />
          <SummaryCard
            title="Today's Sales"
            value={formatINR(summary.todaysSales)}
            icon={<CalendarDays className="h-5 w-5 text-orange-700" />}
            accent="bg-orange-50"
          />
          <SummaryCard
            title="This Month's Sales"
            value={formatINR(summary.thisMonthSales)}
            icon={<CalendarRange className="h-5 w-5 text-purple-700" />}
            accent="bg-purple-50"
          />
        </div>

        {/* Best Selling Product Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-amber-800">
                Best-Selling Product
              </span>
              {bestSeller ? (
                <p className="text-lg font-bold text-stone-900">
                  {bestSeller.name}{" "}
                  <span className="text-sm font-medium text-stone-600">
                    ({bestSeller.quantity} pcs · {formatINR(bestSeller.revenue)})
                  </span>
                </p>
              ) : (
                <p className="text-sm font-medium text-stone-500">
                  No sales recorded in this period yet.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ChartCard
            title="Daily Sales Trend"
            subtitle="Revenue per day (last 14 active days in range)"
          >
            <TrendLineChart data={dailyTrend} />
          </ChartCard>

          <ChartCard
            title="Monthly Sales"
            subtitle="Revenue grouped by month"
          >
            <VerticalBarChart data={monthlySales} colorClass="bg-amber-600" />
          </ChartCard>

          <ChartCard
            title="Sales by Product (₹)"
            subtitle="Revenue contribution by item"
          >
            <HorizontalBarChart data={salesByProduct} barColor="bg-amber-600" />
          </ChartCard>

          <ChartCard
            title="Quantity by Product"
            subtitle="Units sold per item"
          >
            <HorizontalBarChart
              data={quantityByProduct}
              isCurrency={false}
              barColor="bg-emerald-600"
            />
          </ChartCard>

          <ChartCard
            title="Sales by User (Meet vs Jeel)"
            subtitle="Revenue recorded by each counter user"
          >
            <VerticalBarChart data={salesByUser} colorClass="bg-stone-800" />
          </ChartCard>

          <ChartCard
            title="Sales by Time of Day"
            subtitle="Morning, Afternoon, Evening, Night"
          >
            <VerticalBarChart data={salesByTimeOfDay} colorClass="bg-orange-500" />
          </ChartCard>
        </div>

        {/* Recent Entries */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                Recent Entries
              </h3>
              <p className="text-xs text-stone-500">
                Latest sales matching the active filter
              </p>
            </div>
            <Link
              href="/sales/history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentEntries.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-400">
              No sales entries for the selected filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 text-xs font-semibold uppercase text-stone-500">
                  <tr>
                    <th className="py-2.5 pr-4">Date & Time</th>
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4 text-right">Qty</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 text-right">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {recentEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-stone-600">
                        {formatDisplayDate(entry.date)} ·{" "}
                        {formatDisplayTime(entry.time)}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-stone-900">
                        {entry.product}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-right text-stone-700">
                        {entry.quantity}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-right font-bold text-amber-800">
                        {formatINR(entry.total)}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-right">
                        <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                          {entry.userName}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  accent,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-500">{title}</span>
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${accent}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-stone-900">
        {value}
      </p>
    </div>
  );
}
