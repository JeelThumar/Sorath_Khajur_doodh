"use client";

import React from "react";
import { ChartDatum } from "@/types";
import { formatINR } from "@/lib/format";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function ChartCard({ title, subtitle, children }: ChartCardProps) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-stone-900">{title}</h3>
        {subtitle && <p className="text-xs text-stone-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function EmptyChart({ message = "No sales data for this period" }: { message?: string }) {
  return (
    <div className="flex h-48 items-center justify-center rounded-xl bg-stone-50 text-sm text-stone-400">
      {message}
    </div>
  );
}

export function VerticalBarChart({
  data,
  isCurrency = true,
  colorClass = "bg-amber-500",
}: {
  data: ChartDatum[];
  isCurrency?: boolean;
  colorClass?: string;
}) {
  const hasValues = data.some((d) => d.value > 0);
  if (data.length === 0 || !hasValues) return <EmptyChart />;

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="flex h-52 items-end gap-2 pt-6 overflow-x-auto pb-1">
      {data.map((item) => {
        const pct = Math.max((item.value / max) * 100, item.value > 0 ? 6 : 0);
        const formatted = isCurrency ? formatINR(item.value) : String(item.value);
        return (
          <div
            key={item.label}
            className="group relative flex min-w-[42px] flex-1 flex-col items-center h-full justify-end"
          >
            <span className="mb-1 text-[11px] font-semibold text-stone-700 whitespace-nowrap">
              {item.value > 0 ? formatted : ""}
            </span>
            <div className="flex w-full max-w-[44px] flex-1 items-end">
              <div
                className={`w-full rounded-t-lg transition-all duration-300 ${colorClass} group-hover:opacity-85`}
                style={{ height: `${pct}%` }}
                title={`${item.subLabel ?? item.label}: ${formatted}`}
              />
            </div>
            <span
              className="mt-2 w-full truncate text-center text-[11px] font-medium text-stone-500"
              title={item.subLabel ?? item.label}
            >
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function HorizontalBarChart({
  data,
  isCurrency = true,
  barColor = "bg-amber-600",
}: {
  data: ChartDatum[];
  isCurrency?: boolean;
  barColor?: string;
}) {
  const hasValues = data.some((d) => d.value > 0);
  if (data.length === 0 || !hasValues) return <EmptyChart />;

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-3">
      {data.map((item) => {
        const pct = Math.round((item.value / max) * 100);
        const formatted = isCurrency
          ? formatINR(item.value)
          : `${item.value} pcs`;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-medium text-stone-700 truncate pr-2">
                {item.label}
              </span>
              <span className="font-semibold text-stone-900 shrink-0">
                {formatted}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TrendLineChart({ data }: { data: ChartDatum[] }) {
  const hasValues = data.some((d) => d.value > 0);
  if (data.length === 0 || !hasValues) return <EmptyChart />;

  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 24;
  const max = Math.max(...data.map((d) => d.value), 1);

  const points = data.map((d, i) => {
    const x =
      data.length === 1
        ? width / 2
        : padX + (i / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - (d.value / max) * (height - padY * 2);
    return { x, y, ...d };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `${points[0].x},${height - padY} ${polylinePoints} ${
    points[points.length - 1].x
  },${height - padY}`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-48 w-full min-w-[340px]"
        role="img"
        aria-label="Daily sales trend"
      >
        <defs>
          <linearGradient id="kdTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#e7e5e4"
          strokeWidth="1"
        />

        <polygon points={areaPoints} fill="url(#kdTrendFill)" />
        <polyline
          fill="none"
          stroke="#d97706"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />

        {points.map((p) => (
          <g key={p.label}>
            <circle
              cx={p.x}
              cy={p.y}
              r="4.5"
              fill="#ffffff"
              stroke="#b45309"
              strokeWidth="2.5"
            >
              <title>{`${p.subLabel ?? p.label}: ${formatINR(p.value)}`}</title>
            </circle>
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-stone-500 text-[10px]"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
