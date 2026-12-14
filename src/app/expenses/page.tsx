"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Wallet,
  PlusCircle,
  Search,
  RotateCcw,
  Pencil,
  Trash2,
  X,
  Download,
  CheckCircle2,
  CalendarDays,
  CalendarRange,
  Receipt,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import * as XLSX from "xlsx";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ExpenseEntry } from "@/types";
import { DEFAULT_USERS, EXPENSE_CATEGORIES } from "@/lib/constants";
import {
  addExpense,
  deleteExpense,
  getExpenses,
  getServerEmptyExpenses,
  subscribeStorage,
  syncFromSupabase,
  updateExpense,
} from "@/lib/storage";
import {
  formatDisplayDate,
  formatDisplayTime,
  formatINR,
  getBusinessDateString,
  getCurrentTimeString,
} from "@/lib/format";

const ITEMS_PER_PAGE = 20;

export default function ExpensesPage() {
  const { user } = useAuth();
  const expenses = useSyncExternalStore(
    subscribeStorage,
    getExpenses,
    getServerEmptyExpenses
  );

  useEffect(() => {
    void syncFromSupabase();
  }, []);

  // Add form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => getBusinessDateString());
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Filter state
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<ExpenseEntry | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deletingEntry, setDeletingEntry] = useState<ExpenseEntry | null>(null);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== "all" && exp.category !== categoryFilter)
        return false;
      if (userFilter !== "all" && exp.userName !== userFilter) return false;
      if (startDate && exp.date < startDate) return false;
      if (endDate && exp.date > endDate) return false;
      if (q) {
        const hay =
          `${exp.title} ${exp.category} ${exp.notes ?? ""} ${exp.userName} ${exp.date} ${exp.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, search, categoryFilter, userFilter, startDate, endDate]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredExpenses.length / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedExpenses = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredExpenses.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredExpenses, safePage]);

  const metrics = useMemo(() => {
    const businessToday = getBusinessDateString();
    const monthPrefix = businessToday.slice(0, 7);

    const filteredTotal = filteredExpenses.reduce(
      (sum, e) => sum + e.amount,
      0
    );
    const todayTotal = expenses
      .filter((e) => e.date === businessToday)
      .reduce((sum, e) => sum + e.amount, 0);
    const monthTotal = expenses
      .filter((e) => e.date.startsWith(monthPrefix))
      .reduce((sum, e) => sum + e.amount, 0);

    return {
      filteredTotal,
      todayTotal,
      monthTotal,
      count: filteredExpenses.length,
    };
  }, [filteredExpenses, expenses]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedMessage(null);

    if (!user) return;
    const trimmedTitle = title.trim();
    const parsedAmount = Number(amount);

    if (!trimmedTitle) {
      setFormError("Please enter an expense title.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Amount must be greater than 0.");
      return;
    }
    if (!date) {
      setFormError("Please select a valid date.");
      return;
    }

    const currentTime = getCurrentTimeString();
    addExpense({
      title: trimmedTitle,
      category,
      amount: parsedAmount,
      notes: notes.trim() || undefined,
      date,
      time: currentTime,
      userName: user.name,
    });

    setSavedMessage(
      `Added expense "${trimmedTitle}" (${formatINR(parsedAmount)}) under ${category}.`
    );
    setTitle("");
    setAmount("");
    setNotes("");
    setDate(getBusinessDateString());
  };

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setUserFilter("all");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const openEditModal = (entry: ExpenseEntry) => {
    setEditingEntry(entry);
    setEditTitle(entry.title);
    setEditCategory(entry.category);
    setEditAmount(String(entry.amount));
    setEditDate(entry.date);
    setEditTime(entry.time);
    setEditNotes(entry.notes ?? "");
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;

    const trimmedTitle = editTitle.trim();
    const parsedAmount = Number(editAmount);

    if (!trimmedTitle) {
      setEditError("Expense title cannot be empty.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEditError("Amount must be greater than 0.");
      return;
    }

    updateExpense({
      ...editingEntry,
      title: trimmedTitle,
      category: editCategory,
      amount: parsedAmount,
      date: editDate,
      time: editTime,
      notes: editNotes.trim() || undefined,
    });
    setEditingEntry(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingEntry) return;
    deleteExpense(deletingEntry.id);
    setDeletingEntry(null);
  };

  const handleExportExcel = () => {
    if (expenses.length === 0) return;

    const rows = expenses.map((exp) => ({
      Date: formatDisplayDate(exp.date),
      Time: formatDisplayTime(exp.time),
      Title: exp.title,
      Category: exp.category,
      "Amount (INR)": exp.amount,
      Notes: exp.notes ?? "",
      User: exp.userName,
      "Created At": exp.createdAt,
    }));

    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 12 },
      { wch: 10 },
      { wch: 28 },
      { wch: 20 },
      { wch: 14 },
      { wch: 30 },
      { wch: 12 },
      { wch: 24 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Expenses");
    XLSX.writeFile(
      workbook,
      `sorath-khajur-doodh-expenses-${getBusinessDateString()}.xlsx`
    );
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Expenses
            </h1>
            <p className="text-sm text-stone-500">
              Track all shop purchases, raw materials, and daily expenses
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={expenses.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-xs transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-500">
                Filtered Expenses
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50">
                <Wallet className="h-5 w-5 text-amber-700" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-stone-900">
              {formatINR(metrics.filteredTotal)}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-500">
                Today&apos;s Expenses
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50">
                <CalendarDays className="h-5 w-5 text-orange-700" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-stone-900">
              {formatINR(metrics.todayTotal)}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-500">
                This Month
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50">
                <CalendarRange className="h-5 w-5 text-purple-700" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-stone-900">
              {formatINR(metrics.monthTotal)}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-500">
                Total Entries
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50">
                <Receipt className="h-5 w-5 text-blue-700" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-stone-900">
              {metrics.count}
            </p>
          </div>
        </div>

        {/* Add Expense Form */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-stone-900">
            <PlusCircle className="h-5 w-5 text-amber-600" />
            Add New Expense
          </h2>

          {savedMessage && (
            <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>{savedMessage}</span>
            </div>
          )}

          {formError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm font-medium text-red-700">
              {formError}
            </div>
          )}

          <form
            onSubmit={handleAddExpense}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Expense Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFormError(null);
                  setSavedMessage(null);
                }}
                placeholder="e.g. Fresh Milk 20L, Khajur Box"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Amount (₹)
              </label>
              <input
                type="number"
                min={1}
                step="any"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setFormError(null);
                  setSavedMessage(null);
                }}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
                required
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="h-10 w-full rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 active:bg-amber-800 cursor-pointer"
              >
                Save Expense
              </button>
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes (vendor name, bill ref, details...)"
                className="h-10 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 text-sm text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>
          </form>
        </div>

        {/* Search & Filters */}
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search title, notes, user..."
                className="h-10 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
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
          {paginatedExpenses.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-400">
              No expense entries found.
            </div>
          ) : (
            paginatedExpenses.map((exp) => (
              <div
                key={exp.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {exp.title}
                    </p>
                    <p className="text-xs text-stone-500">
                      {formatDisplayDate(exp.date)} ·{" "}
                      {formatDisplayTime(exp.time)}
                    </p>
                    {exp.notes && (
                      <p className="mt-1 text-xs text-stone-500">{exp.notes}</p>
                    )}
                  </div>
                  <span className="text-base font-extrabold text-amber-800">
                    {formatINR(exp.amount)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-stone-100 pt-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                      {exp.category}
                    </span>
                    <span className="inline-flex rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                      {exp.userName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(exp)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-amber-700 cursor-pointer"
                      title="Edit expense"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEntry(exp)}
                      className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Delete expense"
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
                  <th className="px-4 py-3.5">Title</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">User</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {paginatedExpenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-stone-400"
                    >
                      No expense entries found.
                    </td>
                  </tr>
                ) : (
                  paginatedExpenses.map((exp) => (
                    <tr
                      key={exp.id}
                      className="transition-colors hover:bg-amber-50/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-stone-700">
                        {formatDisplayDate(exp.date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-500">
                        {formatDisplayTime(exp.time)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-stone-900">
                          {exp.title}
                        </p>
                        {exp.notes && (
                          <p className="text-xs text-stone-500">{exp.notes}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          {exp.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-amber-800">
                        {formatINR(exp.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                          {exp.userName}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(exp)}
                            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-amber-700 cursor-pointer"
                            title="Edit expense"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEntry(exp)}
                            className="rounded-lg p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Delete expense"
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
        {filteredExpenses.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
            <p className="text-xs sm:text-sm text-stone-600">
              Showing{" "}
              <span className="font-semibold text-stone-900">
                {(safePage - 1) * ITEMS_PER_PAGE + 1}
              </span>
              –
              <span className="font-semibold text-stone-900">
                {Math.min(safePage * ITEMS_PER_PAGE, filteredExpenses.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-stone-900">
                {filteredExpenses.length}
              </span>{" "}
              entries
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
              <span className="text-xs sm:text-sm font-semibold text-stone-700 px-1">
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

      {/* Edit Expense Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                Edit Expense Entry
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
                  Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => {
                    setEditTitle(e.target.value);
                    setEditError(null);
                  }}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={editAmount}
                  onChange={(e) => {
                    setEditAmount(e.target.value);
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

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional notes"
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                />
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
      {deletingEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-stone-900">
              Delete Expense Entry?
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-stone-900">
                {deletingEntry.title}
              </span>{" "}
              ({formatINR(deletingEntry.amount)}) from{" "}
              {formatDisplayDate(deletingEntry.date)}? This action cannot be
              undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingEntry(null)}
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
