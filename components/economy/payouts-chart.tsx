 "use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface PayoutsChartProps {
  chartData: Array<{ month: string; paid: number; pending: number }>;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function PayoutsChart({ chartData }: PayoutsChartProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div className="h-full w-full rounded-xl bg-gray-50 animate-pulse" />
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={chartData} barCategoryGap="20%">
        <XAxis
          dataKey="month"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 10, fill: "#9CA3AF" }}
          dy={8}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 10, fill: "#9CA3AF" }}
          tickFormatter={(v: number) => `$${v}`}
          width={45}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "#fff",
            border: "1px solid #E4E7EB",
            borderRadius: 12,
            fontSize: 12,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          }}
          formatter={(value: number | undefined, name?: string) => [
            formatCurrency(value ?? 0),
            name === "paid" ? "Paid" : "Pending",
          ]}
          cursor={{ fill: "rgba(0,0,0,0.03)" }}
        />
        <Bar dataKey="paid" stackId="a" fill="#3B82F6" radius={[0, 0, 0, 0]} />
        <Bar
          dataKey="pending"
          stackId="a"
          fill="#E5E7EB"
          radius={[3, 3, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

