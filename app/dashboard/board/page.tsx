"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, FolderPlus, Trello } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KanbanBoard, KanbanBoardHandle } from "@/components/videos/kanban-board";
import { CreateVideoModal } from "@/components/videos/create-video-modal";
import { VideoDetailModal } from "@/components/videos/video-detail-modal";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { PageLayout, PageNavbar, PageToolbar, PageContentNoScroll } from "@/components/page-layout";
import { BoardSelector } from "@/components/board/board-selector";
import { CreateBoardModal } from "@/components/board/create-board-modal";
import { EditBoardModal } from "@/components/board/edit-board-modal";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";

function BoardPageContent() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading, refreshBoards } = useBoard(projectId);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [editBoardModalOpen, setEditBoardModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const kanbanRef = useRef<KanbanBoardHandle>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const loading = authLoading || projectLoading || boardLoading;

  useEffect(() => {
    setRefreshKey(prev => prev + 1);
  }, [projectId, boardId]);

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

  const handleCreateVideo = () => setCreateModalOpen(true);
  const handleEditVideo = (videoId: string) => {
    setSelectedVideoId(videoId);
    setDetailModalOpen(true);
  };
  const handleManageTemplates = () => router.push("/dashboard/templates");
  const handleSuccess = () => setRefreshKey(prev => prev + 1);
  const handleNewColumn = () => kanbanRef.current?.startCreatingColumn();
  const handleCreateBoard = () => setCreateBoardModalOpen(true);
  const handleEditBoard = () => setEditBoardModalOpen(true);
  const handleBoardCreated = (newBoardId: string) => {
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

  return (
    <PageLayout>
      <PageNavbar title="Board" />

      <PageToolbar>
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <BoardSelector
              boards={boards}
              selectedBoardId={boardId}
              onSelectBoard={setBoard}
              onCreateBoard={handleCreateBoard}
              onEditBoard={handleEditBoard}
              onAddColumn={handleNewColumn}
              onManageTemplates={handleManageTemplates}
              loading={boardLoading}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-2"
            onClick={handleCreateVideo}
          >
            <Plus className="h-4 w-4" />
            New Item
          </Button>
        </div>
      </PageToolbar>

      <PageContentNoScroll>
        <div className="h-full">
          {loading ? (
            <KanbanSkeleton />
          ) : (
            <KanbanBoard
              ref={kanbanRef}
              key={refreshKey}
              projectId={projectId}
              boardId={boardId}
              onCreateVideo={handleCreateVideo}
              onEditVideo={handleEditVideo}
              onManageChecklists={handleManageTemplates}
              previewMode={previewMode}
            />
          )}
        </div>
      </PageContentNoScroll>

      <CreateVideoModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        projectId={projectId}
        onSuccess={handleSuccess}
      />

      {selectedVideoId && (
        <VideoDetailModal
          open={detailModalOpen}
          onOpenChange={setDetailModalOpen}
          videoId={selectedVideoId}
          projectId={projectId}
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
          onSuccess={refreshBoards}
        />
      )}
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
