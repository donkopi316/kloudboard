"use client";

import { ReactNode, useMemo } from "react";
import { Responsive, WidthProvider, Layout } from "react-grid-layout";
import { useDashboardLayout } from "@/contexts/dashboard-layout-context";
import { Button } from "@/components/ui/button";
import { Settings, Save, RotateCcw, Eye, Layout as LayoutIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

const ResponsiveGridLayout = WidthProvider(Responsive);

interface DraggableDashboardProps {
  widgets: {
    [key: string]: ReactNode;
  };
}

export function DraggableDashboard({ widgets }: DraggableDashboardProps) {
  const {
    layout,
    setLayout,
    isEditMode,
    setEditMode,
    saveLayout,
    resetLayout,
    hiddenWidgets,
    toggleWidget,
    loading,
  } = useDashboardLayout();

  const visibleWidgets = useMemo(() => {
    if (isEditMode) return widgets;
    
    const filtered: { [key: string]: ReactNode } = {};
    Object.keys(widgets).forEach(key => {
      if (!hiddenWidgets.includes(key)) {
        filtered[key] = widgets[key];
      }
    });
    return filtered;
  }, [widgets, hiddenWidgets, isEditMode]);

  const handleLayoutChange = (newLayout: Layout[]) => {
    setLayout(newLayout);
  };

  const handleSave = async () => {
    await saveLayout();
    setEditMode(false);
  };

  const handleReset = () => {
    if (confirm("Are you sure you want to reset the dashboard to default layout?")) {
      resetLayout();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white rounded-lg p-3 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2">
          {isEditMode ? (
            <>
              <div className="flex items-center gap-2 px-3 py-1 bg-primary/10 text-primary rounded-md text-sm font-medium">
                <LayoutIcon className="h-4 w-4" />
                Edit Mode Active
              </div>
              <p className="text-sm text-gray-500">
                Drag widgets to rearrange • Resize by dragging corners • Toggle visibility with eye icon
              </p>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <LayoutIcon className="h-5 w-5 text-gray-400" />
              <span className="text-sm font-medium text-gray-700">Dashboard Layout</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isEditMode ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditMode(false)}
              >
                Cancel
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={handleSave}
                className="gap-2"
              >
                <Save className="h-4 w-4" />
                Save Layout
              </Button>
            </>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Settings className="h-4 w-4" />
                  Customize
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Dashboard Options</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setEditMode(true)}>
                  <LayoutIcon className="h-4 w-4 mr-2" />
                  Edit Layout
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleReset}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Reset to Default
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-gray-500">
                  Hidden Widgets
                </DropdownMenuLabel>
                {hiddenWidgets.length > 0 ? (
                  hiddenWidgets.map(widgetId => (
                    <DropdownMenuItem
                      key={widgetId}
                      onClick={() => toggleWidget(widgetId)}
                    >
                      <Eye className="h-4 w-4 mr-2" />
                      Show {widgetId.replace(/-/g, " ")}
                    </DropdownMenuItem>
                  ))
                ) : (
                  <DropdownMenuItem disabled>
                    <span className="text-xs text-gray-400">No hidden widgets</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <ResponsiveGridLayout
        className="layout"
        layouts={{ lg: layout }}
        breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={50}
        onLayoutChange={handleLayoutChange}
        isDraggable={isEditMode}
        isResizable={isEditMode}
        draggableHandle=".drag-handle"
        compactType="vertical"
        preventCollision={false}
        margin={[16, 16]}
      >
        {Object.entries(visibleWidgets).map(([key, widget]) => (
          <div key={key} className="dashboard-grid-item">
            {widget}
          </div>
        ))}
      </ResponsiveGridLayout>

      <style jsx global>{`
        .react-grid-layout {
          position: relative;
        }
        
        .react-grid-item {
          transition: all 200ms ease;
          transition-property: left, top, width, height;
        }
        
        .react-grid-item.react-grid-placeholder {
          background: hsl(var(--primary) / 0.2);
          opacity: 0.5;
          transition-duration: 100ms;
          z-index: 2;
          border-radius: 8px;
          border: 2px dashed hsl(var(--primary));
        }
        
        .react-grid-item.react-dragging {
          transition: none;
          z-index: 100;
          will-change: transform;
        }
        
        .react-grid-item.react-dragging:not(.react-grid-placeholder) {
          opacity: 0.8;
        }
        
        .react-grid-item > .react-resizable-handle {
          position: absolute;
          width: 20px;
          height: 20px;
        }
        
        .react-grid-item > .react-resizable-handle::after {
          content: "";
          position: absolute;
          right: 3px;
          bottom: 3px;
          width: 8px;
          height: 8px;
          border-right: 2px solid hsl(var(--primary));
          border-bottom: 2px solid hsl(var(--primary));
          opacity: 0.4;
        }
        
        .react-grid-item:hover > .react-resizable-handle::after {
          opacity: 1;
        }
        
        .dashboard-grid-item {
          height: 100%;
          display: flex;
          flex-direction: column;
        }
      `}</style>
    </div>
  );
}
