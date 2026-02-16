interface ExportItem {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_name?: string;
  [key: string]: unknown;
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function formatCurrency(amount: number) {
  return amount.toFixed(2);
}

function escapeCSV(value: string) {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportItemsToCSV(
  items: ExportItem[],
  type: "income" | "expense" | "payout",
  filename?: string,
) {
  const headers = ["Date", "Name", "Category", "Amount"];
  const rows = items.map((item) => [
    formatDate(item.date),
    escapeCSV(item.name),
    escapeCSV(item.category_name || ""),
    formatCurrency(item.amount),
  ]);

  // Total row
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  rows.push(["", "", "Total", formatCurrency(total)]);

  const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().split("T")[0];
  link.href = url;
  link.download = filename || `${type}-export-${date}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
