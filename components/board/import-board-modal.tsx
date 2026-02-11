"use client";

import { useState, useCallback, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Upload,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  List,
  Tag,
  LayoutList,
} from "lucide-react";
import { parseCsvContent } from "@/lib/csv/csv-parser";
import { ParsedBoard, CsvSourceFormat } from "@/lib/csv/types";
import { apiFetch } from "@/lib/api-client";
import { KanbanStage } from "@/lib/types/video.types";
import { useToast } from "@/hooks/use-toast";

interface ImportBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: (boardId: string) => void;
}

type Step = "upload" | "preview" | "importing";

const FORMAT_LABELS: Record<CsvSourceFormat, string> = {
  trello: "Trello",
  clickup: "ClickUp",
  notion: "Notion",
  generic: "CSV",
};

export function ImportBoardModal({
  open,
  onOpenChange,
  projectId,
  onSuccess,
}: ImportBoardModalProps) {
  const [step, setStep] = useState<Step>("upload");
  const [parsedBoard, setParsedBoard] = useState<ParsedBoard | null>(null);
  const [boardName, setBoardName] = useState("");
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const reset = () => {
    setStep("upload");
    setParsedBoard(null);
    setBoardName("");
    setFileName("");
    setImporting(false);
    setProgress({ current: 0, total: 0, label: "" });
    setError(null);
  };

  const handleClose = (open: boolean) => {
    if (!open) reset();
    onOpenChange(open);
  };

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

  const handleImport = async () => {
    if (!parsedBoard || !boardName.trim()) return;

    setStep("importing");
    setImporting(true);
    setError(null);

    const totalSteps = 1 + parsedBoard.lists.length + parsedBoard.cards.length;
    let currentStep = 0;

    try {
      // Step 1: Create board
      setProgress({ current: 0, total: totalSteps, label: "Creating board..." });
      const boardRes = await apiFetch(`/api/projects/${projectId}/boards`, {
        method: "POST",
        body: JSON.stringify({
          name: boardName.trim(),
          description: `Imported from ${FORMAT_LABELS[parsedBoard.format]} (${parsedBoard.cards.length} cards)`,
        }),
      });

      if (!boardRes.ok) {
        const err = await boardRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create board");
      }

      const boardData = await boardRes.json();
      const newBoardId = boardData.board?.id || boardData.id;
      currentStep++;
      setProgress({ current: currentStep, total: totalSteps, label: "Board created" });

      // Step 2: Fetch existing stages and create missing ones
      const stagesRes = await apiFetch(`/api/projects/${projectId}/stages`);
      let existingStages: KanbanStage[] = [];
      if (stagesRes.ok) {
        const stagesData = await stagesRes.json();
        existingStages = stagesData.stages || [];
      }

      const stageColors = ["#3B82F6", "#F59E0B", "#10B981", "#8B5CF6", "#EF4444", "#EC4899", "#6366F1", "#14B8A6"];
      const stageMap = new Map<string, string>(); // listName -> stageId

      // Map existing stages (case-insensitive)
      for (const stage of existingStages) {
        stageMap.set(stage.name.toLowerCase(), stage.id);
      }

      for (let i = 0; i < parsedBoard.lists.length; i++) {
        const listName = parsedBoard.lists[i];
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Creating column: ${listName}`,
        });

        if (!stageMap.has(listName.toLowerCase())) {
          const stageRes = await apiFetch(`/api/projects/${projectId}/stages`, {
            method: "POST",
            body: JSON.stringify({
              name: listName,
              color: stageColors[i % stageColors.length],
            }),
          });

          if (stageRes.ok) {
            const stageData = await stageRes.json();
            const stageId = stageData.stage?.id || stageData.id;
            stageMap.set(listName.toLowerCase(), stageId);
          }
        }

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Column created: ${listName}`,
        });
      }

      // Step 3: Create cards
      for (let i = 0; i < parsedBoard.cards.length; i++) {
        const card = parsedBoard.cards[i];
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Importing card ${i + 1}/${parsedBoard.cards.length}: ${card.title}`,
        });

        await apiFetch(`/api/projects/${projectId}/videos`, {
          method: "POST",
          body: JSON.stringify({
            title: card.title,
            description: card.description || undefined,
            status: card.listName,
            due_date: card.dueDate || undefined,
          }),
        });

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Imported: ${card.title}`,
        });
      }

      toast({
        title: "Import complete",
        description: `Imported ${parsedBoard.cards.length} cards into "${boardName}"`,
      });

      handleClose(false);
      onSuccess(newBoardId);
    } catch (err: any) {
      setError(err.message || "Import failed");
      setImporting(false);
    }
  };

  return (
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
              {step === "preview" && "Review and confirm your import"}
              {step === "importing" && "Importing your board..."}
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
              {/* Board name input */}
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

              {/* Lists preview */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Columns to create
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {parsedBoard.lists.map((list) => {
                    const count = parsedBoard.cards.filter(
                      (c) => c.listName === list
                    ).length;
                    return (
                      <span
                        key={list}
                        className="px-2 py-1 bg-gray-100 rounded-md text-xs text-gray-700"
                      >
                        {list}{" "}
                        <span className="text-gray-400">({count})</span>
                      </span>
                    );
                  })}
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

          {step === "importing" && (
            <div className="py-4 space-y-4">
              {error ? (
                <div className="text-center">
                  <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-3">
                    <AlertCircle className="h-5 w-5 text-red-500" />
                  </div>
                  <p className="text-sm font-medium text-gray-900 mb-1">Import failed</p>
                  <p className="text-xs text-red-600">{error}</p>
                </div>
              ) : (
                <>
                  <div className="text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-gray-400 mx-auto mb-3" />
                    <p className="text-sm font-medium text-gray-900">
                      Importing...
                    </p>
                    <p className="text-xs text-gray-500 mt-1 truncate max-w-xs mx-auto">
                      {progress.label}
                    </p>
                  </div>

                  {/* Progress bar */}
                  {progress.total > 0 && (
                    <div className="space-y-1">
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gray-900 rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.round((progress.current / progress.total) * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-gray-400 text-right">
                        {progress.current} / {progress.total}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {step !== "importing" && (
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center">
            <div className="ml-auto flex items-center gap-2">
              {step === "preview" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStep("upload");
                    setError(null);
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" />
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
                  onClick={handleImport}
                  disabled={!boardName.trim() || importing}
                >
                  {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Import {parsedBoard?.cards.length} cards
                </Button>
              )}
            </div>
          </div>
        )}

        {step === "importing" && error && (
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleClose(false)}
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setStep("preview");
                setError(null);
                setImporting(false);
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
