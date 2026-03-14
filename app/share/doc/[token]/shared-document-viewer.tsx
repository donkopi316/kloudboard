"use client";

import { useState, useMemo } from "react";
import { DocumentEditor } from "@/components/drive/document-editor";
import { DocumentTabsSidebar } from "@/components/drive/document-tabs-sidebar";
import {
  migrateToTabbedFormat,
  findTab,
  extractHeadings,
  type TabbedDocumentContent,
  type DocumentTab,
} from "@/lib/types/document-tabs.types";
import { FileText } from "lucide-react";

interface SharedDocumentViewerProps {
  documentName: string;
  content: any;
  updatedAt: string;
}

export function SharedDocumentViewer({ documentName, content, updatedAt }: SharedDocumentViewerProps) {
  const tabbedContent = useMemo(() => migrateToTabbedFormat(content), [content]);
  const [activeTabId, setActiveTabId] = useState<string>(tabbedContent.activeTabId);

  const activeTab = useMemo(() => {
    return findTab(tabbedContent.tabs, activeTabId) || tabbedContent.tabs[0] || null;
  }, [tabbedContent, activeTabId]);

  const activeContent = activeTab?.content || { type: "doc", content: [{ type: "paragraph" }] };

  const headings = useMemo(() => {
    return activeTab ? extractHeadings(activeTab.content) : [];
  }, [activeTab]);

  const formattedDate = new Date(updatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Header */}
      <header className="flex-shrink-0 bg-white border-b border-[#E4E7EB]">
        <div className="h-12 px-4 flex items-center gap-3">
          <div className="h-8 w-8 flex items-center justify-center">
            <svg viewBox="0 0 48 48" className="h-6 w-6">
              <path fill="#2196F3" d="M37,45H11c-1.657,0-3-1.343-3-3V6c0-1.657,1.343-3,3-3h19l10,10v29C40,43.657,38.657,45,37,45z"/>
              <path fill="#BBDEFB" d="M40,13H30V3L40,13z"/>
              <path fill="#1565C0" d="M30,13l10,10V13H30z"/>
              <path fill="#E3F2FD" d="M15,23h18v2H15V23z M15,27h18v2H15V27z M15,31h18v2H15V31z M15,35h10v2H15V35z"/>
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-medium text-gray-900 truncate">{documentName}</h1>
            <p className="text-xs text-muted-foreground">Last updated {formattedDate}</p>
          </div>
        </div>
      </header>

      {/* Editor area — same layout as the real doc page */}
      <div className="flex-1 overflow-hidden">
        <DocumentEditor
          key={activeTabId}
          initialContent={activeContent}
          readOnly
          leftPanel={
            tabbedContent.tabs.length > 1 ? (
              <DocumentTabsSidebar
                tabs={tabbedContent.tabs}
                activeTabId={activeTabId}
                headings={headings}
                canDeleteTab={false}
                onSelectTab={setActiveTabId}
                onAddTab={() => {}}
                onAddSubtab={() => {}}
                onRenameTab={() => {}}
                onDuplicateTab={() => {}}
                onDeleteTab={() => {}}
                onMoveTab={() => {}}
                onToggleCollapse={() => {}}
              />
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
