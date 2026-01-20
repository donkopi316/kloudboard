"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Calendar,
  Filter,
  TrendingUp,
  TrendingDown,
  DollarSign,
  X,
  SlidersHorizontal,
} from "lucide-react";

export interface DashboardFilters {
  timePeriod: "7days" | "28days" | "90days" | "365days" | "lifetime" | "month" | "year" | "all";
  dataType: "all" | "income" | "expenses";
  viewMode: "default" | "compact" | "detailed";
  showTrends: boolean;
  showComparison: boolean;
}

interface DashboardFiltersBarProps {
  filters: DashboardFilters;
  onFiltersChange: (filters: DashboardFilters) => void;
  categories?: string[];
  onCategoryFilter?: (categories: string[]) => void;
}

export function DashboardFiltersBar({
  filters,
  onFiltersChange,
  categories = [],
  onCategoryFilter,
}: DashboardFiltersBarProps) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const handleFilterChange = (key: keyof DashboardFilters, value: any) => {
    onFiltersChange({
      ...filters,
      [key]: value,
    });
  };

  const handleCategoryToggle = (category: string) => {
    const updated = selectedCategories.includes(category)
      ? selectedCategories.filter(c => c !== category)
      : [...selectedCategories, category];
    
    setSelectedCategories(updated);
    onCategoryFilter?.(updated);
  };

  const clearAllFilters = () => {
    onFiltersChange({
      timePeriod: "month",
      dataType: "all",
      viewMode: "default",
      showTrends: true,
      showComparison: false,
    });
    setSelectedCategories([]);
    onCategoryFilter?.([]);
  };

  const activeFiltersCount = [
    filters.dataType !== "all",
    filters.viewMode !== "default",
    !filters.showTrends,
    filters.showComparison,
    selectedCategories.length > 0,
  ].filter(Boolean).length;

  const getPeriodLabel = (period: string) => {
    const labels: Record<string, string> = {
      "7days": "Last 7 days",
      "30days": "Last 30 days",
      "90days": "Last 90 days",
      "365days": "Last 365 days",
      "lifetime": "Lifetime",
      "month": "This Month",
      "year": "This Year",
      "all": "All Time",
    };
    return labels[period] || period;
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm space-y-3">
      {}
      <div className="flex flex-wrap items-center gap-3">
        {}
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-500" />
          <Select
            value={filters.timePeriod}
            onValueChange={(value) => handleFilterChange("timePeriod", value)}
          >
            <SelectTrigger className="w-[160px] h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7days">Last 7 days</SelectItem>
              <SelectItem value="30days">Last 30 days</SelectItem>
              <SelectItem value="90days">Last 90 days</SelectItem>
              <SelectItem value="365days">Last 365 days</SelectItem>
              <SelectItem value="lifetime">Lifetime</SelectItem>
              <div className="border-t my-1"></div>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {}
        <Select
          value={filters.dataType}
          onValueChange={(value) => handleFilterChange("dataType", value as any)}
        >
          <SelectTrigger className="w-[140px] h-9">
            <SelectValue placeholder="Data Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Data</SelectItem>
            <SelectItem value="income">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                Income Only
              </div>
            </SelectItem>
            <SelectItem value="expenses">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-pink-600" />
                Expenses Only
              </div>
            </SelectItem>
          </SelectContent>
        </Select>

        {}
        <Select
          value={filters.viewMode}
          onValueChange={(value) => handleFilterChange("viewMode", value as any)}
        >
          <SelectTrigger className="w-[130px] h-9">
            <SelectValue placeholder="View" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Default</SelectItem>
            <SelectItem value="compact">Compact</SelectItem>
            <SelectItem value="detailed">Detailed</SelectItem>
          </SelectContent>
        </Select>

        {}
        <Popover open={isFilterOpen} onOpenChange={setIsFilterOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 gap-2 relative"
            >
              <SlidersHorizontal className="h-4 w-4" />
              More Filters
              {activeFiltersCount > 0 && (
                <Badge
                  variant="default"
                  className="ml-1 px-1.5 py-0 h-5 min-w-[20px] text-xs"
                >
                  {activeFiltersCount}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80" align="end">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Advanced Filters</h4>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAllFilters}
                  className="h-7 text-xs"
                >
                  Clear All
                </Button>
              </div>

              {}
              <div className="space-y-3">
                <Label className="text-xs font-medium text-gray-700">
                  Display Options
                </Label>
                
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="showTrends"
                    checked={filters.showTrends}
                    onCheckedChange={(checked) =>
                      handleFilterChange("showTrends", checked)
                    }
                  />
                  <label
                    htmlFor="showTrends"
                    className="text-sm text-gray-700 cursor-pointer"
                  >
                    Show trend indicators
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="showComparison"
                    checked={filters.showComparison}
                    onCheckedChange={(checked) =>
                      handleFilterChange("showComparison", checked)
                    }
                  />
                  <label
                    htmlFor="showComparison"
                    className="text-sm text-gray-700 cursor-pointer"
                  >
                    Enable period comparison
                  </label>
                </div>
              </div>

              {}
              {categories.length > 0 && (
                <>
                  <div className="border-t pt-3">
                    <Label className="text-xs font-medium text-gray-700 mb-2 block">
                      Filter by Category
                    </Label>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto">
                      {categories.map((category) => (
                        <div key={category} className="flex items-center space-x-2">
                          <Checkbox
                            id={`category-${category}`}
                            checked={selectedCategories.includes(category)}
                            onCheckedChange={() => handleCategoryToggle(category)}
                          />
                          <label
                            htmlFor={`category-${category}`}
                            className="text-sm text-gray-700 cursor-pointer flex-1"
                          >
                            {category}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {}
        {activeFiltersCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="h-9 text-gray-600 hover:text-gray-900"
          >
            <X className="h-4 w-4 mr-1" />
            Clear
          </Button>
        )}
      </div>

      {}
      {(filters.dataType !== "all" || 
        filters.viewMode !== "default" || 
        selectedCategories.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
          <span className="text-xs font-medium text-gray-500">Active:</span>
          
          {filters.dataType !== "all" && (
            <Badge variant="secondary" className="gap-1">
              {filters.dataType === "income" ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {filters.dataType === "income" ? "Income" : "Expenses"}
              <button
                onClick={() => handleFilterChange("dataType", "all")}
                className="ml-1 hover:bg-gray-300 rounded-full"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}

          {filters.viewMode !== "default" && (
            <Badge variant="secondary" className="gap-1">
              {filters.viewMode}
              <button
                onClick={() => handleFilterChange("viewMode", "default")}
                className="ml-1 hover:bg-gray-300 rounded-full"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}

          {selectedCategories.map((category) => (
            <Badge key={category} variant="secondary" className="gap-1">
              {category}
              <button
                onClick={() => handleCategoryToggle(category)}
                className="ml-1 hover:bg-gray-300 rounded-full"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
