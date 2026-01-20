"use client";

import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GripVertical, X, Eye, EyeOff } from "lucide-react";
import { useDashboardLayout } from "@/contexts/dashboard-layout-context";

interface DashboardWidgetProps {
  id: string;
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
  headerClassName?: string;
}

export function DashboardWidget({
  id,
  title,
  children,
  actions,
  className = "",
  headerClassName = "",
}: DashboardWidgetProps) {
  const { isEditMode, toggleWidget, hiddenWidgets } = useDashboardLayout();
  const isHidden = hiddenWidgets.includes(id);

  if (isHidden && !isEditMode) {
    return null;
  }

  return (
    <Card 
      className={`
        border-none shadow-sm rounded-lg bg-white overflow-hidden h-full flex flex-col
        ${isEditMode ? 'ring-2 ring-primary/20' : ''}
        ${isHidden ? 'opacity-50' : ''}
        ${className}
      `}
    >
      {(title || isEditMode) && (
        <CardHeader className={`pb-3 flex-shrink-0 ${headerClassName}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 flex-1">
              {isEditMode && (
                <div className="drag-handle cursor-move">
                  <GripVertical className="h-5 w-5 text-gray-400 hover:text-gray-600" />
                </div>
              )}
              {title && (
                <CardTitle className="text-lg font-bold text-gray-900">
                  {title}
                </CardTitle>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {actions}
              {isEditMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => toggleWidget(id)}
                >
                  {isHidden ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
      )}
      
      <CardContent className="flex-1 overflow-auto">
        {children}
      </CardContent>
    </Card>
  );
}
