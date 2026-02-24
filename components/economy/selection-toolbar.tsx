"use client";

import { ReactNode } from "react";
import { X, Download, FileText, ChevronUp, FileArchive, Files } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

interface SelectionToolbarProps {
  selectedCount: number;
  selectedTotal: number;
  onExportCSV: () => void;
  onGenerateReceipt?: () => void;
  onGenerateIndividualReceipts?: () => void;
  onGenerateIndividualReceiptsNoZip?: () => void;
  onClearSelection: () => void;
  formatCurrency: (amount: number) => string;
  extraActions?: ReactNode;
}

export function SelectionToolbar({
  selectedCount,
  selectedTotal,
  onExportCSV,
  onGenerateReceipt,
  onGenerateIndividualReceipts,
  onGenerateIndividualReceiptsNoZip,
  onClearSelection,
  formatCurrency,
  extraActions,
}: SelectionToolbarProps) {
  if (selectedCount === 0) return null;

  const hasReceipt = !!onGenerateReceipt;
  const hasIndividual = !!onGenerateIndividualReceipts && selectedCount >= 2;
  const hasIndividualNoZip = !!onGenerateIndividualReceiptsNoZip && selectedCount >= 2;
  const showDropdown = hasReceipt && (hasIndividual || hasIndividualNoZip);

  return (
      <div className="fixed bottom-16 z-50 flex items-center gap-3 bg-gray-900 text-white rounded-xl shadow-2xl px-5 py-3 animate-in slide-in-from-bottom-4 fade-in duration-200 left-1/2 lg:left-[calc(120px+50vw)] -translate-x-1/2">
        <span className="text-sm font-medium whitespace-nowrap">
          {selectedCount} selected
          <span className="text-gray-400 mx-1.5">&middot;</span>
          <span className="tabular-nums">{formatCurrency(selectedTotal)}</span>
        </span>

        <div className="h-4 w-px bg-gray-700" />

        {extraActions}

        <button
          onClick={onExportCSV}
          className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-white bg-gray-800 hover:bg-gray-700 transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>

        {showDropdown ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-white bg-gray-800 hover:bg-gray-700 transition-colors">
                <FileText className="h-3.5 w-3.5" />
                Receipt
                <ChevronUp className="h-3 w-3 ml-0.5 text-gray-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" className="min-w-[200px]">
              {hasIndividual && (
                <DropdownMenuItem onClick={onGenerateIndividualReceipts}>
                  <FileArchive className="h-4 w-4 mr-2" />
                  Individual PDFs (ZIP)
                </DropdownMenuItem>
              )}
              {hasIndividualNoZip && (
                <DropdownMenuItem onClick={onGenerateIndividualReceiptsNoZip}>
                  <Files className="h-4 w-4 mr-2" />
                  Individual PDFs
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : hasReceipt ? (
          <button
            onClick={onGenerateReceipt}
            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-white bg-gray-800 hover:bg-gray-700 transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            Receipt
          </button>
        ) : null}

        <button
          onClick={onClearSelection}
          className="h-8 w-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
  );
}
