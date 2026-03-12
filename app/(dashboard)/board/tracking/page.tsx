"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Trello, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { PageAccessDenied } from "@/components/page-access-denied";
import { TrackingView } from "@/components/board-tracking/tracking-view";
import { TrackingSkeleton } from "@/components/board-tracking/tracking-skeleton";

function TrackingPageContent() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { can, loading: permissionsLoading } = useProjectPermissions(projectId || null);
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading } = useBoard(projectId);

  const loading = authLoading || projectLoading || boardLoading;

  if (!user && !authLoading) {
    return null;
  }

  if (!projectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar title="Tracking" />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: "10vh" }}>
          <div className="text-center max-w-sm">
            <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
              <Trello className="h-7 w-7 text-gray-400" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
            <p className="text-sm text-gray-500 mb-6">
              Create a project to start tracking your workflow.
            </p>
            <Button
              onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}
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

  if (projectId && !permissionsLoading && !can("page_board")) {
    return <PageAccessDenied />;
  }

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1 text-[13px]">
            <Link
              href="/board"
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Board
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
            <Link
              href="/board"
              className="text-gray-400 hover:text-gray-600 transition-colors font-medium truncate max-w-[180px]"
            >
              {currentBoard?.name || "Board"}
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
            <span className="font-semibold text-[#1a2530]">Tracking</span>
          </div>
        }
      />
      <PageContent scrollable={false}>
        {loading ? (
          <TrackingSkeleton />
        ) : boardId ? (
          <TrackingView projectId={projectId!} boardId={boardId} />
        ) : (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <p className="text-sm text-gray-500">Select a board to view tracking analytics</p>
            </div>
          </div>
        )}
      </PageContent>
    </PageLayout>
  );
}

export default function TrackingPage() {
  return (
    <Suspense
      fallback={
        <PageLayout>
          <PageNavbar title="Tracking" />
          <PageContent>
            <TrackingSkeleton />
          </PageContent>
        </PageLayout>
      }
    >
      <TrackingPageContent />
    </Suspense>
  );
}
