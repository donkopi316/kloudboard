"use client";

import { Suspense, useEffect, useState, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, FolderPlus, Trello, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { KanbanBoardHandle } from "@/components/videos/kanban-board";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { PageLayout, PageNavbar, PageContent, PageContentNoScroll } from "@/components/page-layout";
import { BoardSelector } from "@/components/board/board-selector";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions/types";
import { PageAccessDenied } from "@/components/page-access-denied";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";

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

const BoardDashboard = dynamic(
  () => import("@/components/board/board-dashboard").then((m) => ({ default: m.BoardDashboard })),
  { ssr: false, loading: () => <div className="h-full min-h-[400px] flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div> }
);

function BoardPageContent() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { can, loading: permissionsLoading } = useProjectPermissions(projectId || null);
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading, refreshBoards, showDashboard, clearBoard } = useBoard(projectId);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalStatus, setCreateModalStatus] = useState<string | undefined>();
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [editBoardModalOpen, setEditBoardModalOpen] = useState(false);
  const [dashboardEditBoard, setDashboardEditBoard] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [projectMembers, setProjectMembers] = useState<{ user_id: string; email: string; full_name?: string; avatar_url?: string }[]>([]);
  const kanbanRef = useRef<KanbanBoardHandle>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const supabase = createClient();

  const loading = authLoading || projectLoading || boardLoading;

  useEffect(() => {
    setRefreshKey(prev => prev + 1);
  }, [projectId, boardId]);

  useEffect(() => {
    if (!projectId) return;
    async function fetchMembers() {
      const { data: membersData } = await supabase
        .from("project_members")
        .select("user_id")
        .eq("project_id", projectId);
      const userIds = (membersData || []).map((m) => m.user_id).filter(Boolean);
      if (userIds.length === 0) {
        setProjectMembers([]);
        return;
      }
      const { data: usersData } = await supabase
        .from("users")
        .select("id, email, full_name, avatar_url")
        .in("id", userIds);
      const userMap = new Map((usersData || []).map((u) => [u.id, u]));
      const normalized = (membersData || []).map((m) => {
        const u = userMap.get(m.user_id);
        return {
          user_id: m.user_id,
          email: u?.email ?? "",
          full_name: u?.full_name,
          avatar_url: u?.avatar_url,
        };
      });
      setProjectMembers(normalized);
    }
    fetchMembers();
  }, [projectId, supabase]);

  useEffect(() => {
    const videoId = searchParams.get("video");
    if (videoId && projectId) {
      setSelectedVideoId(videoId);
      setDetailModalOpen(true);
      router.replace("/dashboard/board", { scroll: false });
    }
  }, [searchParams, projectId, router]);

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
  };
  const handleManageTemplates = () => router.push("/dashboard/templates");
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

  const handleDeleteBoard = (boardId: string) => {
    refreshBoards();
    clearBoard();
    localStorage.removeItem(`selectedBoardId_${projectId}`);
  };

  const handleImportBoard = () => setImportModalOpen(true);
  const handleImportSuccess = (newBoardId: string) => {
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

  if (showDashboard && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title="Board"
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 text-xs"
                onClick={handleImportBoard}
              >
                <Upload className="h-3 w-3" />
                Import CSV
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
              if (!open) setDashboardEditBoard(null);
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
              onCreateBoard={handleCreateBoard}
              onEditBoard={handleEditBoard}
              onManageTemplates={handleManageTemplates}
              loading={boardLoading}
            />
          </div>
        }
        actions={
          can("board_create_video") ? (
            <Button
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
              onClick={() => handleCreateVideo()}
            >
              <Plus className="h-3 w-3" />
              New Item
            </Button>
          ) : undefined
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
          onOpenChange={setDetailModalOpen}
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
          onOpenChange={setEditBoardModalOpen}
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
