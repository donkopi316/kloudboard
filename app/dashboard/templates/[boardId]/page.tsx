"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { KanbanBoard } from "@/components/videos/kanban-board";
import { useBoardTemplates } from "@/hooks/use-board-templates";
import { UseTemplateModal } from "@/components/board-templates/use-template-modal";
import { AlertTriangle, ArrowLeft, LayoutTemplate, Loader2 } from "lucide-react";
import type { BoardTemplatePreview } from "@/lib/types/board-template.types";
import type { KanbanStage } from "@/lib/types/video.types";

export default function TemplatePreviewPage() {
  const params = useParams();
  const boardId = params.boardId as string;
  const router = useRouter();
  const { fetchTemplatePreview } = useBoardTemplates();

  const [preview, setPreview] = useState<BoardTemplatePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [useTemplateOpen, setUseTemplateOpen] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const data = await fetchTemplatePreview(boardId);
      setPreview(data);
      setLoading(false);
    }
    load();
  }, [boardId, fetchTemplatePreview]);

  // Convert template stages to KanbanStage format
  const previewStages: KanbanStage[] = (preview?.stages || []).map((s, i) => ({
    id: `stage-${i}`,
    project_id: "preview",
    board_id: boardId,
    name: s.name,
    color: s.color,
    order_index: s.order_index,
    created_at: "",
    updated_at: "",
  }));

  // Convert template cards to the Video format the kanban expects
  const previewVideos = (preview?.cards || []).map((card, i) => ({
    id: `card-${i}`,
    title: card.title,
    description: card.description,
    status: card.stage_name,
    checklist_stats: { total: card.checklist_items?.length || 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    labels: (card.label_names || []).map((name, li) => {
      const matchedLabel = (preview?.labels || []).find(l => l.name === name);
      return {
        id: `label-${li}`,
        label: {
          id: `label-${li}`,
          name,
          color: matchedLabel?.color || "#6b7280",
        },
      };
    }),
  }));

  if (loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <button
                onClick={() => router.push("/dashboard/templates")}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                Templates
              </button>
              <span className="text-gray-300 mx-0.5">/</span>
              <span className="text-gray-400">Loading...</span>
            </div>
          }
        />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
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
                onClick={() => router.push("/dashboard/templates")}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                Templates
              </button>
              <span className="text-gray-300 mx-0.5">/</span>
              <span>Not found</span>
            </div>
          }
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Template not found</h2>
            <p className="text-sm text-gray-500 mb-4">This template may have been removed or made private.</p>
            <Button
              onClick={() => router.push("/dashboard/templates")}
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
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
              onClick={() => router.push("/dashboard/templates")}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Templates
            </button>
            <span className="text-gray-300 mx-0.5">/</span>
            <span>{preview.name}</span>
          </div>
        }
        actions={
          <Button
            onClick={() => setUseTemplateOpen(true)}
            size="sm"
            className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
          >
            <LayoutTemplate className="h-3 w-3" />
            Use Template
          </Button>
        }
      />

      {/* Template banner */}
      <div className="px-8 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <span className="text-sm font-medium text-amber-800">
            Template Board — View Only
          </span>
        </div>
        <Button
          onClick={() => setUseTemplateOpen(true)}
          size="sm"
          variant="outline"
          className="h-7 text-xs border-amber-300 text-amber-700 hover:bg-amber-100"
        >
          Use Template
        </Button>
      </div>

      <PageContent>
        <div className="flex-1 h-full px-8 pt-4">
          <KanbanBoard
            projectId="preview"
            boardId={boardId}
            initialStages={previewStages}
            initialVideos={previewVideos}
            previewMode
            can={() => false}
            onCreateVideo={() => {}}
            onEditVideo={() => {}}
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
