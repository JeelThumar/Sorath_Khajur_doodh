"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Search,
  Pencil,
  Trash2,
  PlusCircle,
  X,
  RotateCcw,
  Eye,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import * as XLSX from "xlsx";
import { AppShell } from "@/components/AppShell";
import { SaleEntry } from "@/types";
import { DEFAULT_USERS, PRODUCTS } from "@/lib/constants";
import {
  deleteSale,
  deleteSalesByIds,
  getSales,
  getServerEmptySales,
  subscribeStorage,
  updateSale,
} from "@/lib/storage";
import {
  formatDisplayDate,
  formatDisplayTime,
  formatINR,
  getBusinessDateString,
} from "@/lib/format";

interface OrderGroup {
  orderKey: string;
  date: string;
  time: string;
  userName: string;
  items: SaleEntry[];
  totalQuantity: number;
  totalAmount: number;
}

const ORDERS_PER_PAGE = 20;

export default function SalesHistoryPage() {
  const sales = useSyncExternalStore(
    subscribeStorage,
    getSales,
    getServerEmptySales
  );
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // View Order modal state
  const [viewingOrderKey, setViewingOrderKey] = useState<string | null>(null);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<SaleEntry | null>(null);
  const [editProduct, setEditProduct] = useState("");
  const [editQuantity, setEditQuantity] = useState("1");
  const [editIsFree, setEditIsFree] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal state (single item or entire order)
  const [deletingEntry, setDeletingEntry] = useState<SaleEntry | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<OrderGroup | null>(null);

  const allOrders = useMemo<OrderGroup[]>(() => {
    const map = new Map<string, OrderGroup>();
    for (const entry of sales) {
      const key =
        entry.orderId ?? `${entry.date}|${entry.time}|${entry.userName}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(entry);
        existing.totalQuantity += entry.quantity;
        existing.totalAmount += entry.total;
      } else {
        map.set(key, {
          orderKey: key,
          date: entry.date,
          time: entry.time,
          userName: entry.userName,
          items: [entry],
          totalQuantity: entry.quantity,
          totalAmount: entry.total,
        });
      }
    }
    return Array.from(map.values());
  }, [sales]);

  const groupedOrders = useMemo<OrderGroup[]>(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((order) => {
      if (
        productFilter !== "all" &&
        !order.items.some((item) => item.product === productFilter)
      ) {
        return false;
      }
      if (userFilter !== "all" && order.userName !== userFilter) return false;
      if (startDate && order.date < startDate) return false;
      if (endDate && order.date > endDate) return false;
      if (q) {
        const orderHay = `${order.userName} ${order.date} ${order.time} ${order.totalAmount}`;
        const itemsHay = order.items
          .map((item) => `${item.product} ${item.total}`)
          .join(" ");
        if (!`${orderHay} ${itemsHay}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [allOrders, search, productFilter, userFilter, startDate, endDate]);

  const totalPages = Math.max(
    1,
    Math.ceil(groupedOrders.length / ORDERS_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * ORDERS_PER_PAGE;
    return groupedOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [groupedOrders, safePage]);

  const filteredSales = useMemo(
    () => groupedOrders.flatMap((order) => order.items),
    [groupedOrders]
  );

  const viewingOrder = useMemo(
    () => groupedOrders.find((o) => o.orderKey === viewingOrderKey) ?? null,
    [groupedOrders, viewingOrderKey]
  );

  const filteredTotalAmount = useMemo(
    () => filteredSales.reduce((sum, s) => sum + s.total, 0),
    [filteredSales]
  );
  const filteredTotalQty = useMemo(
    () => filteredSales.reduce((sum, s) => sum + s.quantity, 0),
    [filteredSales]
  );

  const resetFilters = () => {
    setSearch("");
    setProductFilter("all");
    setUserFilter("all");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const openEditModal = (entry: SaleEntry) => {
    setEditingEntry(entry);
    setEditProduct(entry.product);
    setEditQuantity(String(entry.quantity));
    setEditIsFree(Boolean(entry.isFree || entry.total === 0));
    setEditDate(entry.date);
    setEditTime(entry.time);
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const qty = Number(editQuantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setEditError("Quantity must be a whole number greater than 0.");
      return;
    }
    const productObj = PRODUCTS.find((p) => p.name === editProduct);
    const basePrice = productObj ? productObj.price : editingEntry.price;
    const price = editIsFree ? 0 : basePrice;

    const updated: SaleEntry = {
      ...editingEntry,
      product: editProduct,
      price,
      quantity: qty,
      total: price * qty,
      isFree: editIsFree,
      date: editDate,
      time: editTime,
    };

    updateSale(updated);
    setEditingEntry(null);
  };

  const handleConfirmDelete = () => {
    if (deletingOrder) {
      deleteSalesByIds(deletingOrder.items.map((item) => item.id));
      setDeletingOrder(null);
      setViewingOrderKey(null);
      return;
    }
    if (!deletingEntry) return;
    deleteSale(deletingEntry.id);
    setDeletingEntry(null);
  };

  const selectedEditProduct = PRODUCTS.find((p) => p.name === editProduct);
  const editBasePrice = selectedEditProduct
    ? selectedEditProduct.price
    : (editingEntry?.price ?? 0);
  const editPreviewTotal =
    editingEntry &&
    Number.isInteger(Number(editQuantity)) &&
    Number(editQuantity) > 0
      ? (editIsFree ? 0 : editBasePrice) * Number(editQuantity)
      : 0;

  const formatOrderSummary = (order: OrderGroup) => {
    if (order.items.length === 1) {
      return order.items[0].product;
    }
    return `${order.items[0].product} + ${order.items.length - 1} more`;
  };

  const handleExportExcel = () => {
    if (sales.length === 0) return;

    const itemRows = sales.map((entry) => ({
      "Order ID": entry.orderId ?? `${entry.date}|${entry.time}|${entry.userName}`,
      Date: formatDisplayDate(entry.date),
      Time: formatDisplayTime(entry.time),
      Product: entry.product,
      "Unit Price (INR)": entry.price,
      Quantity: entry.quantity,
      "Total (INR)": entry.total,
      "Free Item": entry.isFree || entry.total === 0 ? "Yes" : "No",
      User: entry.userName,
      "Created At": entry.createdAt,
    }));

    const orderMap = new Map<string, OrderGroup>();
    for (const entry of sales) {
      const key =
        entry.orderId ?? `${entry.date}|${entry.time}|${entry.userName}`;
      const existing = orderMap.get(key);
      if (existing) {
        existing.items.push(entry);
        existing.totalQuantity += entry.quantity;
        existing.totalAmount += entry.total;
      } else {
        orderMap.set(key, {
          orderKey: key,
          date: entry.date,
          time: entry.time,
          userName: entry.userName,
          items: [entry],
          totalQuantity: entry.quantity,
          totalAmount: entry.total,
        });
      }
    }

    const orderRows = Array.from(orderMap.values()).map((order) => ({
      "Order ID": order.orderKey,
      Date: formatDisplayDate(order.date),
      Time: formatDisplayTime(order.time),
      Items: order.items
        .map(
          (i) =>
            `${i.quantity}x ${i.product}${i.isFree || i.total === 0 ? " (Free)" : ""}`
        )
        .join(", "),
      "Total Quantity": order.totalQuantity,
      "Order Total (INR)": order.totalAmount,
      User: order.userName,
    }));

    const itemsSheet = XLSX.utils.json_to_sheet(itemRows);
    itemsSheet["!cols"] = [
      { wch: 24 },
      { wch: 12 },
      { wch: 10 },
      { wch: 24 },
      { wch: 16 },
      { wch: 10 },
      { wch: 14 },
      { wch: 10 },
      { wch: 12 },
      { wch: 24 },
    ];

    const ordersSheet = XLSX.utils.json_to_sheet(orderRows);
    ordersSheet["!cols"] = [
      { wch: 24 },
      { wch: 12 },
      { wch: 10 },
      { wch: 40 },
      { wch: 14 },
      { wch: 18 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, itemsSheet, "All Sales Items");
    XLSX.utils.book_append_sheet(workbook, ordersSheet, "Orders Summary");

    XLSX.writeFile(
      workbook,
      `sorath-khajur-doodh-sales-${getBusinessDateString()}.xlsx`
    );
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Sales History
            </h1>
            <p className="text-sm text-stone-500">
              Showing {groupedOrders.length} order
              {groupedOrders.length === 1 ? "" : "s"} ({filteredSales.length}{" "}
              item{filteredSales.length === 1 ? "" : "s"}) ·{" "}
              <span className="font-semibold text-stone-800">
                {filteredTotalQty} pcs
              </span>{" "}
              ·{" "}
              <span className="font-semibold text-amber-800">
                {formatINR(filteredTotalAmount)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={sales.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-xs transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            <Link
              href="/sales/new"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-amber-700"
            >
              <PlusCircle className="h-4 w-4" />
              New Sale
            </Link>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search product, user..."
                className="h-10 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <select
              value={productFilter}
              onChange={(e) => {
                setProductFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">All Products</option>
              {PRODUCTS.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={userFilter}
              onChange={(e) => {
                setUserFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">All Users</option>
              {DEFAULT_USERS.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="From Date"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="flex items-end gap-2">
              <div className="w-full">
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  To Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="To Date"
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="space-y-3 md:hidden">
          {paginatedOrders.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-400">
              No sales entries found.
            </div>
          ) : (
            paginatedOrders.map((order) => (
              <div
                key={order.orderKey}
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {formatOrderSummary(order)}
                    </p>
                    <p className="text-xs text-stone-500">
                      {formatDisplayDate(order.date)} ·{" "}
                      {formatDisplayTime(order.time)}
                    </p>
                  </div>
                  <span className="text-base font-extrabold text-amber-800">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-stone-100 pt-2.5 text-xs">
                  <div className="flex items-center gap-2 text-stone-600">
                    <span>
                      {order.items.length} item
                      {order.items.length === 1 ? "" : "s"} ·{" "}
                      {order.totalQuantity} pcs
                    </span>
                    <span className="inline-flex rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                      {order.userName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewingOrderKey(order.orderKey)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingOrder(order)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Delete order"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Time</th>
                  <th className="px-4 py-3.5">Items</th>
                  <th className="px-4 py-3.5 text-right">Qty</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5">User</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {paginatedOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-stone-400"
                    >
                      No sales entries found.
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => (
                    <tr
                      key={order.orderKey}
                      className="transition-colors hover:bg-amber-50/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-stone-700">
                        {formatDisplayDate(order.date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-500">
                        {formatDisplayTime(order.time)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-stone-900">
                        {formatOrderSummary(order)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-stone-800">
                        {order.totalQuantity}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-amber-800">
                        {formatINR(order.totalAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                          {order.userName}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingOrderKey(order.orderKey)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                            title="View order details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          {order.items.length === 1 && (
                            <button
                              type="button"
                              onClick={() => openEditModal(order.items[0])}
                              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-amber-700 cursor-pointer"
                              title="Edit entry"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeletingOrder(order)}
                            className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Delete order"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {groupedOrders.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
            <p className="text-xs sm:text-sm text-stone-600">
              Showing{" "}
              <span className="font-semibold text-stone-900">
                {(safePage - 1) * ORDERS_PER_PAGE + 1}
              </span>
              –
              <span className="font-semibold text-stone-900">
                {Math.min(safePage * ORDERS_PER_PAGE, groupedOrders.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-stone-900">
                {groupedOrders.length}
              </span>{" "}
              orders
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <span className="px-1 text-xs sm:text-sm font-semibold text-stone-700">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View Order Details Modal */}
      {viewingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-stone-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-stone-900">
                  Order Details
                </h2>
                <p className="text-xs text-stone-500">
                  {formatDisplayDate(viewingOrder.date)} ·{" "}
                  {formatDisplayTime(viewingOrder.time)} ·{" "}
                  <span className="font-semibold text-stone-700">
                    {viewingOrder.userName}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingOrderKey(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {viewingOrder.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-stone-900">
                        {item.product}
                      </p>
                      {(item.isFree || item.total === 0) && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Free
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500">
                      {formatINR(item.price)} × {item.quantity}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold text-amber-800">
                      {formatINR(item.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-white hover:text-amber-700 cursor-pointer"
                      title="Edit item"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEntry(item)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Delete item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Order Total
                </span>
                <span className="text-xs text-amber-700">
                  {viewingOrder.items.length} item
                  {viewingOrder.items.length === 1 ? "" : "s"} ·{" "}
                  {viewingOrder.totalQuantity} pcs
                </span>
              </div>
              <span className="text-2xl font-extrabold text-amber-900">
                {formatINR(viewingOrder.totalAmount)}
              </span>
            </div>

            <div className="mt-4 flex justify-between gap-2">
              <button
                type="button"
                onClick={() => setDeletingOrder(viewingOrder)}
                className="rounded-xl border border-red-200 px-3.5 py-2 text-xs sm:text-sm font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                Delete Order
              </button>
              <button
                type="button"
                onClick={() => setViewingOrderKey(null)}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-stone-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                Edit Sale Entry
              </h2>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Product
                </label>
                <select
                  value={editProduct}
                  onChange={(e) => setEditProduct(e.target.value)}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                >
                  {!PRODUCTS.some((p) => p.name === editProduct) && editProduct && (
                    <option value={editProduct}>
                      {editProduct} ({formatINR(editingEntry.price)})
                    </option>
                  )}
                  {PRODUCTS.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} ({formatINR(p.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={editQuantity}
                  onChange={(e) => {
                    setEditQuantity(e.target.value);
                    setEditError(null);
                  }}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Time
                  </label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-stone-700">
                  Free / Friends & Family (₹0)
                </span>
                <input
                  type="checkbox"
                  checked={editIsFree}
                  onChange={(e) => setEditIsFree(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3">
                <span className="text-xs font-semibold text-amber-800">
                  Updated Total
                </span>
                <span className="text-lg font-bold text-amber-900">
                  {formatINR(editPreviewTotal)}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {(deletingEntry || deletingOrder) && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-stone-900">
              {deletingOrder ? "Delete Entire Order?" : "Delete Sale Entry?"}
            </h2>
            {deletingOrder ? (
              <p className="mt-2 text-sm text-stone-600">
                Are you sure you want to delete this order with{" "}
                <span className="font-semibold text-stone-900">
                  {deletingOrder.items.length} item
                  {deletingOrder.items.length === 1 ? "" : "s"}
                </span>{" "}
                ({formatINR(deletingOrder.totalAmount)}) from{" "}
                {formatDisplayDate(deletingOrder.date)}? This action cannot be
                undone.
              </p>
            ) : deletingEntry ? (
              <p className="mt-2 text-sm text-stone-600">
                Are you sure you want to delete{" "}
                <span className="font-semibold text-stone-900">
                  {deletingEntry.quantity} × {deletingEntry.product}
                </span>{" "}
                ({formatINR(deletingEntry.total)}) from{" "}
                {formatDisplayDate(deletingEntry.date)}? This action cannot be
                undone.
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeletingEntry(null);
                  setDeletingOrder(null);
                }}
                className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
