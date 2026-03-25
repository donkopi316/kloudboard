"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { KanbanBoard } from "@/components/videos/kanban-board";
import { useBoardTemplates } from "@/hooks/use-board-templates";
import { UseTemplateModal } from "@/components/board-templates/use-template-modal";
import { AlertTriangle, ArrowLeft, LayoutTemplate } from "lucide-react";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import type { BoardTemplatePreview } from "@/lib/types/board-template.types";
import type { KanbanStage } from "@/lib/types/video.types";
import type { KanbanVideo } from "@/hooks/use-kanban-data";

function boardIdFromParams(boardIdParam: string | string[] | undefined): string {
  if (typeof boardIdParam === "string") return boardIdParam;
  if (Array.isArray(boardIdParam) && boardIdParam.length > 0) return boardIdParam[0] ?? "";
  return "";
}

export default function TemplatePreviewPage() {
  const params = useParams();
  const boardId = boardIdFromParams(params?.boardId as string | string[] | undefined);
  const router = useRouter();
  const { fetchTemplatePreview } = useBoardTemplates();

  const [preview, setPreview] = useState<BoardTemplatePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [useTemplateOpen, setUseTemplateOpen] = useState(false);

  useEffect(() => {
    if (!boardId) {
      setPreview(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      const data = await fetchTemplatePreview(boardId);
      if (!cancelled) {
        setPreview(data);
        setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [boardId, fetchTemplatePreview]);

  const previewStages: KanbanStage[] = useMemo(
    () =>
      (preview?.stages || []).map((s, i) => ({
        id: `stage-${i}`,
        project_id: "preview",
        board_id: boardId || "preview",
        name: s.name,
        color: s.color,
        order_index: s.order_index,
        created_at: "",
        updated_at: "",
      })),
    [preview?.stages, boardId],
  );

  // Match KanbanBoard stage ids (`stage-${i}`) so cards appear in the right column even when stage names repeat.
  const previewVideos = useMemo(() => {
    const stages = preview?.stages || [];
    return (preview?.cards || []).map((card, i) => {
      const stageIndex = stages.findIndex((s) => s.name === card.stage_name);
      const kanban_stage_id = stageIndex >= 0 ? `stage-${stageIndex}` : null;
      return {
        id: `card-${i}`,
        title: card.title,
        description: card.description,
        status: card.stage_name,
        kanban_stage_id,
        checklist_stats: { total: card.checklist_items?.length || 0, completed: 0 },
        financial_summary: { income: 0, expenses: 0, net: 0 },
        labels: (card.label_names || []).map((name, li) => {
          const matchedLabel = (preview?.labels || []).find((l) => l.name === name);
          return {
            id: `label-${li}`,
            label: {
              id: `label-${li}`,
              name,
              color: matchedLabel?.color || "#6b7280",
            },
          };
        }),
      };
    });
  }, [preview]);

  if (!boardId) {
    return (
      <PageLayout>
        <PageNavbar title="Templates" />
        <div className="flex flex-1 items-center justify-center p-8">
          <p className="text-sm text-gray-500">Invalid template link.</p>
        </div>
      </PageLayout>
    );
  }

  if (loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => router.push("/dashboard/templates")}
                className="text-gray-400 transition-colors hover:text-gray-600"
              >
                Templates
              </button>
              <span className="mx-0.5 text-gray-300">/</span>
              <span className="text-gray-400">Loading...</span>
            </div>
          }
        />
        <div className="flex-1 p-6">
          <KanbanSkeleton />
        </div>
      </PageLayout>
    );
  }

  if (!preview) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => router.push("/dashboard/templates")}
                className="text-gray-400 transition-colors hover:text-gray-600"
              >
                Templates
              </button>
              <span className="mx-0.5 text-gray-300">/</span>
              <span>Not found</span>
            </div>
          }
        />
        <div className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Template not found</h2>
            <p className="mb-4 text-sm text-gray-500">
              This template may have been removed or made private.
            </p>
            <Button
              type="button"
              onClick={() => router.push("/dashboard/templates")}
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to templates
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => router.push("/dashboard/templates")}
              className="text-gray-400 transition-colors hover:text-gray-600"
            >
              Templates
            </button>
            <span className="mx-0.5 text-gray-300">/</span>
            <span>{preview.name}</span>
          </div>
        }
        actions={
          <Button
            type="button"
            onClick={() => setUseTemplateOpen(true)}
            size="sm"
            className="h-7 gap-1.5 bg-gray-900 text-xs text-white shadow-sm hover:bg-gray-800"
          >
            <LayoutTemplate className="h-3 w-3" />
            Use Template
          </Button>
        }
      />

      <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-8 py-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <span className="text-sm font-medium text-amber-800">Template Board — View Only</span>
        </div>
        <Button
          type="button"
          onClick={() => setUseTemplateOpen(true)}
          size="sm"
          variant="outline"
          className="h-7 border-amber-300 text-xs text-amber-700 hover:bg-amber-100"
        >
          Use Template
        </Button>
      </div>

      <PageContent>
        <div className="h-full flex-1 px-8 pt-4">
          <KanbanBoard
            projectId="preview"
            boardId={boardId}
            initialStages={previewStages}
            initialVideos={previewVideos}
            previewMode
            can={() => false}
            onCreateVideo={() => {}}
            onEditVideo={(_video: KanbanVideo) => {}}
          />
        </div>
      </PageContent>

      <UseTemplateModal
        open={useTemplateOpen}
        onOpenChange={setUseTemplateOpen}
        boardId={boardId}
        boardName={preview.name}
      />
    </PageLayout>
  );
}
