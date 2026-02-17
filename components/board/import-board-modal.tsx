"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Upload,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  X,
  ChevronUp,
  Check,
  RotateCcw,
  List,
  Tag,
  LayoutList,
  ArrowRight,
  Plus,
} from "lucide-react";
import { parseCsvContent } from "@/lib/csv/csv-parser";
import { ParsedBoard, CsvSourceFormat } from "@/lib/csv/types";
import { apiFetch } from "@/lib/api-client";
import { Board, KanbanStage } from "@/lib/types/video.types";
import { useToast } from "@/hooks/use-toast";

interface ImportBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  boards?: Board[];
  currentBoardId?: string;
  onSuccess: (boardId: string) => void;
}

type Step = "upload" | "preview" | "mapping";

const FORMAT_LABELS: Record<CsvSourceFormat, string> = {
  trello: "Trello",
  clickup: "ClickUp",
  notion: "Notion",
  generic: "CSV",
};

interface ImportProgress {
  current: number;
  total: number;
  label: string;
}

type ImportStatus = "importing" | "complete" | "error";

interface ColumnMapping {
  importedName: string;
  cardCount: number;
  action: "create" | "map";
  targetStageId?: string;
  targetStageName?: string;
}

const CREATE_NEW_VALUE = "__create_new__";

export function ImportBoardModal({
  open,
  onOpenChange,
  projectId,
  boards = [],
  currentBoardId,
  onSuccess,
}: ImportBoardModalProps) {
  const [step, setStep] = useState<Step>("upload");
  const [parsedBoard, setParsedBoard] = useState<ParsedBoard | null>(null);
  const [boardName, setBoardName] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Import target: null = create new board, string = existing board id
  const [targetBoardId, setTargetBoardId] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"new" | "existing">("new");

  // Mapping step state
  const [columnMappings, setColumnMappings] = useState<ColumnMapping[]>([]);
  const [existingStages, setExistingStages] = useState<KanbanStage[]>([]);
  const [loadingStages, setLoadingStages] = useState(false);

  // Progress panel state
  const [importStatus, setImportStatus] = useState<ImportStatus | null>(null);
  const [progress, setProgress] = useState<ImportProgress>({ current: 0, total: 0, label: "" });
  const [importError, setImportError] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);

  // Keep a ref to parsed data for retry
  const importDataRef = useRef<{
    parsedBoard: ParsedBoard;
    boardName: string;
    targetBoardId: string | null;
    columnMappings: ColumnMapping[];
  } | null>(null);

  const resetModal = () => {
    setStep("upload");
    setParsedBoard(null);
    setBoardName("");
    setFileName("");
    setError(null);
    setTargetBoardId(null);
    setImportMode("new");
    setColumnMappings([]);
    setExistingStages([]);
  };

  const dismissPanel = () => {
    setImportStatus(null);
    setProgress({ current: 0, total: 0, label: "" });
    setImportError(null);
    setMinimized(false);
    importDataRef.current = null;
  };

  const handleClose = (open: boolean) => {
    if (!open) resetModal();
    onOpenChange(open);
  };

  // Auto-dismiss panel on success after 3s
  useEffect(() => {
    if (importStatus === "complete") {
      const timer = setTimeout(dismissPanel, 3000);
      return () => clearTimeout(timer);
    }
  }, [importStatus]);

  const handleFile = useCallback((file: File) => {
    setError(null);
    if (!file.name.endsWith(".csv")) {
      setError("Please select a CSV file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = parseCsvContent(text);

        if (parsed.cards.length === 0) {
          setError("No cards found in the CSV file. Check the format.");
          return;
        }

        setParsedBoard(parsed);
        setFileName(file.name);
        setBoardName(
          file.name.replace(/\.csv$/i, "").replace(/[-_]/g, " ")
        );
        setStep("preview");
      } catch {
        setError("Failed to parse the CSV file");
      }
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  // Fetch existing stages for a board to build column mappings
  const fetchStagesForBoard = async (boardId: string) => {
    setLoadingStages(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/stages?board_id=${boardId}`);
      if (res.ok) {
        const data = await res.json();
        return (data.stages || []) as KanbanStage[];
      }
    } catch {
      // silent
    } finally {
      setLoadingStages(false);
    }
    return [];
  };

  // Build initial column mappings with auto-matching
  const buildColumnMappings = (
    parsed: ParsedBoard,
    stages: KanbanStage[]
  ): ColumnMapping[] => {
    return parsed.lists.map((listName) => {
      const cardCount = parsed.cards.filter((c) => c.listName === listName).length;
      // Try case-insensitive match against existing stages
      const match = stages.find(
        (s) => s.name.toLowerCase() === listName.toLowerCase()
      );
      if (match) {
        return {
          importedName: listName,
          cardCount,
          action: "map" as const,
          targetStageId: match.id,
          targetStageName: match.name,
        };
      }
      return {
        importedName: listName,
        cardCount,
        action: "create" as const,
      };
    });
  };

  // Advance from preview to mapping step
  const handleNextToMapping = async () => {
    if (!parsedBoard) return;

    let stages: KanbanStage[] = [];
    if (importMode === "existing" && targetBoardId) {
      stages = await fetchStagesForBoard(targetBoardId);
    }
    setExistingStages(stages);
    setColumnMappings(buildColumnMappings(parsedBoard, stages));
    setStep("mapping");
  };

  // Update a single column mapping
  const updateMapping = (index: number, value: string) => {
    setColumnMappings((prev) => {
      const next = [...prev];
      if (value === CREATE_NEW_VALUE) {
        next[index] = {
          ...next[index],
          action: "create",
          targetStageId: undefined,
          targetStageName: undefined,
        };
      } else {
        const stage = existingStages.find((s) => s.id === value);
        next[index] = {
          ...next[index],
          action: "map",
          targetStageId: value,
          targetStageName: stage?.name,
        };
      }
      return next;
    });
  };

  // Resolve imported list name to target stage name
  const resolveStatus = (
    listName: string,
    mappings: ColumnMapping[]
  ): string => {
    const mapping = mappings.find((m) => m.importedName === listName);
    if (mapping?.action === "map" && mapping.targetStageName) {
      return mapping.targetStageName;
    }
    return listName;
  };

  const runImport = async (
    board: ParsedBoard,
    name: string,
    boardId: string | null,
    mappings: ColumnMapping[]
  ) => {
    setImportStatus("importing");
    setImportError(null);
    setMinimized(false);

    const columnsToCreate = mappings.filter((m) => m.action === "create");
    const needsNewBoard = boardId === null;
    const totalSteps =
      (needsNewBoard ? 1 : 0) + columnsToCreate.length + board.cards.length;
    let currentStep = 0;

    try {
      let finalBoardId = boardId;

      // Step 1: Create board if needed
      if (needsNewBoard) {
        setProgress({ current: 0, total: totalSteps, label: "Creating board..." });
        const boardRes = await apiFetch(`/api/projects/${projectId}/boards`, {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            description: `Imported from ${FORMAT_LABELS[board.format]} (${board.cards.length} cards)`,
          }),
        });

        if (!boardRes.ok) {
          const err = await boardRes.json().catch(() => ({}));
          throw new Error(err.error || "Failed to create board");
        }

        const boardData = await boardRes.json();
        finalBoardId = boardData.board?.id || boardData.id;
        currentStep++;
        setProgress({ current: currentStep, total: totalSteps, label: "Board created" });
      }

      // Step 2: Create only the columns that need creating
      const stageColors = ["#3B82F6", "#F59E0B", "#10B981", "#8B5CF6", "#EF4444", "#EC4899", "#6366F1", "#14B8A6"];
      let colorIndex = 0;

      for (const mapping of columnsToCreate) {
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Creating column: ${mapping.importedName}`,
        });

        await apiFetch(`/api/projects/${projectId}/stages`, {
          method: "POST",
          body: JSON.stringify({
            name: mapping.importedName,
            color: stageColors[colorIndex % stageColors.length],
            board_id: finalBoardId,
          }),
        });

        colorIndex++;
        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Column created: ${mapping.importedName}`,
        });
      }

      // Step 3: Create cards with resolved status names
      for (let i = 0; i < board.cards.length; i++) {
        const card = board.cards[i];
        const resolvedStatus = resolveStatus(card.listName, mappings);
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Importing card ${i + 1}/${board.cards.length}: ${card.title}`,
        });

        await apiFetch(`/api/projects/${projectId}/videos`, {
          method: "POST",
          body: JSON.stringify({
            title: card.title,
            description: card.description || undefined,
            status: resolvedStatus,
            due_date: card.dueDate || undefined,
            board_id: finalBoardId,
          }),
        });

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Imported: ${card.title}`,
        });
      }

      setImportStatus("complete");
      setProgress({ current: totalSteps, total: totalSteps, label: "Import complete" });

      toast({
        title: "Import complete",
        description: `Imported ${board.cards.length} cards into "${name}"`,
      });

      onSuccess(finalBoardId!);
    } catch (err: any) {
      setImportStatus("error");
      setImportError(err.message || "Import failed");
    }
  };

  const handleImport = async () => {
    if (!parsedBoard) return;

    const name =
      importMode === "existing"
        ? boards.find((b) => b.id === targetBoardId)?.name || boardName.trim()
        : boardName.trim();

    if (importMode === "new" && !name) return;

    // Save data for retry
    importDataRef.current = {
      parsedBoard,
      boardName: name,
      targetBoardId: importMode === "existing" ? targetBoardId : null,
      columnMappings,
    };

    // Close the modal and show progress panel
    handleClose(false);
    runImport(
      parsedBoard,
      name,
      importMode === "existing" ? targetBoardId : null,
      columnMappings
    );
  };

  const handleRetry = () => {
    if (importDataRef.current) {
      runImport(
        importDataRef.current.parsedBoard,
        importDataRef.current.boardName,
        importDataRef.current.targetBoardId,
        importDataRef.current.columnMappings
      );
    }
  };

  const percentComplete = progress.total > 0
    ? Math.round((progress.current / progress.total) * 100)
    : 0;

  const canAdvanceToMapping =
    importMode === "new" ? !!boardName.trim() : !!targetBoardId;

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="p-0 gap-0 max-w-lg overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Import Board from CSV</DialogTitle>
          <DialogDescription className="sr-only">
            Upload a CSV file from Trello, ClickUp, Notion, or any tool to create a new board
          </DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <Upload className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Import board</h2>
              <p className="text-sm text-gray-500">
                {step === "upload" && "Upload a CSV from Trello, ClickUp, Notion, or any tool"}
                {step === "preview" && "Choose where to import your data"}
                {step === "mapping" && "Map imported columns to existing ones"}
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4">
            {step === "upload" && (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                    dragOver
                      ? "border-blue-400 bg-blue-50"
                      : "border-[#E4E7EB] hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <div className="h-10 w-10 rounded-lg bg-gray-100 flex items-center justify-center mx-auto mb-3">
                    <FileSpreadsheet className="h-5 w-5 text-gray-400" />
                  </div>
                  <p className="text-sm font-medium text-gray-700">
                    Drop your CSV file here
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    or click to browse
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFile(file);
                    }}
                  />
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <span>Supported formats:</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 font-medium">Trello</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 font-medium">ClickUp</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 font-medium">Notion</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 font-medium">Generic CSV</span>
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}
              </div>
            )}

            {step === "preview" && parsedBoard && (
              <div className="space-y-4">
                {/* Import mode selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-500">
                    Import into
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("new");
                        setTargetBoardId(null);
                      }}
                      className={`px-3 py-2 rounded-lg border text-sm text-left transition-colors ${
                        importMode === "new"
                          ? "border-gray-900 bg-gray-50 text-gray-900 font-medium"
                          : "border-[#E4E7EB] text-gray-500 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Plus className="h-3.5 w-3.5" />
                        New board
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode("existing")}
                      disabled={boards.length === 0}
                      className={`px-3 py-2 rounded-lg border text-sm text-left transition-colors ${
                        importMode === "existing"
                          ? "border-gray-900 bg-gray-50 text-gray-900 font-medium"
                          : "border-[#E4E7EB] text-gray-500 hover:border-gray-300"
                      } disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      <div className="flex items-center gap-2">
                        <LayoutList className="h-3.5 w-3.5" />
                        Existing board
                      </div>
                    </button>
                  </div>
                </div>

                {/* New board name or existing board selector */}
                {importMode === "new" ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-500">
                      Board name
                    </label>
                    <Input
                      value={boardName}
                      onChange={(e) => setBoardName(e.target.value)}
                      placeholder="Enter board name"
                      autoFocus
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-500">
                      Select board
                    </label>
                    <Select
                      value={targetBoardId || ""}
                      onValueChange={(v) => setTargetBoardId(v)}
                    >
                      <SelectTrigger className="h-10 rounded-lg border-[#E4E7EB] bg-white shadow-sm text-sm">
                        <SelectValue placeholder="Choose a board..." />
                      </SelectTrigger>
                      <SelectContent>
                        {boards.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Source badge */}
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>
                    Detected as <strong>{FORMAT_LABELS[parsedBoard.format]}</strong> export
                  </span>
                  <span className="text-gray-300">|</span>
                  <span>{fileName}</span>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-gray-400 mb-1">
                      <LayoutList className="h-3.5 w-3.5" />
                    </div>
                    <div className="text-lg font-semibold text-gray-900">
                      {parsedBoard.lists.length}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      {parsedBoard.lists.length === 1 ? "List" : "Lists"}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-gray-400 mb-1">
                      <List className="h-3.5 w-3.5" />
                    </div>
                    <div className="text-lg font-semibold text-gray-900">
                      {parsedBoard.cards.length}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      {parsedBoard.cards.length === 1 ? "Card" : "Cards"}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg px-3 py-2.5 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-gray-400 mb-1">
                      <Tag className="h-3.5 w-3.5" />
                    </div>
                    <div className="text-lg font-semibold text-gray-900">
                      {parsedBoard.labels.length}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      {parsedBoard.labels.length === 1 ? "Label" : "Labels"}
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}
              </div>
            )}

            {step === "mapping" && parsedBoard && (
              <div className="space-y-4">
                {loadingStages ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-500">
                        Column mapping
                      </label>
                      <p className="text-xs text-gray-400">
                        Choose how each imported column maps to your board
                      </p>
                    </div>

                    <div className="space-y-2 max-h-[40vh] overflow-y-auto">
                      {columnMappings.map((mapping, index) => (
                        <div
                          key={mapping.importedName}
                          className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 border border-[#E4E7EB]"
                        >
                          {/* Left: imported column */}
                          <div className="flex-1 min-w-0">
                            <span className="text-sm text-gray-700 font-medium truncate block">
                              {mapping.importedName}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                            </span>
                          </div>

                          {/* Arrow */}
                          <ArrowRight className="h-3.5 w-3.5 text-gray-300 shrink-0" />

                          {/* Right: target column selector */}
                          <div className="flex-1 min-w-0">
                            <Select
                              value={mapping.action === "map" && mapping.targetStageId ? mapping.targetStageId : CREATE_NEW_VALUE}
                              onValueChange={(v) => updateMapping(index, v)}
                            >
                              <SelectTrigger className="h-8 text-xs rounded-md border-[#E4E7EB] bg-white">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={CREATE_NEW_VALUE}>
                                  <span className="flex items-center gap-1.5">
                                    <Plus className="h-3 w-3" />
                                    Create new column
                                  </span>
                                </SelectItem>
                                {existingStages.map((stage) => (
                                  <SelectItem key={stage.id} value={stage.id}>
                                    {stage.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Summary */}
                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      <span>
                        {columnMappings.filter((m) => m.action === "create").length} new columns
                      </span>
                      {columnMappings.some((m) => m.action === "map") && (
                        <>
                          <span className="text-gray-300">|</span>
                          <span>
                            {columnMappings.filter((m) => m.action === "map").length} mapped to existing
                          </span>
                        </>
                      )}
                    </div>
                  </>
                )}

                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Tab</kbd>
                <span>Navigate</span>
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">↵</kbd>
                <span>Submit</span>
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {(step === "preview" || step === "mapping") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (step === "mapping") {
                      setStep("preview");
                    } else {
                      setStep("upload");
                    }
                    setError(null);
                  }}
                >
                  Back
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleClose(false)}
              >
                Cancel
              </Button>
              {step === "preview" && (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={handleNextToMapping}
                  disabled={!canAdvanceToMapping || loadingStages}
                >
                  {loadingStages && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  Next
                </Button>
              )}
              {step === "mapping" && (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={handleImport}
                >
                  Import {parsedBoard?.cards.length} cards
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Fixed bottom-right import progress panel */}
      {importStatus && (
        <div className="fixed bottom-4 right-4 z-50 w-[360px] rounded-lg bg-white shadow-2xl border border-gray-200">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              {importStatus === "importing" && (
                <div className="w-4 h-4 rounded-full border-2 border-gray-900 border-t-transparent animate-spin" />
              )}
              {importStatus === "complete" && (
                <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                  <Check className="h-3 w-3 text-white" />
                </div>
              )}
              {importStatus === "error" && (
                <AlertCircle className="h-4 w-4 text-red-500" />
              )}
              <span className="text-sm font-medium text-gray-900">
                {importStatus === "importing" && `Importing ${progress.total} items`}
                {importStatus === "complete" && "Import complete"}
                {importStatus === "error" && "Import failed"}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {importStatus === "error" && (
                <button
                  onClick={handleRetry}
                  className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
                  title="Retry"
                >
                  <RotateCcw className="h-4 w-4 text-gray-600" />
                </button>
              )}
              <button
                onClick={() => setMinimized(!minimized)}
                className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
              >
                <ChevronUp className={`h-4 w-4 text-gray-600 transition-transform ${minimized ? "rotate-180" : ""}`} />
              </button>
              <button
                onClick={dismissPanel}
                className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="h-4 w-4 text-gray-600" />
              </button>
            </div>
          </div>

          {/* Progress bar */}
          {!minimized && importStatus === "importing" && progress.total > 0 && (
            <div className="px-4 pb-3">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
                <span>{progress.current} of {progress.total} items</span>
                <span>{percentComplete}%</span>
              </div>
              <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gray-900 transition-all duration-300"
                  style={{ width: `${percentComplete}%` }}
                />
              </div>
            </div>
          )}

          {/* Current action / error detail */}
          {!minimized && (
            <div className="border-t border-gray-100">
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex-shrink-0 w-8 h-8 rounded bg-gray-100 flex items-center justify-center">
                  <FileSpreadsheet className="h-4 w-4 text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">
                    {importDataRef.current?.boardName || "Board import"}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {importStatus === "importing" && progress.label}
                    {importStatus === "complete" && `${progress.total} items imported`}
                    {importStatus === "error" && (
                      <span className="text-red-500">{importError}</span>
                    )}
                  </p>
                </div>
                <div className="flex-shrink-0">
                  {importStatus === "importing" && (
                    <span className="text-xs text-gray-400">{percentComplete}%</span>
                  )}
                  {importStatus === "complete" && (
                    <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                      <Check className="h-3 w-3 text-white" />
                    </div>
                  )}
                  {importStatus === "error" && (
                    <button
                      onClick={handleRetry}
                      className="p-1 hover:bg-gray-100 rounded"
                      title="Retry"
                    >
                      <RotateCcw className="h-4 w-4 text-gray-500" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Dismiss button when done or errored */}
          {!minimized && importStatus !== "importing" && (
            <div className="flex items-center px-4 py-2 border-t border-gray-100">
              {importStatus === "error" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 gap-1"
                  onClick={handleRetry}
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-7 ml-auto"
                onClick={dismissPanel}
              >
                Dismiss
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
