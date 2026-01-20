"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { Layout } from "react-grid-layout";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";
import { useAuth } from "@/contexts/auth-context";
interface DashboardLayoutContextType {
  layout: Layout[];
  hiddenWidgets: string[];
  isEditMode: boolean;
  filters: DashboardFilters;
  setLayout: (layout: Layout[]) => void;
  toggleWidget: (widgetId: string) => void;
  setEditMode: (enabled: boolean) => void;
  setFilters: (filters: DashboardFilters) => void;
  saveLayout: () => Promise<void>;
  saveFilters: () => Promise<void>;
  resetLayout: () => void;
  loading: boolean;
}

const DashboardLayoutContext = createContext<DashboardLayoutContextType | undefined>(undefined);

const DEFAULT_LAYOUT: Layout[] = [
  { i: "metrics-overview", x: 0, y: 0, w: 6, h: 4, minW: 4, minH: 4 },
  { i: "financial-graph", x: 6, y: 0, w: 6, h: 8, minW: 6, minH: 6 },
  { i: "recent-transactions", x: 0, y: 4, w: 6, h: 6, minW: 6, minH: 4 },
];

const DEFAULT_FILTERS: DashboardFilters = {
  timePeriod: "28days",
  dataType: "all",
  viewMode: "default",
  showTrends: true,
  showComparison: false,
};

export function DashboardLayoutProvider({ children }: { children: ReactNode }) {
  const [layout, setLayout] = useState<Layout[]>(DEFAULT_LAYOUT);
  const [hiddenWidgets, setHiddenWidgets] = useState<string[]>([]);
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [isEditMode, setIsEditMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function loadLayout() {
      const user = useAuth();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("dashboard_preferences")
        .select("layout, hidden_widgets, filters")
        .eq("user_id", user.user.id)
        .single();

      if (data && !error) {
        if (data.layout && Array.isArray(data.layout) && data.layout.length > 0) {
          setLayout(data.layout);
        }
        if (data.hidden_widgets) {
          setHiddenWidgets(data.hidden_widgets);
        }
        if (data.filters) {
          setFilters({ ...DEFAULT_FILTERS, ...data.filters });
        }
      }

      setLoading(false);
    }

    loadLayout();
  }, [supabase]);

  const saveLayout = async () => {
    const user = useAuth();
    if (!user) return;

    const { error } = await supabase
      .from("dashboard_preferences")
      .upsert({
        user_id: user.user.id,
        layout,
        hidden_widgets: hiddenWidgets,
        filters,
      }, {
        onConflict: "user_id",
      });

    if (error) {
      console.error("Failed to save layout:", error);
    }
  };

  const toggleWidget = (widgetId: string) => {
    setHiddenWidgets(prev => {
      if (prev.includes(widgetId)) {
        return prev.filter(id => id !== widgetId);
      } else {
        return [...prev, widgetId];
      }
    });
  };

  const saveFilters = async () => {
    const user = useAuth();
    if (!user) return;

    const { error } = await supabase
      .from("dashboard_preferences")
      .upsert({
        user_id: user.user.id,
        layout,
        hidden_widgets: hiddenWidgets,
        filters,
      }, {
        onConflict: "user_id",
      });

    if (error) {
      console.error("Failed to save filters:", error);
    }
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
    setHiddenWidgets([]);
    setFilters(DEFAULT_FILTERS);
  };

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => {
        saveLayout();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [layout, hiddenWidgets]);

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => {
        saveFilters();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [filters]);

  const value = {
    layout,
    hiddenWidgets,
    isEditMode,
    filters,
    setLayout,
    toggleWidget,
    setEditMode: setIsEditMode,
    setFilters,
    saveLayout,
    saveFilters,
    resetLayout,
    loading,
  };

  return (
    <DashboardLayoutContext.Provider value={value}>
      {children}
    </DashboardLayoutContext.Provider>
  );
}

export function useDashboardLayout() {
  const context = useContext(DashboardLayoutContext);
  if (context === undefined) {
    throw new Error("useDashboardLayout must be used within DashboardLayoutProvider");
  }
  return context;
}
