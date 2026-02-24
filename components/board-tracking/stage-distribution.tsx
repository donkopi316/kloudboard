"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { StageDistributionItem } from "@/hooks/use-board-tracking-analytics";

interface StageDistributionProps {
  data: StageDistributionItem[];
}

export function StageDistribution({ data }: StageDistributionProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">
          Stage Distribution
        </h3>
        <div className="flex items-center justify-center h-32 text-sm text-gray-400">
          No active cards
        </div>
      </div>
    );
  }

  const largest = data.reduce((max, d) => (d.count > max.count ? d : max), data[0]);
  const chartHeight = data.length * 44 + 40;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">
        Stage Distribution
      </h3>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
        >
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="name"
            width={100}
            tick={{ fontSize: 12, fill: "#6b7280" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 8,
              border: "1px solid #e5e7eb",
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              fontSize: 12,
            }}
            formatter={(value) => [`${value} cards`, "Count"]}
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="text-xs text-gray-500 mt-3">
        Largest: <span className="font-medium text-gray-700">{largest.name}</span> with {largest.count} items
      </p>
    </div>
  );
}
