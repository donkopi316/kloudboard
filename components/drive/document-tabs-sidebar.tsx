"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  FileText,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Plus,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Pencil,
  FilePlus,
  ArrowLeft,
  List,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { DocumentTab, HeadingEntry } from "@/lib/types/document-tabs.types";

interface DocumentTabsSidebarProps {
  tabs: DocumentTab[];
  activeTabId: string;
  headings: HeadingEntry[];
  canDeleteTab: boolean;
  /** When false, add/rename/delete/duplicate/move tabs and subtabs are hidden (view-only). */
  canManageTabs?: boolean;
  onSelectTab: (tabId: string) => void;
  onAddTab: () => void;
  onAddSubtab: (parentId: string) => void;
  onRenameTab: (tabId: string, newName: string) => void;
  onDuplicateTab: (tabId: string) => void;
  onDeleteTab: (tabId: string) => void;
  onMoveTab: (tabId: string, direction: "up" | "down") => void;
  onToggleCollapse: (tabId: string) => void;
}

function findTabById(tabs: DocumentTab[], id: string): DocumentTab | null {
  for (const tab of tabs) {
    if (tab.id === id) return tab;
    const found = findTabById(tab.children, id);
    if (found) return found;
  }
  return null;
}

function countAllTabs(tabs: DocumentTab[]): number {
  let count = 0;
  for (const tab of tabs) {
    count += 1 + countAllTabs(tab.children);
  }
  return count;
}

export function DocumentTabsSidebar({
  tabs,
  activeTabId,
  headings,
  canDeleteTab,
  canManageTabs = true,
  onSelectTab,
  onAddTab,
  onAddSubtab,
  onRenameTab,
  onDuplicateTab,
  onDeleteTab,
  onMoveTab,
  onToggleCollapse,
}: DocumentTabsSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);

  const activeTab = findTabById(tabs, activeTabId);
  const totalCount = countAllTabs(tabs);

  // Collapsed pill — Google Docs style
  if (collapsed) {
    return (
      <div className="w-auto flex flex-col shrink-0 select-none">
        <button
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-full bg-gray-100 hover:bg-gray-200/80 transition-colors text-left"
        >
          <List className="h-4.5 w-4.5 text-gray-600 shrink-0" />
          <span className="text-sm text-gray-700 font-medium truncate max-w-[120px]">
            {activeTab?.name || `Tab 1`}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="w-56 flex flex-col shrink-0 select-none">
      {/* Back arrow to collapse */}
      <div className="px-2 pb-1.5">
        <button
          onClick={() => setCollapsed(true)}
          className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-black/5 transition-colors"
          title="Hide tabs & outlines"
        >
          <ArrowLeft className="h-4 w-4 text-gray-500" />
        </button>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-2 pb-2">
        <span className="text-sm font-medium text-gray-700">
          Document tabs
        </span>
        {canManageTabs && (
          <button
            onClick={onAddTab}
            className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-black/5 transition-colors"
            title="Add tab"
          >
            <Plus className="h-4 w-4 text-gray-500" />
          </button>
        )}
      </div>

      {/* Tab list */}
      <div className="flex-1 space-y-0.5">
        {tabs.map((tab, index) => (
          <TabItem
            key={tab.id}
            tab={tab}
            depth={0}
            index={index}
            siblingCount={tabs.length}
            activeTabId={activeTabId}
            renamingTabId={renamingTabId}
            canDeleteTab={canDeleteTab}
            canManageTabs={canManageTabs}
            onSelectTab={onSelectTab}
            onAddSubtab={onAddSubtab}
            onRenameTab={onRenameTab}
            onDuplicateTab={onDuplicateTab}
            onDeleteTab={onDeleteTab}
            onMoveTab={onMoveTab}
            onToggleCollapse={onToggleCollapse}
            setRenamingTabId={setRenamingTabId}
          />
        ))}
      </div>
    </div>
  );
}

// --- Recursive tab row ---

interface TabItemProps {
  tab: DocumentTab;
  depth: number;
  index: number;
  siblingCount: number;
  activeTabId: string;
  renamingTabId: string | null;
  canDeleteTab: boolean;
  canManageTabs: boolean;
  onSelectTab: (tabId: string) => void;
  onAddSubtab: (parentId: string) => void;
  onRenameTab: (tabId: string, newName: string) => void;
  onDuplicateTab: (tabId: string) => void;
  onDeleteTab: (tabId: string) => void;
  onMoveTab: (tabId: string, direction: "up" | "down") => void;
  onToggleCollapse: (tabId: string) => void;
  setRenamingTabId: (id: string | null) => void;
}

function TabItem({
  tab,
  depth,
  index,
  siblingCount,
  activeTabId,
  renamingTabId,
  canDeleteTab,
  canManageTabs,
  onSelectTab,
  onAddSubtab,
  onRenameTab,
  onDuplicateTab,
  onDeleteTab,
  onMoveTab,
  onToggleCollapse,
  setRenamingTabId,
}: TabItemProps) {
  const isActive = tab.id === activeTabId;
  const isRenaming = canManageTabs && renamingTabId === tab.id;
  const hasChildren = tab.children.length > 0;
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [renameValue, setRenameValue] = useState(tab.name);

  useEffect(() => {
    if (isRenaming && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [isRenaming]);

  const commitRename = useCallback(() => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== tab.name) {
      onRenameTab(tab.id, trimmed);
    }
    setRenamingTabId(null);
  }, [renameValue, tab.name, tab.id, onRenameTab, setRenamingTabId]);

  return (
    <>
      <div
        className={cn(
          "group flex items-center gap-1.5 px-2 py-1.5 rounded-full cursor-pointer transition-colors",
          isActive ? "bg-[#d3e3fd]" : "hover:bg-black/[0.04]",
        )}
        style={{ marginLeft: `${depth * 20}px` }}
        onClick={() => {
          if (!isRenaming) onSelectTab(tab.id);
        }}
      >
        {/* Collapse toggle */}
        {hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(tab.id);
            }}
            className="h-5 w-5 flex items-center justify-center shrink-0 rounded-full hover:bg-black/[0.06]"
          >
            {tab.collapsed ? (
              <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-gray-500" />
            )}
          </button>
        ) : (
          <div className="w-5 shrink-0" />
        )}

        {/* Icon */}
        <FileText className="h-4 w-4 text-gray-400 shrink-0" />

        {/* Name / Rename input */}
        {isRenaming ? (
          <input
            ref={renameInputRef}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") setRenamingTabId(null);
            }}
            className="flex-1 min-w-0 text-sm bg-white border border-gray-300 rounded px-1.5 py-0.5 outline-none focus:border-blue-400"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className={cn(
            "flex-1 min-w-0 text-sm truncate",
            isActive ? "text-gray-900 font-medium" : "text-gray-700",
          )}>
            {tab.name}
          </span>
        )}

        {/* Actions menu — vertical dots like Google Docs (owner only) */}
        {canManageTabs && !isRenaming && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  "h-6 w-6 flex items-center justify-center rounded-full shrink-0 transition-all",
                  isActive ? "opacity-60 hover:opacity-100 hover:bg-black/[0.06]" : "opacity-0 group-hover:opacity-60 hover:!opacity-100 hover:bg-black/[0.06]",
                )}
              >
                <MoreVertical className="h-4 w-4 text-gray-600" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuItem onClick={() => onAddSubtab(tab.id)}>
                <FilePlus className="h-3.5 w-3.5 mr-2" />
                Add subtab
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setRenameValue(tab.name);
                  setRenamingTabId(tab.id);
                }}
              >
                <Pencil className="h-3.5 w-3.5 mr-2" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDuplicateTab(tab.id)}>
                <Copy className="h-3.5 w-3.5 mr-2" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onMoveTab(tab.id, "up")}
                disabled={index === 0}
              >
                <ArrowUp className="h-3.5 w-3.5 mr-2" />
                Move up
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onMoveTab(tab.id, "down")}
                disabled={index === siblingCount - 1}
              >
                <ArrowDown className="h-3.5 w-3.5 mr-2" />
                Move down
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onDeleteTab(tab.id)}
                disabled={!canDeleteTab}
                className="text-red-600 focus:text-red-600 focus:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Children */}
      {hasChildren && !tab.collapsed &&
        tab.children.map((child, childIndex) => (
          <TabItem
            key={child.id}
            tab={child}
            depth={depth + 1}
            index={childIndex}
            siblingCount={tab.children.length}
            activeTabId={activeTabId}
            renamingTabId={renamingTabId}
            canDeleteTab={canDeleteTab}
            canManageTabs={canManageTabs}
            onSelectTab={onSelectTab}
            onAddSubtab={onAddSubtab}
            onRenameTab={onRenameTab}
            onDuplicateTab={onDuplicateTab}
            onDeleteTab={onDeleteTab}
            onMoveTab={onMoveTab}
            onToggleCollapse={onToggleCollapse}
            setRenamingTabId={setRenamingTabId}
          />
        ))}
    </>
  );
}
