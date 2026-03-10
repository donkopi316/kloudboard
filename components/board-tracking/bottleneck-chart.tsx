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
import type { BottleneckItem } from "@/hooks/use-board-tracking-analytics";

interface BottleneckChartProps {
  data: BottleneckItem[];
}

export function BottleneckChart({ data }: BottleneckChartProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">
          Bottleneck Analysis
        </h3>
        <div className="flex items-center justify-center h-32 text-sm text-gray-400">
<<<<<<< HEAD
          No active cards to analyze
=======
          No completed cards to analyze
>>>>>>> dev
        </div>
      </div>
    );
  }

  const slowest = data.reduce((max, d) => (d.avgDays > max.avgDays ? d : max), data[0]);
  const chartHeight = data.length * 44 + 40;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">
        Bottleneck Analysis
      </h3>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
        >
          <XAxis
            type="number"
            hide
          />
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
<<<<<<< HEAD
            formatter={(value) => [`${value}d avg`, "Avg card age"]}
=======
            formatter={(value) => [`${value}d avg`, "Time in stage"]}
>>>>>>> dev
          />
          <Bar dataKey="avgDays" radius={[0, 4, 4, 0]} barSize={20}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="text-xs text-gray-500 mt-3">
        Slowest: <span className="font-medium text-gray-700">{slowest.name}</span> at {slowest.avgDays}d avg
      </p>
    </div>
  );
}
