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
import {
  SiTrello,
  SiAsana,
  SiLinear,
  SiClickup,
  SiJira,
  SiNotion,
} from "react-icons/si";
import { parseCsvContent } from "@/lib/csv/csv-parser";
import { ParsedBoard, CsvSourceFormat, ColumnMapping, LabelMapping, MemberMappingEntry, MAPPING_VALUES } from "@/lib/csv/types";
import { apiFetch } from "@/lib/api-client";
import { Board, KanbanStage } from "@/lib/types/video.types";
import { TeamMemberInfo } from "@/lib/types/team.types";
import {
  ImportMappingStep,
  buildLabelMappings,
  buildMemberMappings,
} from "@/components/board/import-mapping-step";
import { useToast } from "@/hooks/use-toast";
import {
  IMPORT_PLATFORMS,
  ImportSource,
  PlatformBoard,
} from "@/lib/import/types";
import {
  getTrelloAuthUrl,
  fetchTrelloBoards,
  fetchTrelloBoardData,
} from "@/lib/import/adapters/trello";

interface ImportBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  boards?: Board[];
  currentBoardId?: string;
  onSuccess: (boardId: string) => void;
}

type Step = "source" | "upload" | "platform-boards" | "preview" | "mapping";

const FORMAT_LABELS: Record<CsvSourceFormat, string> = {
  trello: "Trello",
  clickup: "ClickUp",
  notion: "Notion",
  generic: "CSV",
};

const STEP_SUBTITLES: Record<Step, string> = {
  source: "Choose where to import from",
  upload: "Upload a CSV from Trello, ClickUp, Notion, or any tool",
  "platform-boards": "Select a board to import",
  preview: "Choose where to import your data",
  mapping: "Map columns, labels and members",
};

interface ImportProgress {
  current: number;
  total: number;
  label: string;
}

type ImportStatus = "importing" | "complete" | "error";

const CREATE_NEW_VALUE = MAPPING_VALUES.CREATE_NEW;

// Icon mapping for platform cards
const PLATFORM_ICONS: Partial<Record<ImportSource, React.ComponentType<{ className?: string; style?: React.CSSProperties }>>> = {
  trello: SiTrello,
  asana: SiAsana,
  linear: SiLinear,
  clickup: SiClickup,
  jira: SiJira,
  notion: SiNotion,
};

export function ImportBoardModal({
  open,
  onOpenChange,
  projectId,
  boards = [],
  currentBoardId,
  onSuccess,
}: ImportBoardModalProps) {
  const [step, setStep] = useState<Step>("source");
  const [importSource, setImportSource] = useState<ImportSource | null>(null);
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
  const [labelMappings, setLabelMappings] = useState<LabelMapping[]>([]);
  const [memberMappings, setMemberMappings] = useState<MemberMappingEntry[]>([]);
  const [existingLabels, setExistingLabels] = useState<{ id: string; name: string; color: string }[]>([]);
  const [existingMembers, setExistingMembers] = useState<TeamMemberInfo[]>([]);

  // Progress panel state
  const [importStatus, setImportStatus] = useState<ImportStatus | null>(null);
  const [progress, setProgress] = useState<ImportProgress>({ current: 0, total: 0, label: "" });
  const [importError, setImportError] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);

  // Platform import state
  const [trelloToken, setTrelloToken] = useState<string | null>(null);
  const [platformBoards, setPlatformBoards] = useState<PlatformBoard[]>([]);
  const [selectedPlatformBoardId, setSelectedPlatformBoardId] = useState<string | null>(null);
  const [loadingPlatformBoards, setLoadingPlatformBoards] = useState(false);
  const [loadingBoardData, setLoadingBoardData] = useState(false);

  // Upvoted "coming soon" platforms (localStorage-persisted)
  const [upvotedPlatforms, setUpvotedPlatforms] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const stored = localStorage.getItem("import-platform-upvotes");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleUpvote = useCallback((platformId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setUpvotedPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(platformId)) {
        next.delete(platformId);
      } else {
        next.add(platformId);
      }
      localStorage.setItem("import-platform-upvotes", JSON.stringify([...next]));
      return next;
    });
  }, []);

  // Guard against double-click triggering multiple imports
  const importStartedRef = useRef(false);

  // Keep a ref to parsed data for retry
  const importDataRef = useRef<{
    parsedBoard: ParsedBoard;
    boardName: string;
    targetBoardId: string | null;
    columnMappings: ColumnMapping[];
    labelMappings: LabelMapping[];
    memberMappings: MemberMappingEntry[];
  } | null>(null);

  const resetModal = () => {
    setStep("source");
    setImportSource(null);
    setParsedBoard(null);
    setBoardName("");
    setFileName("");
    setError(null);
    setTargetBoardId(null);
    setImportMode("new");
    setColumnMappings([]);
    setExistingStages([]);
    setLabelMappings([]);
    setMemberMappings([]);
    setExistingLabels([]);
    setExistingMembers([]);
    setPlatformBoards([]);
    setSelectedPlatformBoardId(null);
    setLoadingPlatformBoards(false);
    setLoadingBoardData(false);
    importStartedRef.current = false;
    // Don't reset trelloToken — keep it so re-opening doesn't require re-auth
  };

  const dismissPanel = () => {
    setImportStatus(null);
    setProgress({ current: 0, total: 0, label: "" });
    setImportError(null);
    setMinimized(false);
    importDataRef.current = null;
    importStartedRef.current = false;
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

  // --- Source picker handlers ---

  const handleSourceSelect = (source: ImportSource) => {
    setImportSource(source);
    setError(null);

    if (source === "csv") {
      setStep("upload");
    } else if (source === "trello") {
      if (trelloToken) {
        // Already have a token — go straight to board picker
        loadTrelloBoards(trelloToken);
      } else {
        openTrelloAuth();
      }
    }
  };

  // --- Trello OAuth popup ---

  const openTrelloAuth = async () => {
    let url: string;
    try {
      url = await getTrelloAuthUrl();
    } catch (err: any) {
      toast({
        title: "Trello connection failed",
        description: err.message || "Could not get Trello auth URL.",
        variant: "destructive",
      });
      return;
    }
    const w = 560;
    const h = 700;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;

    const popup = window.open(
      url,
      "trello_import_popup",
      `width=${w},height=${h},left=${left},top=${top},scrollbars=yes`
    );

    if (!popup) {
      toast({
        title: "Popup blocked",
        description: "Please allow popups for this site to connect to Trello.",
        variant: "destructive",
      });
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "trello-import-token" && event.data.token) {
        window.removeEventListener("message", handleMessage);
        const token = event.data.token as string;
        setTrelloToken(token);
        loadTrelloBoards(token);
      }
    };

    window.addEventListener("message", handleMessage);

    // Poll for popup being closed without completing auth
    const poll = setInterval(() => {
      if (popup.closed) {
        clearInterval(poll);
        window.removeEventListener("message", handleMessage);
      }
    }, 300);
  };

  const loadTrelloBoards = async (token: string) => {
    setStep("platform-boards");
    setLoadingPlatformBoards(true);
    setError(null);
    try {
      const boards = await fetchTrelloBoards(token);
      setPlatformBoards(boards);
    } catch (err: any) {
      setError(err.message || "Failed to load boards");
      // Token may be expired — clear it so user can re-auth
      if (err.message?.includes("401") || err.message?.includes("Unauthorized")) {
        setTrelloToken(null);
      }
    } finally {
      setLoadingPlatformBoards(false);
    }
  };

  const handlePlatformBoardSelect = async () => {
    if (!selectedPlatformBoardId || !trelloToken) return;

    setLoadingBoardData(true);
    setError(null);
    try {
      const parsed = await fetchTrelloBoardData(trelloToken, selectedPlatformBoardId);
      const selected = platformBoards.find((b) => b.id === selectedPlatformBoardId);
      setParsedBoard(parsed);
      setBoardName(selected?.name || "Imported Board");
      setStep("preview");
    } catch (err: any) {
      setError(err.message || "Failed to fetch board data");
    } finally {
      setLoadingBoardData(false);
    }
  };

  // --- CSV upload handlers (unchanged) ---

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

  // Fetch existing stages for a board (pure data — caller manages loading state)
  const fetchStagesForBoard = async (boardId: string): Promise<KanbanStage[]> => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/stages?board_id=${boardId}`);
      if (res.ok) {
        const data = await res.json();
        return (data.stages || []) as KanbanStage[];
      }
    } catch {
      // silent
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

  // Advance from preview — always show mapping step
  const handleNextFromPreview = async () => {
    if (!parsedBoard) return;

    setLoadingStages(true);

    try {
      // Fetch existing stages (if importing into existing board)
      let stages: KanbanStage[] = [];
      if (importMode === "existing" && targetBoardId) {
        stages = await fetchStagesForBoard(targetBoardId);
      }
      setExistingStages(stages);
      setColumnMappings(buildColumnMappings(parsedBoard, stages));

      // Fetch existing labels and team members in parallel
      const [labelsRes, teamRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/labels`).catch(() => null),
        apiFetch(`/api/projects/${projectId}/team`).catch(() => null),
      ]);

      let labels: { id: string; name: string; color: string }[] = [];
      let members: TeamMemberInfo[] = [];

      if (labelsRes?.ok) {
        labels = await labelsRes.json().catch(() => []);
        if (!Array.isArray(labels)) labels = [];
      }
      if (teamRes?.ok) {
        const teamData = await teamRes.json().catch(() => ({ members: [] }));
        members = teamData.members || [];
      }

      setExistingLabels(labels);
      setExistingMembers(members);
      setLabelMappings(buildLabelMappings(parsedBoard, labels));
      setMemberMappings(buildMemberMappings(parsedBoard, members));
      setStep("mapping");
    } finally {
      setLoadingStages(false);
    }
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
    mappings: ColumnMapping[],
    lblMappings: LabelMapping[] = [],
    memMappings: MemberMappingEntry[] = []
  ) => {
    setImportStatus("importing");
    setImportError(null);
    setMinimized(false);

    const columnsToCreate = mappings.filter((m) => m.action === "create");
    const labelsToCreate = lblMappings.filter((m) => m.action === "create");
    const membersToInvite = memMappings.filter((m) => m.action === "invite" && m.inviteEmail);
    const needsNewBoard = boardId === null;

    // Progress tracks board + columns + labels + invites + cards.
    // Assignment pass runs after and shows as "Finalizing..." without numbered progress.
    const totalSteps =
      (needsNewBoard ? 1 : 0) +
      columnsToCreate.length +
      labelsToCreate.length +
      membersToInvite.length +
      board.cards.length;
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

        // Remove auto-created default stages so only imported columns remain
        try {
          const stagesRes = await apiFetch(
            `/api/projects/${projectId}/stages?board_id=${finalBoardId}`
          );
          if (stagesRes.ok) {
            const stagesData = await stagesRes.json();
            const defaultStages = stagesData.stages || [];
            for (const stage of defaultStages) {
              await apiFetch(
                `/api/projects/${projectId}/stages/${stage.id}`,
                { method: "DELETE" }
              );
            }
          }
        } catch {
          // Non-fatal — import can still proceed with extra columns
        }
      }

      // Step 2: Create columns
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

      // Step 3: Create labels and build label ID map
      const labelIdMap = new Map<string, string>(); // importedName -> labelId

      // Pre-populate with mapped labels
      for (const lm of lblMappings) {
        if (lm.action === "map" && lm.targetLabelId) {
          labelIdMap.set(lm.importedName, lm.targetLabelId);
        }
      }

      // Create new labels
      for (const lm of labelsToCreate) {
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Creating label: ${lm.importedName}`,
        });

        try {
          const res = await apiFetch(`/api/projects/${projectId}/labels`, {
            method: "POST",
            body: JSON.stringify({ name: lm.importedName, color: lm.color }),
          });
          if (res.ok) {
            const created = await res.json();
            labelIdMap.set(lm.importedName, created.id);
          }
        } catch {
          // Non-fatal — label just won't be assigned
        }

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Label created: ${lm.importedName}`,
        });
      }

      // Step 4: Invite members and build member ID map
      const memberIdMap = new Map<string, string>(); // importedName -> userId

      // Pre-populate with mapped members
      for (const mm of memMappings) {
        if (mm.action === "map" && mm.targetUserId) {
          memberIdMap.set(mm.importedName, mm.targetUserId);
        }
      }

      // Send invites (best-effort — endpoint may not exist yet)
      for (const mm of membersToInvite) {
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Inviting: ${mm.inviteEmail}`,
        });

        try {
          await apiFetch(`/api/projects/${projectId}/team`, {
            method: "POST",
            body: JSON.stringify({
              email: mm.inviteEmail,
              user_type: "freelancer",
            }),
          });
        } catch {
          // Non-fatal — invite endpoint may not be implemented yet
        }

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Invited: ${mm.inviteEmail}`,
        });
      }

      // Step 5: Create cards and capture IDs
      const createdCards: { videoId: string; card: typeof board.cards[0] }[] = [];

      for (let i = 0; i < board.cards.length; i++) {
        const card = board.cards[i];
        const resolvedStatus = resolveStatus(card.listName, mappings);
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Importing card ${i + 1}/${board.cards.length}: ${card.title}`,
        });

        try {
          const res = await apiFetch(`/api/projects/${projectId}/videos`, {
            method: "POST",
            body: JSON.stringify({
              title: card.title,
              description: card.description || undefined,
              status: resolvedStatus,
              due_date: card.dueDate || undefined,
              board_id: finalBoardId,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const videoId = data.video?.id;
            if (videoId) {
              createdCards.push({ videoId, card });
            }
          }
        } catch {
          // Non-fatal — continue with other cards
        }

        currentStep++;
        setProgress({
          current: currentStep,
          total: totalSteps,
          label: `Imported: ${card.title}`,
        });
      }

      // Step 6: Post-creation pass — assign labels and members to cards
      if (createdCards.length > 0 && (labelIdMap.size > 0 || memberIdMap.size > 0)) {
        setProgress({ current: totalSteps, total: totalSteps, label: "Assigning labels and members..." });

        for (const { videoId, card } of createdCards) {
          for (const labelName of card.labels) {
            const labelId = labelIdMap.get(labelName);
            if (labelId) {
              try {
                await apiFetch(
                  `/api/projects/${projectId}/videos/${videoId}/labels`,
                  { method: "POST", body: JSON.stringify({ label_id: labelId }) }
                );
              } catch {
                // Non-fatal
              }
            }
          }

          for (const memberName of card.members) {
            const userId = memberIdMap.get(memberName);
            if (userId) {
              try {
                await apiFetch(
                  `/api/projects/${projectId}/videos/${videoId}/assignees`,
                  { method: "POST", body: JSON.stringify({ user_id: userId }) }
                );
              } catch {
                // Non-fatal — assignee endpoint may be stub
              }
            }
          }
        }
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
      importStartedRef.current = false;
    }
  };

  const handleImport = async () => {
    if (!parsedBoard || importStartedRef.current) return;
    importStartedRef.current = true;

    const name =
      importMode === "existing"
        ? boards.find((b) => b.id === targetBoardId)?.name || boardName.trim()
        : boardName.trim();

    if (importMode === "new" && !name) {
      importStartedRef.current = false;
      return;
    }

    // Save data for retry
    importDataRef.current = {
      parsedBoard,
      boardName: name,
      targetBoardId: importMode === "existing" ? targetBoardId : null,
      columnMappings,
      labelMappings,
      memberMappings,
    };

    // Close the modal and show progress panel
    handleClose(false);
    runImport(
      parsedBoard,
      name,
      importMode === "existing" ? targetBoardId : null,
      columnMappings,
      labelMappings,
      memberMappings
    );
  };

  const handleRetry = () => {
    if (importDataRef.current) {
      runImport(
        importDataRef.current.parsedBoard,
        importDataRef.current.boardName,
        importDataRef.current.targetBoardId,
        importDataRef.current.columnMappings,
        importDataRef.current.labelMappings,
        importDataRef.current.memberMappings
      );
    }
  };

  // --- Back button logic ---

  const handleBack = () => {
    setError(null);
    if (step === "mapping") {
      setStep("preview");
    } else if (step === "preview") {
      if (importSource === "csv") {
        setStep("upload");
      } else {
        setStep("platform-boards");
      }
      setParsedBoard(null);
    } else if (step === "platform-boards") {
      setStep("source");
      setPlatformBoards([]);
      setSelectedPlatformBoardId(null);
    } else if (step === "upload") {
      setStep("source");
    }
  };

  const percentComplete = progress.total > 0
    ? Math.round((progress.current / progress.total) * 100)
    : 0;

  const canAdvanceToMapping =
    importMode === "new" ? !!boardName.trim() : !!targetBoardId;

  const showBackButton = step !== "source";

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className={`p-0 gap-0 overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl ${step === "mapping" ? "max-w-lg" : "max-w-md"}`}>
          <DialogTitle className="sr-only">Import Board</DialogTitle>
          <DialogDescription className="sr-only">
            Import a board from another platform or upload a CSV file
          </DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <Upload className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-semibold text-gray-900">Import board</h2>
              <p className="text-xs text-gray-500 truncate">
                {STEP_SUBTITLES[step]}
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4">
            {/* === Source picker step === */}
            {step === "source" && (
              <div className="space-y-2">
                {IMPORT_PLATFORMS.map((platform) => {
                  const Icon = platform.id === "csv" ? FileSpreadsheet : PLATFORM_ICONS[platform.id];
                  const isAvailable = platform.status === "available";
                  const isMondayDotCom = platform.id === "monday";

                  const isUpvoted = !isAvailable && upvotedPlatforms.has(platform.id);

                  return (
                    <button
                      key={platform.id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => handleSourceSelect(platform.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                        isAvailable
                          ? "border-[#E4E7EB] hover:border-gray-300 hover:bg-gray-50 cursor-pointer"
                          : "border-[#E4E7EB] opacity-60 cursor-default"
                      }`}
                    >
                      <div
                        className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${platform.color}15` }}
                      >
                        {Icon && (
                          <Icon
                            style={{ color: platform.color, width: 16, height: 16 }}
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-700">
                          {isMondayDotCom ? "Monday.com" : platform.name}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {platform.description}
                        </div>
                      </div>
                      {isAvailable ? (
                        <ArrowRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      ) : (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => toggleUpvote(platform.id, e)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleUpvote(platform.id, e as unknown as React.MouseEvent);
                            }
                          }}
                          className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 cursor-pointer transition-colors ${
                            isUpvoted
                              ? "text-primary bg-primary/10 hover:bg-primary/15"
                              : "text-gray-400 bg-gray-100 hover:bg-gray-200"
                          }`}
                        >
                          <ChevronUp className={`h-3 w-3 ${isUpvoted ? "text-primary" : "text-gray-400"}`} />
                          {isUpvoted ? "Requested" : "Coming soon"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* === CSV upload step (unchanged) === */}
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

            {/* === Platform board picker step === */}
            {step === "platform-boards" && (
              <div className="space-y-4">
                {loadingPlatformBoards ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    <p className="text-sm text-gray-500">Loading your boards...</p>
                  </div>
                ) : platformBoards.length === 0 && !error ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-2">
                    <LayoutList className="h-8 w-8 text-gray-300" />
                    <p className="text-sm text-gray-500">No open boards found</p>
                    <p className="text-xs text-gray-400">
                      Make sure you have at least one open board in Trello
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-500">
                        Your Trello boards
                      </label>
                    </div>
                    <div className="space-y-1.5 max-h-[40vh] overflow-y-auto">
                      {platformBoards.map((board) => (
                        <button
                          key={board.id}
                          type="button"
                          onClick={() => setSelectedPlatformBoardId(board.id)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                            selectedPlatformBoardId === board.id
                              ? "border-gray-900 bg-gray-50"
                              : "border-[#E4E7EB] hover:border-gray-300 hover:bg-gray-50"
                          }`}
                        >
                          <div
                            className={`h-4 w-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                              selectedPlatformBoardId === board.id
                                ? "border-gray-900"
                                : "border-gray-300"
                            }`}
                          >
                            {selectedPlatformBoardId === board.id && (
                              <div className="h-2 w-2 rounded-full bg-gray-900" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">
                              {board.name}
                            </div>
                            {board.description && (
                              <div className="text-xs text-gray-500 truncate">
                                {board.description}
                              </div>
                            )}
                          </div>
                          {board.lastActivity && (
                            <span className="text-[10px] text-gray-400 shrink-0">
                              {new Date(board.lastActivity).toLocaleDateString()}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {error && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {error}
                    </div>
                    {!trelloToken && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={openTrelloAuth}
                        className="w-full"
                      >
                        Reconnect to Trello
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* === Preview step === */}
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
                      className="h-9 text-sm"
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
                      <SelectTrigger className="h-9 rounded-lg border-[#E4E7EB] bg-white shadow-sm text-sm">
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
                <div className="flex items-center gap-2 text-[11px] text-gray-400">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>
                    Detected as <strong>{FORMAT_LABELS[parsedBoard.format]}</strong>{" "}
                    {importSource === "csv" ? "export" : "import"}
                  </span>
                  {fileName && (
                    <>
                      <span className="text-gray-300">|</span>
                      <span>{fileName}</span>
                    </>
                  )}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-gray-50 rounded-lg px-3 py-2 text-center">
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
                  <div className="bg-gray-50 rounded-lg px-3 py-2 text-center">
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
                  <div className="bg-gray-50 rounded-lg px-3 py-2 text-center">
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

            {/* === Mapping step === */}
            {step === "mapping" && parsedBoard && (
              <div className="space-y-4">
                <ImportMappingStep
                  columnMappings={columnMappings}
                  onColumnMappingChange={updateMapping}
                  existingStages={existingStages}
                  labelMappings={labelMappings}
                  onLabelMappingsChange={setLabelMappings}
                  memberMappings={memberMappings}
                  onMemberMappingsChange={setMemberMappings}
                  existingLabels={existingLabels}
                  existingMembers={existingMembers}
                  loading={loadingStages}
                />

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
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
              {showBackButton && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleBack}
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
              {step === "platform-boards" && (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={handlePlatformBoardSelect}
                  disabled={!selectedPlatformBoardId || loadingBoardData}
                >
                  {loadingBoardData && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  Next
                </Button>
              )}
              {step === "preview" && (
                <Button
                  size="sm"
                  className="bg-gray-900 text-white hover:bg-gray-800"
                  onClick={handleNextFromPreview}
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
