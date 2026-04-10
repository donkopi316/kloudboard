"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Settings, Layout, FolderPlus, Trello } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KanbanBoard } from "@/components/videos/kanban-board";
import { CreateVideoModal } from "@/components/videos/create-video-modal";
import { VideoDetailModal } from "@/components/videos/video-detail-modal";
import { CreateTemplateModal } from "@/components/templates/create-template-modal";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { PageLayout, PageNavbar, PageToolbar, PageContentNoScroll } from "@/components/page-layout";
import { ManageColumnsModal } from "@/components/board/manage-columns-modal";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import type { PermissionKey } from "@/lib/permissions/types";
import type { KanbanStage, VideoWithDetails } from "@/lib/types/video.types";
import { kanbanCardToInitialVideo } from "@/lib/kanban-card-to-initial-video";
import { KANBAN_QUERY_KEY, useInvalidateKanban, type KanbanData, type KanbanVideo } from "@/hooks/use-kanban-data";

export default function BoardPage() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { boardId, boards, loading: boardSelectionLoading } = useBoard(projectId ?? undefined);
  const { can, loading: permissionsLoading } = useProjectPermissionsContext();
  const { toast } = useToast();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [initialVideoForModal, setInitialVideoForModal] = useState<Partial<VideoWithDetails> | null>(null);
  const [creatingFromTemplate, setCreatingFromTemplate] = useState<{ stageName: string; template: { name: string; description?: string } } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [manageColumnsOpen, setManageColumnsOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [boardStages, setBoardStages] = useState<KanbanStage[]>([]);
  const [boardTeamMembers, setBoardTeamMembers] = useState<any[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const invalidateKanban = useInvalidateKanban();
  const supabase = createClient();

  const loading = authLoading || projectLoading || permissionsLoading;

  useEffect(() => {
    setRefreshKey(prev => prev + 1);
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    const stagesPath =
      boardId && boardId.trim().length > 0
        ? `/api/projects/${projectId}/stages?board_id=${encodeURIComponent(boardId)}`
        : `/api/projects/${projectId}/stages`;
    Promise.all([
      apiFetch(stagesPath, { credentials: "include" }).then((r) => (r.ok ? r.json() : { stages: [] })),
      apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" }).then((r) => (r.ok ? r.json() : { members: [] })),
    ]).then(([stagesData, teamData]) => {
      if (cancelled) return;
      console.log("[BoardView] Loaded stages:", stagesData.stages);
      setBoardStages(stagesData.stages ?? []);
      setBoardTeamMembers(teamData.members ?? []);
    });
    return () => { cancelled = true; };
  }, [projectId, refreshKey, boardId]);

  useEffect(() => {
    const videoId = searchParams.get("video");
    if (videoId && projectId) {
      const resolvedBoardId = boardId || undefined;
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
      setSelectedVideoId(videoId);
      setDetailModalOpen(true);
      router.replace("/board", { scroll: false });
    }
  }, [searchParams, projectId, router, queryClient, boardId]);

  useEffect(() => {
    if (!projectId || !boardId) return;
    void import("@/components/videos/video-detail-modal");
  }, [projectId, boardId]);

  const handleCreateVideo = () => setCreateModalOpen(true);
  const handleEditVideo = useCallback(
    (video: KanbanVideo) => {
      if (!projectId) return;
      setSelectedVideoId(video.id);
      setInitialVideoForModal(kanbanCardToInitialVideo(video, projectId, boardId ?? null));
      setDetailModalOpen(true);
    },
    [projectId, boardId]
  );
  const handleManageTemplates = () => router.push("/templates");
  /** Full board remount + refetch — new card / template flows only, not routine card edits. */
  const handleCreateVideoSuccess = () => {
    if (projectId) invalidateKanban(projectId, boardId ?? undefined);
    setRefreshKey((prev) => prev + 1);
  };

  const handleDetailModalSuccess = () => {
    if (projectId) invalidateKanban(projectId, boardId ?? undefined);
  };

  const refreshStagesOnly = useCallback(async () => {
    if (!projectId) return;
    try {
      const stagesPath =
        boardId && boardId.trim().length > 0
          ? `/api/projects/${projectId}/stages?board_id=${encodeURIComponent(boardId)}`
          : `/api/projects/${projectId}/stages`;
      const r = await apiFetch(stagesPath, { credentials: "include" });
      const data = await (r.ok ? r.json() : { stages: [] });
      console.log("[BoardView] Refreshed stages:", data.stages);
      setBoardStages(data.stages ?? []);
      // Kanban cards depend on `stage.name` via `videos.status`. Force a full
      // kanban refresh so cards are refetched with the migrated status values.
      setRefreshKey((prev) => prev + 1);
    } catch {
      // ignore
    }
  }, [projectId, boardId]);

  const handleTemplateClick = (stageName: string, template: { name: string; description?: string }) => {
    if (!projectId) return;
    setCreatingFromTemplate({ stageName, template });
    setSelectedVideoId(null);
    setDetailModalOpen(true);
  };

  useEffect(() => {
    if (!creatingFromTemplate || !projectId) return;
    const { stageName, template } = creatingFromTemplate;
    let cancelled = false;
    (async () => {
      try {
        const response = await apiFetch(`/api/projects/${projectId}/videos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            title: template.name?.trim() || "New item",
            description: template.description?.trim() || undefined,
            status: stageName,
          }),
        });
        if (cancelled) return;
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error || "Failed to create item");
        }
        const data = await response.json();
        const video = data.video;
        const videoId = video?.id ?? data.id;
        if (videoId) {
          setSelectedVideoId(videoId);
          setInitialVideoForModal((video as Partial<VideoWithDetails>) || null);
          setRefreshKey(prev => prev + 1);
        }
        setCreatingFromTemplate(null);
      } catch (error) {
        if (cancelled) return;
        console.error("Error creating video from template:", error);
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to create item",
          variant: "destructive",
        });
        setCreatingFromTemplate(null);
        setDetailModalOpen(false);
      }
    })();
    return () => { cancelled = true; };
  }, [creatingFromTemplate, projectId, toast]);

  const handleDeleteTemplate = async (template: { id: string; name: string }) => {
    if (!projectId) return;
    if (!confirm(`Delete template "${template.name}"? This cannot be undone.`)) return;
    try {
      const { getAccessToken } = await import("@/lib/utils/token");
      let token: string | null = getAccessToken();
      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) token = session.access_token;
        } catch (_) { }
      }
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await apiFetch(`/api/projects/${projectId}/templates/${template.id}`, {
        method: "DELETE",
        credentials: "include",
        headers,
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete template");
      }
      toast({ title: "Template deleted" });
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete template",
        variant: "destructive",
      });
    }
  };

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
            {can("board_manage_stages" as PermissionKey) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setManageColumnsOpen(true)}
                className="bg-white rounded-[5px]!"
              >
                <Layout className="h-4 w-4 mr-2" />
                Manage Columns
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleManageTemplates}
              className="bg-white rounded-[5px]!"
            >
              <Settings className="h-4 w-4 mr-2" />
              Templates
            </Button>
          </div>
          {can("board_create_video" as PermissionKey) && (
            <Button
              onClick={handleCreateVideo}
              size="sm"
              className="bg-[#2463eb] text-white hover:bg-[#4a7cf5] rounded-[5px]!"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Item
            </Button>
          )}
        </div>
      </PageToolbar>

      <PageContentNoScroll className="px-0">
        <div className="h-full pt-4">
          {loading ? (
            <KanbanSkeleton />
          ) : (
            <KanbanBoard
              key={refreshKey}
              projectId={projectId}
              boardId={boardId || undefined}
              refreshTrigger={refreshKey}
              initialStages={boardStages.length > 0 ? boardStages : undefined}
              onCreateVideo={handleCreateVideo}
              onEditVideo={handleEditVideo}
              onManageStages={can("board_manage_stages" as PermissionKey) ? () => setManageColumnsOpen(true) : undefined}
              onManageChecklists={handleManageTemplates}
              can={(permission) => can(permission as PermissionKey)}
            />
          )}
        </div>
      </PageContentNoScroll>

      <CreateVideoModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        projectId={projectId ?? ""}
        onSuccess={handleCreateVideoSuccess}
      />

      {(selectedVideoId || creatingFromTemplate) && (
        <VideoDetailModal
          open={detailModalOpen}
          onOpenChange={(open) => {
            setDetailModalOpen(open);
            if (!open) {
              setCreatingFromTemplate(null);
              setInitialVideoForModal(null);
            }
          }}
          videoId={selectedVideoId}
          projectId={projectId}
          boardId={boardId || undefined}
          onSuccess={handleDetailModalSuccess}
          initialVideo={initialVideoForModal}
          initialStages={boardStages}
          initialTeamMembers={boardTeamMembers}
          can={(permission) => can(permission as PermissionKey)}
        />
      )}

      <ManageColumnsModal
        open={manageColumnsOpen}
        onOpenChange={setManageColumnsOpen}
        projectId={projectId}
        onSuccess={refreshStagesOnly}
      />

      <CreateTemplateModal
        open={!!editingTemplate}
        onOpenChange={(open) => !open && setEditingTemplate(null)}
        projectId={projectId ?? ""}
        boards={boards}
        defaultBoardId={boardId}
        template={editingTemplate}
        onSuccess={() => {
          handleCreateVideoSuccess();
          setEditingTemplate(null);
        }}
      />
    </PageLayout>
  );
}
