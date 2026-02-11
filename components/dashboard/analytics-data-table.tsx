"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SocialPlatform, PLATFORM_CONFIGS } from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Download,
  Columns,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Users,
  DollarSign,
  Clock,
  Heart,
  MessageCircle,
  Share2,
} from "lucide-react";
import { SiYoutube, SiInstagram, SiTiktok, SiFacebook, SiX } from "react-icons/si";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Column {
  id: string;
  label: string;
  accessor: string;
  format?: (value: any) => string;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  icon?: React.ReactNode;
}

const COLUMNS: Column[] = [
  { id: "date", label: "Date", accessor: "date", sortable: true, align: "left" },
  { id: "platform", label: "Platform", accessor: "platform", sortable: true, align: "left" },
  { id: "views", label: "Views", accessor: "total_views", sortable: true, align: "right", icon: <Eye className="h-3 w-3" /> },
  { id: "subscribers", label: "Subscribers", accessor: "subscribers_count", sortable: true, align: "right", icon: <Users className="h-3 w-3" /> },
  { id: "revenue", label: "Revenue", accessor: "estimated_revenue", sortable: true, align: "right", icon: <DollarSign className="h-3 w-3" /> },
  { id: "watch_hours", label: "Watch Hours", accessor: "total_watch_hours", sortable: true, align: "right", icon: <Clock className="h-3 w-3" /> },
  { id: "likes", label: "Likes", accessor: "likes_count", sortable: true, align: "right", icon: <Heart className="h-3 w-3" /> },
  { id: "comments", label: "Comments", accessor: "comments_count", sortable: true, align: "right", icon: <MessageCircle className="h-3 w-3" /> },
  { id: "shares", label: "Shares", accessor: "shares_count", sortable: true, align: "right", icon: <Share2 className="h-3 w-3" /> },
];

interface AnalyticsDataTableProps {
  data: any[];
  platforms: SocialPlatform[];
}

const platformIcons: Record<SocialPlatform, React.ReactNode> = {
  youtube: <SiYoutube className="h-4 w-4 text-red-600" />,
  instagram: <SiInstagram className="h-4 w-4 text-pink-600" />,
  tiktok: <SiTiktok className="h-4 w-4" />,
  facebook: <SiFacebook className="h-4 w-4 text-blue-600" />,
  twitter: <SiX className="h-4 w-4" />,
};

export function AnalyticsDataTable({ data, platforms }: AnalyticsDataTableProps) {
  const [search, setSearch] = useState("");
  const [sortColumn, setSortColumn] = useState<string>("date");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    "date", "platform", "views", "subscribers", "revenue", "likes"
  ]);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(0);
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | "all">("all");

  const flattenedData = useMemo(() => {
    const rows: any[] = [];
    
    data.forEach((item) => {
      platforms.forEach((platform) => {
        if (item[platform]) {
          rows.push({
            date: item.date,
            platform,
            ...item[platform],
          });
        }
      });
    });

    return rows;
  }, [data, platforms]);

  const filteredData = useMemo(() => {
    return flattenedData.filter((row) => {
      if (platformFilter !== "all" && row.platform !== platformFilter) {
        return false;
      }

      if (search) {
        const searchLower = search.toLowerCase();
        const dateStr = format(new Date(row.date), "MMM d, yyyy").toLowerCase();
        const platformName = PLATFORM_CONFIGS[row.platform as SocialPlatform]?.name.toLowerCase() || "";
        
        return dateStr.includes(searchLower) || platformName.includes(searchLower);
      }

      return true;
    });
  }, [flattenedData, search, platformFilter]);

  const sortedData = useMemo(() => {
    const sorted = [...filteredData].sort((a, b) => {
      let aVal = a[sortColumn] || 0;
      let bVal = b[sortColumn] || 0;

      if (sortColumn === "date") {
        aVal = new Date(aVal).getTime();
        bVal = new Date(bVal).getTime();
      }

      if (sortColumn === "platform") {
        aVal = PLATFORM_CONFIGS[aVal as SocialPlatform]?.name || "";
        bVal = PLATFORM_CONFIGS[bVal as SocialPlatform]?.name || "";
      }

      if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return sorted;
  }, [filteredData, sortColumn, sortDirection]);

  const paginatedData = useMemo(() => {
    const start = currentPage * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize]);

  const totalPages = Math.ceil(sortedData.length / pageSize);

  const handleSort = (columnId: string) => {
    if (sortColumn === columnId) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(columnId);
      setSortDirection("desc");
    }
  };

  const toggleColumn = (columnId: string) => {
    setVisibleColumns((prev) => {
      if (prev.includes(columnId)) {
        return prev.length > 2 ? prev.filter((c) => c !== columnId) : prev;
      }
      return [...prev, columnId];
    });
  };

  const formatCellValue = (column: Column, value: any, row: any) => {
    if (column.id === "date") {
      return format(new Date(value), "MMM d, yyyy");
    }
    if (column.id === "platform") {
      return (
        <div className="flex items-center gap-2">
          {platformIcons[value as SocialPlatform]}
          <span>{PLATFORM_CONFIGS[value as SocialPlatform]?.name}</span>
        </div>
      );
    }
    if (column.id === "revenue") {
      const formatted = `$${(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      if (row?.platform && PLATFORM_CONFIGS[row.platform as SocialPlatform]?.revenueIsEstimated) {
        return (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-help underline decoration-dotted decoration-muted-foreground/50">
                {formatted}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <p>Our estimate (not provided by X)</p>
            </TooltipContent>
          </Tooltip>
        );
      }
      return formatted;
    }
    if (column.id === "watch_hours") {
      return `${(value || 0).toLocaleString()} hrs`;
    }
    return (value || 0).toLocaleString();
  };

  const exportToCSV = () => {
    const headers = visibleColumns.map((colId) => {
      const col = COLUMNS.find((c) => c.id === colId);
      return col?.label || colId;
    });

    const rows = sortedData.map((row) => {
      return visibleColumns.map((colId) => {
        const col = COLUMNS.find((c) => c.id === colId);
        if (!col) return "";
        
        const value = row[col.accessor];
        if (colId === "date") return format(new Date(value), "yyyy-MM-dd");
        if (colId === "platform") return PLATFORM_CONFIGS[value as SocialPlatform]?.name || value;
        return value || 0;
      });
    });

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analytics-data-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
  };

  const totals = useMemo(() => {
    const result: Record<string, number> = {};
    
    COLUMNS.forEach((col) => {
      if (["date", "platform"].includes(col.id)) return;
      
      result[col.id] = sortedData.reduce((sum, row) => {
        return sum + (row[col.accessor] || 0);
      }, 0);
    });

    return result;
  }, [sortedData]);

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-semibold tracking-tight">Data Explorer</CardTitle>
            <CardDescription>
              {sortedData.length} records • Click headers to sort
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportToCSV} className="gap-2">
              <Download className="h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-4">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by date or platform..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(0);
              }}
              className="pl-9 h-9"
            />
          </div>

          <Select
            value={platformFilter}
            onValueChange={(v) => {
              setPlatformFilter(v as SocialPlatform | "all");
              setCurrentPage(0);
            }}
          >
            <SelectTrigger className="w-[150px] h-9">
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Platforms</SelectItem>
              {platforms.map((platform) => (
                <SelectItem key={platform} value={platform}>
                  <div className="flex items-center gap-2">
                    {platformIcons[platform]}
                    {PLATFORM_CONFIGS[platform]?.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2 h-9">
                <Columns className="h-4 w-4" />
                Columns
                <Badge variant="secondary" className="ml-1 h-5 px-1.5">
                  {visibleColumns.length}
                </Badge>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {COLUMNS.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={visibleColumns.includes(column.id)}
                  onCheckedChange={() => toggleColumn(column.id)}
                >
                  <div className="flex items-center gap-2">
                    {column.icon}
                    {column.label}
                  </div>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Select value={pageSize.toString()} onValueChange={(v) => setPageSize(parseInt(v))}>
            <SelectTrigger className="w-[100px] h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10 rows</SelectItem>
              <SelectItem value="25">25 rows</SelectItem>
              <SelectItem value="50">50 rows</SelectItem>
              <SelectItem value="100">100 rows</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        <div className="rounded-lg border border-border/50 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                {COLUMNS.filter((col) => visibleColumns.includes(col.id)).map((column) => (
                  <TableHead
                    key={column.id}
                    className={cn(
                      "h-11 px-4 font-medium",
                      column.align === "right" && "text-right",
                      column.align === "center" && "text-center",
                      column.sortable && "cursor-pointer select-none hover:bg-muted/50 transition-colors"
                    )}
                    onClick={() => column.sortable && handleSort(column.id)}
                  >
                    <div className={cn(
                      "flex items-center gap-1.5",
                      column.align === "right" && "justify-end",
                      column.align === "center" && "justify-center"
                    )}>
                      {column.icon}
                      <span>{column.label}</span>
                      {column.sortable && (
                        <span className="ml-1">
                          {sortColumn === column.id ? (
                            sortDirection === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-30" />
                          )}
                        </span>
                      )}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.length > 0 ? (
                <>
                  {paginatedData.map((row, idx) => (
                    <TableRow key={`${row.date}-${row.platform}-${idx}`} className="hover:bg-muted/20">
                      {COLUMNS.filter((col) => visibleColumns.includes(col.id)).map((column) => (
                        <TableCell
                          key={column.id}
                          className={cn(
                            "px-4 py-3",
                            column.align === "right" && "text-right font-mono",
                            column.align === "center" && "text-center"
                          )}
                        >
                          {formatCellValue(column, row[column.accessor], row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/20 font-medium border-t-2">
                    {COLUMNS.filter((col) => visibleColumns.includes(col.id)).map((column) => (
                      <TableCell
                        key={column.id}
                        className={cn(
                          "px-4 py-3",
                          column.align === "right" && "text-right font-mono",
                          column.align === "center" && "text-center"
                        )}
                      >
                        {column.id === "date" ? (
                          <span className="text-muted-foreground">Total</span>
                        ) : column.id === "platform" ? (
                          <span className="text-muted-foreground">{sortedData.length} records</span>
                        ) : column.id === "revenue" ? (
                          `$${totals[column.id]?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        ) : column.id === "watch_hours" ? (
                          `${totals[column.id]?.toLocaleString()} hrs`
                        ) : (
                          totals[column.id]?.toLocaleString()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                </>
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={visibleColumns.length}
                    className="h-32 text-center text-muted-foreground"
                  >
                    No data found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4">
            <p className="text-sm text-muted-foreground">
              Showing {currentPage * pageSize + 1} to {Math.min((currentPage + 1) * pageSize, sortedData.length)} of {sortedData.length}
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage(0)}
                disabled={currentPage === 0}
              >
                <ChevronsLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                disabled={currentPage === 0}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-3 text-sm">
                Page {currentPage + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={currentPage >= totalPages - 1}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage(totalPages - 1)}
                disabled={currentPage >= totalPages - 1}
              >
                <ChevronsRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
