"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Settings, Layout, FolderPlus, Trello } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KanbanBoard } from "@/components/videos/kanban-board";
import { CreateVideoModal } from "@/components/videos/create-video-modal";
import { VideoDetailModal } from "@/components/videos/video-detail-modal";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { PageLayout, PageNavbar, PageToolbar, PageContentNoScroll } from "@/components/page-layout";
import { ManageColumnsModal } from "@/components/board/manage-columns-modal";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";

export default function BoardPage() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [manageColumnsOpen, setManageColumnsOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const loading = authLoading || projectLoading;

  useEffect(() => {
    setRefreshKey(prev => prev + 1);
  }, [projectId]);

  useEffect(() => {
    const videoId = searchParams.get("video");
    if (videoId && projectId) {
      setSelectedVideoId(videoId);
      setDetailModalOpen(true);
      router.replace("/dashboard/board", { scroll: false });
    }
  }, [searchParams, projectId, router]);

  const handleCreateVideo = () => setCreateModalOpen(true);
  const handleEditVideo = (videoId: string) => {
    setSelectedVideoId(videoId);
    setDetailModalOpen(true);
  };
  const handleManageTemplates = () => router.push("/dashboard/templates");
  const handleSuccess = () => setRefreshKey(prev => prev + 1);

  if (!user) {
    return null;
  }

  if (!projectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar title="Board" />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
          <div className="text-center max-w-md">
            <div className="h-20 w-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Trello className="h-10 w-10 text-primary" />
            </div>
            <h2 className="text-2xl font-bold mb-3">Welcome to Your Board</h2>
            <p className="text-muted-foreground mb-6">
              Create your first project to start managing tasks, tracking progress, and collaborating with your team.
            </p>
            <Button 
              size="lg"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('createProject'));
              }}
              className="gap-2"
            >
              <FolderPlus className="h-5 w-5" />
              Create Your First Project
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
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setManageColumnsOpen(true)}
              className="bg-white !rounded-[5px]"
            >
              <Layout className="h-4 w-4 mr-2" />
              Manage Columns
            </Button>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleManageTemplates} 
              className="bg-white !rounded-[5px]"
            >
              <Settings className="h-4 w-4 mr-2" />
              Templates
            </Button>
          </div>
          <Button 
            onClick={handleCreateVideo} 
            size="sm"
            className="bg-[#2463eb] text-white hover:bg-[#4a7cf5] !rounded-[5px]"
          >
            <Plus className="h-4 w-4 mr-2" />
            New Item
          </Button>
        </div>
      </PageToolbar>

      <PageContentNoScroll>
        <div className="h-full px-8 pt-4">
          {loading ? (
            <KanbanSkeleton />
          ) : (
            <KanbanBoard
              key={refreshKey}
              projectId={projectId}
              onCreateVideo={handleCreateVideo}
              onEditVideo={handleEditVideo}
              onManageChecklists={handleManageTemplates}
              onManageColumns={() => setManageColumnsOpen(true)}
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
        />
      )}

      <ManageColumnsModal
        open={manageColumnsOpen}
        onOpenChange={setManageColumnsOpen}
        projectId={projectId}
        onSuccess={handleSuccess}
      />
    </PageLayout>
  );
}
