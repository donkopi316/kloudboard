"use client";

import { Suspense, useEffect, useState, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import { Plus, FolderPlus, Trello, Upload, Loader2, BarChart3, Gift, CheckSquare, ListTodo } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import type { KanbanBoardHandle, GuestFilter } from "@/components/videos/kanban-board";
import {
  BoardPageLoadingShell,
  KanbanBoardShellSkeleton,
} from "@/components/skeletons/board-page-loading-shell";
import { PageLayout, PageNavbar, PageContent, PageContentNoScroll } from "@/components/page-layout";
import { cn } from "@/lib/utils";
import { BoardSelector } from "@/components/board/board-selector";
import { useAuth } from "@/contexts/auth-context";
import { useProjectContext } from "@/contexts/project-context";
import { useBoard, getBoardRouteLoadingVariant } from "@/hooks/use-board";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions/types";
import { PageAccessDenied } from "@/components/page-access-denied";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useInvalidateKanban, useKanbanData, type KanbanData, KANBAN_QUERY_KEY, type KanbanVideo } from "@/hooks/use-kanban-data";
import { useQueryClient } from "@tanstack/react-query";
import { kanbanCardToInitialVideo } from "@/lib/kanban-card-to-initial-video";
import type { VideoWithDetails } from "@/lib/types/video.types";

// Eagerly start loading the kanban chunk (also preloaded in the dashboard layout).
// We avoid next/dynamic here because its ssr:false wrapper always shows the loading
// skeleton for at least one render frame — even when the chunk is already cached —
// causing a flash on every first navigation.
const kanbanPromise =
  typeof window !== "undefined"
    ? import("@/components/videos/kanban-board")
    : null;

function useEagerKanbanBoard() {
  const [Component, setComponent] = useState<typeof import("@/components/videos/kanban-board")["KanbanBoard"] | null>(null);
  useEffect(() => {
    if (!kanbanPromise) return;
    let cancelled = false;
    kanbanPromise.then((m) => {
      if (!cancelled) setComponent(() => m.KanbanBoard);
    });
    return () => { cancelled = true; };
  }, []);
  return Component;
}

const CreateVideoModal = dynamic(
  () => import("@/components/videos/create-video-modal").then((m) => ({ default: m.CreateVideoModal })),
  { ssr: false }
);

const VideoDetailModal = dynamic(
  () => import("@/components/videos/video-detail-modal").then((m) => ({ default: m.VideoDetailModal })),
  { ssr: false }
);

const CreateBoardModal = dynamic(
  () => import("@/components/board/create-board-modal").then((m) => ({ default: m.CreateBoardModal })),
  { ssr: false }
);

const EditBoardModal = dynamic(
  () => import("@/components/board/edit-board-modal").then((m) => ({ default: m.EditBoardModal })),
  { ssr: false }
);

const ImportBoardModal = dynamic(
  () => import("@/components/board/import-board-modal").then((m) => ({ default: m.ImportBoardModal })),
  { ssr: false }
);

const DuplicateBoardModal = dynamic(
  () => import("@/components/board/duplicate-board-modal").then((m) => ({ default: m.DuplicateBoardModal })),
  { ssr: false }
);

const SaveAsTemplateModal = dynamic(
  () => import("@/components/board/save-as-template-modal").then((m) => ({ default: m.SaveAsTemplateModal })),
  { ssr: false }
);

const ShareBoardTemplateModal = dynamic(
  () => import("@/components/board/share-board-template-modal").then((m) => ({ default: m.ShareBoardTemplateModal })),
  { ssr: false }
);

const BoardDashboard = dynamic(
  () => import("@/components/board/board-dashboard").then((m) => ({ default: m.BoardDashboard })),
  { ssr: false }
);

const TasksEmbed = dynamic(
  () => import("@/app/(dashboard)/tasks/page").then((m) => ({ default: m.TasksEmbed })),
  { ssr: false }
);

function BoardPageContent() {
  const EagerKanbanBoard = useEagerKanbanBoard();
  const { user } = useAuth();
  const { projectId } = useProjectContext();
  const { can, loading: permissionsLoading, tier, boardAccessMode, guestLabelIds } = useProjectPermissionsContext();
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading, refreshBoards, mergeBoard, showDashboard, clearBoard, hasFetchedOnce } = useBoard(projectId);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalStatus, setCreateModalStatus] = useState<string | undefined>();
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [editBoardModalOpen, setEditBoardModalOpen] = useState(false);
  const [dashboardEditBoard, setDashboardEditBoard] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [saveAsTemplateModalOpen, setSaveAsTemplateModalOpen] = useState(false);
  const [shareBoardTemplateOpen, setShareBoardTemplateOpen] = useState(false);
  const [templateHint, setTemplateHint] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [initialVideoForModal, setInitialVideoForModal] = useState<Partial<VideoWithDetails> | null>(null);
  const { data: rawTeamMembers = [] } = useTeamMembers(projectId);
  const projectMembers = rawTeamMembers.map((m) => ({
    user_id: m.user_id || m.id,
    email: m.email ?? "",
    full_name: m.full_name || undefined,
    avatar_url: m.avatar_url || undefined,
  }));
  const kanbanRef = useRef<KanbanBoardHandle>(null);
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const invalidateKanban = useInvalidateKanban();
  const queryClient = useQueryClient();
  const { data: kanbanData } = useKanbanData(projectId || "", {
    enabled: Boolean(projectId && boardId),
    boardId,
  });

  const boardTab = searchParams.get("tab") === "tasks" ? "tasks" as const : "board" as const;

  const loading = permissionsLoading || boardLoading;
  const loadingShellVariant = useMemo(
    () => getBoardRouteLoadingVariant(projectId),
    [projectId],
  );

  useEffect(() => {
    if (!projectId || !boardId) return;
    void import("@/components/videos/video-detail-modal");
  }, [projectId, boardId]);

  useEffect(() => {
    const rawVideoId = searchParams.get("video");
    const rawBoardParam = searchParams.get("board");
    const videoId = rawVideoId?.trim();
    const boardParam = rawBoardParam?.trim();
    if (videoId && projectId) {
      if (rawBoardParam && !boardParam) {
        toast({
          title: "Invalid board link",
          description: "The board link is malformed. Showing your current board instead.",
          variant: "destructive",
        });
        router.replace("/board", { scroll: false });
        return;
      }

      if (boardParam) {
        const boardExists = boards.some((board) => board.id === boardParam);
        if (boards.length > 0 && !boardExists) {
          toast({
            title: "Board not found",
            description: "The requested board no longer exists.",
            variant: "destructive",
          });
          router.replace("/board", { scroll: false });
          return;
        }
        setBoard(boardParam);
      }
      const resolvedBoardId = boardParam || boardId;
      const cacheKey = resolvedBoardId
        ? ([KANBAN_QUERY_KEY, projectId, resolvedBoardId] as const)
        : ([KANBAN_QUERY_KEY, projectId] as const);
      const data = queryClient.getQueryData<KanbanData>(cacheKey);
      const v = data
        ? [...(data.videos || []), ...(data.archivedVideos || [])].find((x) => x.id === videoId)
        : undefined;
      setInitialVideoForModal(
        v ? kanbanCardToInitialVideo(v, projectId, resolvedBoardId ?? null) : null
      );
      if (data && !v) {
        toast({
          title: "Card not found",
          description: "We couldn't find that card. Showing your board instead.",
          variant: "destructive",
        });
        router.replace("/board", { scroll: false });
        return;
      }

      setSelectedVideoId(videoId);
      setDetailModalOpen(true);
      router.replace("/board", { scroll: false });
    }
  }, [searchParams, projectId, router, setBoard, queryClient, boardId, boards, toast]);

  useEffect(() => {
    if (searchParams.get("hint") === "save-template") {
      setTemplateHint(true);
      router.replace("/board", { scroll: false });
    }
  }, [searchParams, router]);

  // Check for preview mode - supports ?preview=true or ?preview=1|2|3 for variants
  const previewParam = searchParams.get("preview");
  const previewMode = previewParam !== null && previewParam !== "false";
  const previewVariant = previewParam ? (parseInt(previewParam) || 3) as 1 | 2 | 3 : 3;

  const handleCreateVideo = (status?: string) => {
    setCreateModalStatus(status);
    setCreateModalOpen(true);
  };
  const handleEditVideo = useCallback(
    (video: KanbanVideo) => {
      if (!projectId) return;
      setSelectedVideoId(video.id);
      setInitialVideoForModal(kanbanCardToInitialVideo(video, projectId, boardId ?? null));
      setDetailModalOpen(true);
    },
    [projectId, boardId]
  );

  useEffect(() => {
    if (!detailModalOpen || !selectedVideoId || !projectId || !boardId || !kanbanData) return;
    const v = [...kanbanData.videos, ...(kanbanData.archivedVideos || [])].find(
      (x) => x.id === selectedVideoId,
    );
    if (!v) return;
    setInitialVideoForModal((prev) => {
      if (prev?.id === v.id && prev.title === v.title && prev.status === v.status) return prev;
      return kanbanCardToInitialVideo(v, projectId, boardId);
    });
  }, [detailModalOpen, selectedVideoId, projectId, boardId, kanbanData]);

  const handleManageTemplates = () => router.push("/templates");
  const handleSuccess = () => {
    if (projectId) invalidateKanban(projectId, boardId ?? undefined);
  };
  const handleCreateBoard = () => setCreateBoardModalOpen(true);
  const handleEditBoard = () => setEditBoardModalOpen(true);
  const handleBoardCreated = (newBoardId: string) => {
    refreshBoards();
    setBoard(newBoardId);
  };
  const handleDashboardEditBoard = (boardId: string) => {
    setDashboardEditBoard(boardId);
  };
  const dashboardEditBoardObj = boards.find((b) => b.id === dashboardEditBoard) || null;

  const handleDeleteBoard = (deletedBoardId: string) => {
    refreshBoards();
    clearBoard();
    localStorage.removeItem(`selectedBoardId_${projectId}`);
  };
  const handleOpenDeleteConfirm = () => {
    setDeleteConfirmText("");
    setDeleteConfirmOpen(true);
  };
  const handleConfirmDeleteBoard = async () => {
    if (!currentBoard) return;
    setDeleting(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${currentBoard.id}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        toast({ title: "Board deleted" });
        setDeleteConfirmOpen(false);
        handleDeleteBoard(currentBoard.id);
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to delete board",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete board",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleImportBoard = () => setImportModalOpen(true);
  const handleImportSuccess = (newBoardId: string) => {
    refreshBoards();
    setBoard(newBoardId);
  };
  const handleDuplicateBoard = () => setDuplicateModalOpen(true);
  const handleSaveAsTemplate = () => setSaveAsTemplateModalOpen(true);
  const handleDuplicateSuccess = (newBoardId: string) => {
    refreshBoards();
    setBoard(newBoardId);
  };

  const noBoardAccess = Boolean(projectId && !permissionsLoading && !can("page_board"));

  useEffect(() => {
    if (!noBoardAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      projectId || null,
    );
    if (target && target !== pathname) {
      router.replace(target);
    }
  }, [noBoardAccess, can, projectId, pathname, router]);

  if (!user) {
    return null;
  }

  if (loading) {
    return <BoardPageLoadingShell variant={loadingShellVariant} />;
  }

  if (!projectId && !previewMode) {
    return (
      <PageLayout>
        <PageNavbar title="Board" />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
          <div className="text-center max-w-sm">
            <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
              <Trello className="h-7 w-7 text-gray-400" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
            <p className="text-sm text-gray-500 mb-6">
              Create a project to start organizing your workflow.
            </p>
            <Button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('createProject'));
              }}
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              <FolderPlus className="h-4 w-4 mr-2" />
              Create project
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  // Build guest filter for card visibility (only when we have a concrete mode)
  const guestFilter: GuestFilter | undefined =
    tier === "guest" && boardAccessMode
      ? {
        mode: boardAccessMode,
        userId: user?.id,
        labelIds: guestLabelIds,
      }
      : undefined;

  if (noBoardAccess) {
    return null;
  }

  const isGuest = tier === "guest";

  if (showDashboard || boardTab === "tasks") {
    const tabToggle = (
      <div className="flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5 shrink min-w-0">
        <button
          onClick={() => router.replace("/board", { scroll: false })}
          className={cn(
            "flex items-center gap-1.5 h-7 px-2 sm:px-3 rounded-md text-[12px] font-medium transition-all whitespace-nowrap",
            boardTab === "board"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
          )}
        >
          <Trello className="h-3.5 w-3.5 shrink-0" />
          Boards
        </button>
        <button
          onClick={() => router.replace("/board?tab=tasks", { scroll: false })}
          className={cn(
            "flex items-center gap-1.5 h-7 px-2 sm:px-3 rounded-md text-[12px] font-medium transition-all whitespace-nowrap",
            boardTab === "tasks"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
          )}
        >
          <CheckSquare className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">My Tasks</span>
          <span className="sm:hidden">Tasks</span>
        </button>
      </div>
    );

    if (boardTab === "tasks") {
      return (
        <PageLayout>
          <PageNavbar
            title={tabToggle}
          />
          <TasksEmbed />
        </PageLayout>
      );
    }

    return (
      <PageLayout>
        <PageNavbar
          title={tabToggle}
          actions={
            !isGuest ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 text-xs px-2 sm:px-3"
                  onClick={handleImportBoard}
                  title="Import"
                >
                  <Upload className="h-3 w-3" />
                  <span className="hidden sm:inline">Import</span>
                </Button>
                <Button
                  size="sm"
                  className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm px-2 sm:px-3"
                  onClick={handleCreateBoard}
                >
                  <Plus className="h-3 w-3" />
                  <span className="hidden sm:inline">New board</span>
                  <span className="sm:hidden">New</span>
                </Button>
              </>
            ) : undefined
          }
        />
        <PageContent className="px-0 py-0">
          <BoardDashboard
            projectId={projectId ?? ""}
            boards={boards}
            onSelectBoard={setBoard}
            onCreateBoard={handleCreateBoard}
            onImportCsv={handleImportBoard}
            onEditBoard={handleDashboardEditBoard}
            members={projectMembers}
          />
        </PageContent>

        <CreateBoardModal
          open={createBoardModalOpen}
          onOpenChange={setCreateBoardModalOpen}
          projectId={projectId}
          onSuccess={handleBoardCreated}
        />

        <ImportBoardModal
          open={importModalOpen}
          onOpenChange={setImportModalOpen}
          projectId={projectId}
          boards={boards}
          onSuccess={handleImportSuccess}
        />

        {dashboardEditBoardObj && (
          <EditBoardModal
            open={!!dashboardEditBoard}
            onOpenChange={(open) => {
              if (!open) {
                setDashboardEditBoard(null);
              }
            }}
            projectId={projectId}
            board={dashboardEditBoardObj}
            onSuccess={async (updated) => {
              await refreshBoards();
              if (updated) mergeBoard(updated);
              if (projectId) invalidateKanban(projectId, updated?.id ?? undefined);
            }}
            onDelete={(boardId) => {
              setDashboardEditBoard(null);
              handleDeleteBoard(boardId);
            }}
            members={projectMembers}
          />
        )}
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <button
              onClick={clearBoard}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Board
            </button>
            <span className="text-gray-300 mx-0.5">/</span>
            <BoardSelector
              boards={boards}
              selectedBoardId={boardId}
              onSelectBoard={setBoard}
              onCreateBoard={!isGuest ? handleCreateBoard : undefined}
              onEditBoard={!isGuest ? handleEditBoard : undefined}
              onManageTemplates={!isGuest ? handleManageTemplates : undefined}
              onDuplicateBoard={!isGuest ? handleDuplicateBoard : undefined}
              onSaveAsTemplate={!isGuest ? handleSaveAsTemplate : undefined}
              onDeleteBoard={!isGuest ? handleOpenDeleteConfirm : undefined}
              loading={boardLoading}
              showTemplateHint={templateHint}
              onTemplateHintDismissed={() => setTemplateHint(false)}
            />
          </div>
        }
        actions={
          <>
            {!isGuest && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/board/tracking">
                    <Button variant="ghost" size="icon" className="hidden sm:flex h-7 w-7 text-gray-500 hover:text-gray-900">
                      <BarChart3 className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Tracking</TooltipContent>
              </Tooltip>
            )}
            {!isGuest && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hidden sm:flex h-7 w-7 text-gray-500 hover:text-gray-900"
                    onClick={() => setShareBoardTemplateOpen(true)}
                  >
                    <Gift className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Share & Earn</TooltipContent>
              </Tooltip>
            )}
            {can("board_create_video") && (
              <Button
                size="sm"
                className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                onClick={() => handleCreateVideo()}
              >
                <Plus className="h-3 w-3" />
                <span className="hidden sm:inline">New Card</span>
              </Button>
            )}
          </>
        }
      />

      <PageContentNoScroll className="px-0">
        <div className="h-full min-w-0">
            {EagerKanbanBoard ? (
              <EagerKanbanBoard
                ref={kanbanRef}
                key={boardId || projectId}
                projectId={projectId}
                boardId={boardId}
                onCreateVideo={handleCreateVideo}
                onEditVideo={handleEditVideo}
                onManageChecklists={handleManageTemplates}
                previewMode={previewMode}
                can={(permission) => can(permission as PermissionKey)}
                guestFilter={guestFilter}
              />
            ) : (
              <KanbanBoardShellSkeleton />
            )}
        </div>
      </PageContentNoScroll>

      <CreateVideoModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        projectId={projectId}
        boardId={boardId}
        initialStatus={createModalStatus}
        onSuccess={handleSuccess}
      />

      {selectedVideoId && (
        <VideoDetailModal
          open={detailModalOpen}
          onOpenChange={(open) => {
            setDetailModalOpen(open);
            if (!open) setInitialVideoForModal(null);
          }}
          videoId={selectedVideoId}
          projectId={projectId ?? ""}
          boardId={boardId || undefined}
          boardName={currentBoard?.name}
          initialVideo={initialVideoForModal}
          initialStages={kanbanData?.stages}
          initialTeamMembers={projectMembers.map((m) => ({ ...m, role: "member" as const }))}
          onSuccess={handleSuccess}
          previewMode={previewMode}
          previewVariant={previewVariant}
        />
      )}

      <CreateBoardModal
        open={createBoardModalOpen}
        onOpenChange={setCreateBoardModalOpen}
        projectId={projectId}
        onSuccess={handleBoardCreated}
      />

      {currentBoard && (
        <EditBoardModal
          open={editBoardModalOpen}
          onOpenChange={setEditBoardModalOpen}
          projectId={projectId}
          board={currentBoard}
          onSuccess={async (updated) => {
            await refreshBoards();
            if (updated) mergeBoard(updated);
            if (projectId) invalidateKanban(projectId, boardId ?? undefined);
          }}
          onDelete={handleDeleteBoard}
          members={projectMembers}
        />
      )}

      <ImportBoardModal
        open={importModalOpen}
        onOpenChange={setImportModalOpen}
        projectId={projectId}
        boards={boards}
        currentBoardId={boardId}
        onSuccess={handleImportSuccess}
      />

      {currentBoard && (
        <DuplicateBoardModal
          open={duplicateModalOpen}
          onOpenChange={setDuplicateModalOpen}
          projectId={projectId}
          board={currentBoard}
          onSuccess={handleDuplicateSuccess}
        />
      )}

      {currentBoard && (
        <SaveAsTemplateModal
          open={saveAsTemplateModalOpen}
          onOpenChange={setSaveAsTemplateModalOpen}
          projectId={projectId}
          board={currentBoard}
          onSuccess={() => { }}
          members={projectMembers}
        />
      )}

      {currentBoard && (
        <ShareBoardTemplateModal
          open={shareBoardTemplateOpen}
          onOpenChange={setShareBoardTemplateOpen}
          projectId={projectId}
          board={currentBoard}
        />
      )}

      <AlertDialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          setDeleteConfirmOpen(open);
          if (!open) setDeleteConfirmText("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this board?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{currentBoard?.name}</strong> and all
              its columns. Cards will be unlinked but not deleted. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500">
              Type &quot;{currentBoard?.name}&quot; to confirm
            </label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={currentBoard?.name}
              className="h-9 text-sm"
              autoFocus
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} className="border-0 shadow-none">
              Cancel
            </AlertDialogCancel>
            <Button
              onClick={handleConfirmDeleteBoard}
              disabled={deleteConfirmText !== currentBoard?.name || deleting}
              className="rounded-xl bg-red-600 text-white hover:bg-red-700"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete board
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}

export default function BoardPage() {
  return (
    <Suspense fallback={<BoardPageLoadingShell />}>
      <BoardPageContent />
    </Suspense>
  );
}
