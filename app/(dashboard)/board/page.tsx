"use client";

import { Suspense, useEffect, useState, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import { Plus, FolderPlus, Trello, Upload, Inbox, AlertCircle, Clock, CheckSquare, Eye, MessageSquare, Bell, Loader2, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { PageLayout, PageNavbar, PageContent, PageContentNoScroll } from "@/components/page-layout";
import { BoardSelector } from "@/components/board/board-selector";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useInboxItems } from "@/hooks/use-inbox-items";
import type { PermissionKey } from "@/lib/permissions/types";
import { PageAccessDenied } from "@/components/page-access-denied";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

const KanbanBoard = dynamic(
  () => import("@/components/videos/kanban-board").then((m) => ({ default: m.KanbanBoard })),
  { ssr: false, loading: () => <KanbanSkeleton /> }
);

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

const BoardDashboard = dynamic(
  () => import("@/components/board/board-dashboard").then((m) => ({ default: m.BoardDashboard })),
  { ssr: false, loading: () => <div className="h-full min-h-[400px] flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div> }
);

function BoardPageContent() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { can, loading: permissionsLoading, tier, boardAccessMode, guestLabelIds } = useProjectPermissions(projectId || null);
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading, refreshBoards, showDashboard, clearBoard } = useBoard(projectId);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalStatus, setCreateModalStatus] = useState<string | undefined>();
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [editBoardModalOpen, setEditBoardModalOpen] = useState(false);
  const [dashboardEditBoard, setDashboardEditBoard] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [saveAsTemplateModalOpen, setSaveAsTemplateModalOpen] = useState(false);
  const [templateHint, setTemplateHint] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(new Set());
  const [projectMembers, setProjectMembers] = useState<{ user_id: string; email: string; full_name?: string; avatar_url?: string }[]>([]);
  const kanbanRef = useRef<KanbanBoardHandle>(null);
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const { inboxItems, loading: inboxLoading } = useInboxItems(projectId ?? null, user?.id, refreshKey);

  const visibleInboxItems = useMemo(
    () => inboxItems.filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds]
  );

  const loading = authLoading || projectLoading || boardLoading;

  useEffect(() => {
    setRefreshKey(prev => prev + 1);
  }, [projectId, boardId]);

  useEffect(() => {
    if (!projectId) return;
    async function fetchMembers() {
      try {
        const res = await apiFetch(`/api/projects/${projectId}/team`);
        if (res.ok) {
          const data = await res.json();
          const members = (data.members || []).map((m: any) => ({
            user_id: m.user_id || m.id,
            email: m.email ?? "",
            full_name: m.full_name || m.name,
            avatar_url: m.avatar_url,
          }));
          setProjectMembers(members);
        }
      } catch {
        // silent
      }
    }
    fetchMembers();
  }, [projectId]);

  useEffect(() => {
    const videoId = searchParams.get("video");
    const boardParam = searchParams.get("board");
    if (videoId && projectId) {
      if (boardParam) {
        setBoard(boardParam);
      }
      setSelectedVideoId(videoId);
      setDetailModalOpen(true);
      router.replace("/board", { scroll: false });
    }
  }, [searchParams, projectId, router, setBoard]);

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
  const handleEditVideo = (videoId: string) => {
    setSelectedVideoId(videoId);
    setDetailModalOpen(true);
    kanbanRef.current?.broadcastCardEditing(videoId, true);
  };
  const handleManageTemplates = () => router.push("/templates");
  const handleSuccess = () => setRefreshKey(prev => prev + 1);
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

  if (!user) {
    return null;
  }

  if (!projectId && !loading && !previewMode) {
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

  // Build guest filter for card visibility
  const guestFilter: GuestFilter | undefined = tier === "guest" ? {
    mode: boardAccessMode,
    userId: user?.id,
    labelIds: guestLabelIds,
  } : undefined;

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

  if (noBoardAccess) {
    return null;
  }

  const isGuest = tier === "guest";

  if (showDashboard && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title="Board"
          actions={
            !isGuest ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  onClick={handleImportBoard}
                >
                  <Upload className="h-3 w-3" />
                  Import
                </Button>
                <Button
                  size="sm"
                  className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                  onClick={handleCreateBoard}
                >
                  <Plus className="h-3 w-3" />
                  New board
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
                refreshBoards();
                setRefreshKey(prev => prev + 1);
              }
            }}
            projectId={projectId}
            board={dashboardEditBoardObj}
            onSuccess={refreshBoards}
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
              <Link href="/board/tracking">
                <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs">
                  <BarChart3 className="h-3 w-3" />
                  Tracking
                </Button>
              </Link>
            )}
            {can("board_create_video") && (
              <Button
                size="sm"
                className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                onClick={() => handleCreateVideo()}
              >
                <Plus className="h-3 w-3" />
                New Card
              </Button>
            )}
          </>
        }
        hideDefaultInbox
        endActions={
          <Popover open={inboxOpen} onOpenChange={setInboxOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative h-8 w-8 text-gray-500 hover:text-gray-700"
                aria-label={inboxOpen ? "Close inbox" : "Open inbox"}
              >
                <Inbox className="h-4 w-4" />
                {visibleInboxItems.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-[340px] p-0 z-50 rounded-xl shadow-lg border border-gray-200/80"
              align="end"
              sideOffset={8}
            >
              <div className="flex items-center justify-between px-4 py-3">
                <h4 className="font-semibold text-[13px] text-gray-900">Inbox</h4>
                {visibleInboxItems.length > 0 && (
                  <span className="text-xs font-medium text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                    {visibleInboxItems.length}
                  </span>
                )}
              </div>
              <ScrollArea className="h-[400px]">
                {inboxLoading ? (
                  <div className="p-4 space-y-3">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
                    ))}
                  </div>
                ) : visibleInboxItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                    <div className="h-10 w-10 rounded-full bg-gray-50 flex items-center justify-center mb-3">
                      <Bell className="h-5 w-5 text-gray-300" />
                    </div>
                    <p className="text-sm font-medium text-gray-400">No notifications yet</p>
                    <p className="text-xs text-gray-300 mt-1">You're all caught up!</p>
                  </div>
                ) : (
                  <div>
                    {visibleInboxItems.slice(0, 10).map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-3 hover:bg-gray-50/80 transition-colors cursor-pointer"
                        onClick={() => {
                          setDismissedInboxIds((prev) => new Set(prev).add(item.id));
                          setSelectedVideoId(item.videoId);
                          setDetailModalOpen(true);
                          setInboxOpen(false);
                        }}
                      >
                        <div className="flex gap-3">
                          <div className="mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                            {item.type === "overdue" && <AlertCircle className="h-3.5 w-3.5 text-[#2563EB]" />}
                            {item.type === "due_soon" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                            {item.type === "deadline_reminder" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                            {item.type === "incomplete_checklist" && <CheckSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                            {item.type === "needs_review" && <Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
                            {item.type === "new_comment" && <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] text-gray-900 truncate font-medium">
                              {item.title}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </PopoverContent>
          </Popover>
        }
      />

      <PageContentNoScroll>
        <div className="h-full min-w-0">
          {loading ? (
            <KanbanSkeleton />
          ) : (
            <KanbanBoard
              ref={kanbanRef}
              key={refreshKey}
              projectId={projectId}
              boardId={boardId}
              refreshTrigger={refreshKey}
              onCreateVideo={handleCreateVideo}
              onEditVideo={handleEditVideo}
              onManageChecklists={handleManageTemplates}
              previewMode={previewMode}
              can={(permission) => can(permission as PermissionKey)}
              currentUser={user ? { id: user.id, name: user.full_name || user.email?.split("@")[0] || "User", avatar_url: user.avatar_url } : undefined}
              guestFilter={guestFilter}
            />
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
            if (!open && selectedVideoId) {
              kanbanRef.current?.broadcastCardEditing(selectedVideoId, false);
            }
          }}
          videoId={selectedVideoId}
          projectId={projectId ?? ""}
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
          onOpenChange={(open) => {
            setEditBoardModalOpen(open);
            if (!open) {
              refreshBoards();
              setRefreshKey(prev => prev + 1);
            }
          }}
          projectId={projectId}
          board={currentBoard}
          onSuccess={() => {
            refreshBoards();
            setRefreshKey(prev => prev + 1);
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
          onSuccess={() => {}}
          members={projectMembers}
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
    <Suspense fallback={<PageLayout><PageNavbar title="Board" /><PageContentNoScroll><KanbanSkeleton /></PageContentNoScroll></PageLayout>}>
      <BoardPageContent />
    </Suspense>
  );
}
