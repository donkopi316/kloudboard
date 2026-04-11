"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Share2, MoreHorizontal, Trash2, Columns3, LayoutGrid, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BoardTemplate } from "@/lib/types/board-template.types";

interface TemplateCardProps {
  template: BoardTemplate;
  onUseTemplate: (template: BoardTemplate) => void;
  onShare?: (template: BoardTemplate) => void;
  onDelete?: (template: BoardTemplate) => void;
}

export function TemplateCard({
  template,
  onUseTemplate,
  onShare,
  onDelete,
}: TemplateCardProps) {
  const creatorInitials = template.creator_name
    ? template.creator_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  const sortedStages = [...(template.stages || [])].sort(
    (a, b) => a.order_index - b.order_index
  );

  return (
    <button
      onClick={() => onUseTemplate(template)}
      className="text-left w-full rounded-lg border border-[#E4E7EB] hover:border-gray-300 hover:shadow-md transition-all duration-150 group bg-white overflow-hidden"
    >
      <div className="px-3.5 py-3">
        {/* Title + menu */}
        <div className="flex items-center gap-2">
          <h3 className="text-[13px] font-semibold text-gray-900 truncate flex-1 min-w-0">
            {template.name}
          </h3>
          {template.is_public && (
            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 text-emerald-500 shrink-0 leading-none">
              Public
            </span>
          )}
          {(onShare || onDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <div
                  role="button"
                  onClick={(e) => e.stopPropagation()}
                  className="p-1 -mr-1 rounded-md text-gray-300 hover:text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36 shadow-sm border-[#E4E7EB]">
                {onShare && template.is_public && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      onShare(template);
                    }}
                  >
                    <Share2 className="h-3.5 w-3.5 mr-2 opacity-60" />
                    Share
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(template);
                    }}
                    className="text-red-600 focus:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-2 opacity-60" />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {template.description && (
          <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">
            {template.description}
          </p>
        )}

        {/* Stage pills */}
        {sortedStages.length > 0 && (
          <div className="flex items-center gap-1 mt-2.5 overflow-hidden">
            {sortedStages.map((stage) => (
              <div
                key={stage.name}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
                style={{
                  backgroundColor: `${stage.color}12`,
                  color: stage.color,
                }}
              >
                <div
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: stage.color }}
                />
                <span className="truncate max-w-[60px]">{stage.name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Bottom row */}
        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-3">
            {template.creator_name && (
              <div className="flex items-center gap-1.5">
                <Avatar className="h-[18px] w-[18px]">
                  {template.creator_avatar_url && (
                    <AvatarImage src={template.creator_avatar_url} />
                  )}
                  <AvatarFallback className="text-[7px] font-medium bg-gray-100 text-gray-500">
                    {creatorInitials}
                  </AvatarFallback>
                </Avatar>
                <span className="text-[11px] text-gray-400 truncate max-w-[72px]">
                  {template.creator_name}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2.5 text-[11px] text-gray-300">
              <span className="flex items-center gap-1">
                <Columns3 className="h-3 w-3" />
                <span className="tabular-nums">{template.stages?.length || 0}</span>
              </span>
              <span className="flex items-center gap-1">
                <LayoutGrid className="h-3 w-3" />
                <span className="tabular-nums">{template.cards?.length || 0}</span>
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-gray-300">
            <Users className="h-3 w-3" />
            <span className="tabular-nums">{template.use_count}</span>
          </div>
        </div>
      </div>
    </button>
  );
}
