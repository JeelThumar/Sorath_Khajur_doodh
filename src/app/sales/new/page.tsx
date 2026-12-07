"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Minus,
  Plus,
  ArrowRight,
  RotateCcw,
  ShoppingBag,
  Gift,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { PRODUCTS } from "@/lib/constants";
import { addSale, generateId } from "@/lib/storage";
import {
  formatINR,
  getBusinessDateString,
  getCurrentTimeString,
} from "@/lib/format";

type QuantityMap = Record<string, string>;
type FreeMap = Record<string, boolean>;

const INITIAL_QUANTITIES: QuantityMap = Object.fromEntries(
  PRODUCTS.map((p) => [p.id, "0"])
);

const INITIAL_FREE: FreeMap = Object.fromEntries(
  PRODUCTS.map((p) => [p.id, false])
);

export default function NewSalesEntryPage() {
  const { user } = useAuth();

  const [quantities, setQuantities] = useState<QuantityMap>(INITIAL_QUANTITIES);
  const [freeItems, setFreeItems] = useState<FreeMap>(INITIAL_FREE);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const adjustQuantity = (productId: string, delta: number) => {
    setError(null);
    setSavedMessage(null);
    setQuantities((prev) => {
      const current = Number(prev[productId] ?? "0");
      const base = Number.isInteger(current) && current >= 0 ? current : 0;
      const next = Math.max(0, base + delta);
      if (next === 0) {
        setFreeItems((f) => ({ ...f, [productId]: false }));
      }
      return { ...prev, [productId]: String(next) };
    });
  };

  const handleQuantityChange = (productId: string, value: string) => {
    setError(null);
    setSavedMessage(null);
    setQuantities((prev) => ({ ...prev, [productId]: value }));
    const num = Number(value.trim());
    if (value.trim() === "" || num === 0) {
      setFreeItems((f) => ({ ...f, [productId]: false }));
    }
  };

  const toggleProduct = (productId: string) => {
    setError(null);
    setSavedMessage(null);
    setQuantities((prev) => {
      const current = Number(prev[productId] ?? "0");
      const next = current > 0 ? "0" : "1";
      if (next === "0") {
        setFreeItems((f) => ({ ...f, [productId]: false }));
      }
      return { ...prev, [productId]: next };
    });
  };

  const toggleFree = (productId: string) => {
    setError(null);
    setSavedMessage(null);
    setFreeItems((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const clearAll = () => {
    setQuantities(INITIAL_QUANTITIES);
    setFreeItems(INITIAL_FREE);
  };

  const selectedItems = PRODUCTS.map((product) => {
    const raw = (quantities[product.id] ?? "0").trim();
    const qty = raw === "" ? 0 : Number(raw);
    const isWhole = Number.isInteger(qty) && qty >= 0;
    const isSelected = isWhole && qty > 0;
    const isFree = isSelected && Boolean(freeItems[product.id]);
    const unitPrice = isFree ? 0 : product.price;
    return {
      product,
      raw: quantities[product.id] ?? "0",
      qty: isWhole ? qty : -1,
      isSelected,
      isFree,
      unitPrice,
      lineTotal: isSelected ? unitPrice * qty : 0,
    };
  });

  const hasInvalidInput = selectedItems.some((item) => item.qty < 0);
  const activeItems = selectedItems.filter((item) => item.isSelected);
  const grandTotal = activeItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const totalCount = activeItems.reduce((sum, item) => sum + item.qty, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);

    if (!user) return;
    if (hasInvalidInput) {
      setError("Quantity must be a whole number (0 or greater).");
      return;
    }
    if (activeItems.length === 0) {
      setError("Please select at least one item with quantity greater than 0.");
      return;
    }

    const currentDate = getBusinessDateString();
    const currentTime = getCurrentTimeString();
    const orderId = generateId("order");

    for (const item of activeItems) {
      addSale({
        orderId,
        product: item.product.name,
        price: item.unitPrice,
        quantity: item.qty,
        total: item.lineTotal,
        isFree: item.isFree,
        date: currentDate,
        time: currentTime,
        userName: user.name,
      });
    }

    const summaryText = activeItems
      .map(
        (item) =>
          `${item.qty} × ${item.product.name}${item.isFree ? " (Free)" : ""}`
      )
      .join(", ");

    setSavedMessage(
      `Saved ${summaryText} = ${formatINR(grandTotal)} (by ${user.name})`
    );
    clearAll();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl pb-28 lg:pb-6">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
              New Sales Entry
            </h1>
            <p className="text-xs sm:text-sm text-stone-500">
              Tap items to add · Date & time auto-saved under{" "}
              <span className="font-semibold text-stone-800">{user?.name}</span>
            </p>
          </div>
          <Link
            href="/sales/history"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            View History
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {savedMessage && (
          <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{savedMessage}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Fast Counter Product Grid */}
          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-800">
                Select Products & Quantities
              </span>
              {activeItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {selectedItems.map(({ product, raw, isSelected, isFree, lineTotal }) => (
                <div
                  key={product.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-all ${
                    isFree
                      ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500/20"
                      : isSelected
                        ? "border-amber-500 bg-amber-50/70 ring-1 ring-amber-500/20"
                        : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleProduct(product.id)}
                    className="flex items-start justify-between gap-2 text-left cursor-pointer"
                  >
                    <div>
                      <span
                        className={`block text-sm font-bold leading-snug ${
                          isFree
                            ? "text-emerald-950"
                            : isSelected
                              ? "text-amber-950"
                              : "text-stone-900"
                        }`}
                      >
                        {product.name}
                      </span>
                      <span className="mt-0.5 block text-xs font-medium text-stone-500">
                        {isFree ? (
                          <span className="line-through mr-1">
                            {formatINR(product.price)}
                          </span>
                        ) : (
                          `${formatINR(product.price)} each`
                        )}
                        {isFree && (
                          <span className="font-semibold text-emerald-700">
                            Free (₹0)
                          </span>
                        )}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold ${
                        isFree
                          ? "bg-emerald-600 text-white"
                          : isSelected
                            ? "bg-amber-600 text-white"
                            : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {isSelected ? formatINR(lineTotal) : formatINR(product.price)}
                    </span>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => adjustQuantity(product.id, -1)}
                      className="flex h-12 flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 active:scale-95 cursor-pointer"
                      aria-label={`Decrease ${product.name} quantity`}
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={raw}
                      onChange={(e) =>
                        handleQuantityChange(product.id, e.target.value)
                      }
                      aria-label={`${product.name} quantity`}
                      className="h-12 w-14 shrink-0 rounded-xl border border-stone-300 bg-white px-1 text-center text-base font-bold text-stone-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => adjustQuantity(product.id, 1)}
                      className="flex h-12 flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 active:scale-95 cursor-pointer"
                      aria-label={`Increase ${product.name} quantity`}
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>

                  {isSelected && (
                    <button
                      type="button"
                      onClick={() => toggleFree(product.id)}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        isFree
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-stone-200 bg-white text-stone-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300"
                      }`}
                    >
                      <Gift className="h-3.5 w-3.5" />
                      {isFree ? "Marked Free (₹0)" : "Mark as Free (₹0)"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right: Desktop / Tablet Sticky Order Summary */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
                <ShoppingBag className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-stone-900">
                  Order Summary
                </h2>
              </div>

              {activeItems.length === 0 ? (
                <p className="py-6 text-center text-sm text-stone-400">
                  Tap any product on the left to add it to the bill.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {activeItems.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-stone-700 font-medium">
                          {item.qty} × {item.product.name}
                        </span>
                        {item.isFree && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Free
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-stone-900">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-amber-800">
                    Total Amount
                  </span>
                  <span className="text-xs text-amber-700">
                    {activeItems.length} item{activeItems.length === 1 ? "" : "s"} ·{" "}
                    {totalCount} pcs
                  </span>
                </div>
                <span className="text-3xl font-extrabold tracking-tight text-amber-900">
                  {formatINR(grandTotal)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-amber-600 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-amber-700 active:bg-amber-800 cursor-pointer"
              >
                Save Sale Entry
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Sticky Bottom Checkout Bar */}
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur lg:hidden">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  {activeItems.length} item{activeItems.length === 1 ? "" : "s"} ·{" "}
                  {totalCount} pcs
                </span>
                <span className="text-2xl font-extrabold text-amber-900">
                  {formatINR(grandTotal)}
                </span>
              </div>
              <button
                type="submit"
                className="flex-1 max-w-xs rounded-xl bg-amber-600 px-5 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-amber-700 active:bg-amber-800 cursor-pointer"
              >
                Save Sale Entry
              </button>
            </div>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
