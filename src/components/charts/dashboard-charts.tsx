"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DailyCollection, SeriesPoint } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const AXIS = { fontSize: 11, fill: "#64748b" } as const;

function compact(value: number, symbol: string) {
  if (Math.abs(value) >= 1000) {
    return `${symbol} ${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  }
  return `${symbol} ${value.toFixed(0)}`;
}

function tooltipStyle() {
  return {
    borderRadius: 12,
    border: "1px solid #e2e8f0",
    boxShadow: "0 12px 32px -16px rgba(16,37,68,0.35)",
    fontSize: 12,
  } as const;
}

export function CollectionsChart({
  data,
  symbol,
}: {
  data: DailyCollection[];
  symbol: string;
}) {
  const chartData = data.map((point) => ({
    label: formatDate(point.day, { day: "2-digit", month: "short" }),
    amount: Number(point.amount),
    count: Number(point.count),
  }));

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="collectionsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2559eb" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#2559eb" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(value: number) => compact(value, symbol)}
          />
          <Tooltip
            contentStyle={tooltipStyle()}
            formatter={(value) => [
              `${symbol} ${Number(value ?? 0).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
              "Cobrado",
            ]}
            labelFormatter={(label) => `Día ${label}`}
          />
          <Area
            type="monotone"
            dataKey="amount"
            name="Cobrado"
            stroke="#2559eb"
            strokeWidth={2.5}
            fill="url(#collectionsFill)"
            dot={{ r: 2.5, fill: "#2559eb", strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EvolutionChart({
  data,
  symbol,
}: {
  data: SeriesPoint[];
  symbol: string;
}) {
  const chartData = data.map((point) => ({
    label: formatDate(point.week_start, { day: "2-digit", month: "short" }),
    Cobrado: Number(point.collected),
    Capital: Number(point.capital),
    Ganancia: Number(point.profit),
  }));

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(value: number) => compact(value, symbol)}
          />
          <Tooltip
            contentStyle={tooltipStyle()}
            formatter={(value, name) => [
              `${symbol} ${Number(value ?? 0).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
              String(name ?? ""),
            ]}
            labelFormatter={(label) => `Semana del ${label}`}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          <Bar dataKey="Cobrado" fill="#2559eb" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="Capital" fill="#7f9dc8" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="Ganancia" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
