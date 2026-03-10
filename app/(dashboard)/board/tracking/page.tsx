"use client";

import { Suspense } from "react";
import Link from "next/link";
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
import { Trello, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
=======
import { ArrowLeft, Trello, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { BoardSelector } from "@/components/board/board-selector";
>>>>>>> dev:app/dashboard/board/tracking/page.tsx
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { PageAccessDenied } from "@/components/page-access-denied";
import { TrackingView } from "@/components/board-tracking/tracking-view";
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
import { TrackingSkeleton } from "@/components/board-tracking/tracking-skeleton";
=======
>>>>>>> dev:app/dashboard/board/tracking/page.tsx

function TrackingPageContent() {
  const { user, loading: authLoading } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
  const { can, loading: permissionsLoading } = useProjectPermissions(projectId || null);
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading } = useBoard(projectId);
=======
  const { can, isOwner, tier, loading: permissionsLoading } = useProjectPermissions(projectId || null);
  const { boardId, setBoard, boards, currentBoard, loading: boardLoading } = useBoard(projectId);
  const canAccessTracking = isOwner || tier === "admin";
>>>>>>> dev:app/dashboard/board/tracking/page.tsx

  const loading = authLoading || projectLoading || boardLoading;

  if (!user && !authLoading) {
    return null;
  }

<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
=======
  if (projectId && !permissionsLoading && !canAccessTracking) {
    return <PageAccessDenied />;
  }

>>>>>>> dev:app/dashboard/board/tracking/page.tsx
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
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
          <div className="flex items-center gap-1 text-[13px]">
            <Link
              href="/board"
=======
          <div className="flex items-center gap-1">
            <Link
              href="/dashboard/board"
>>>>>>> dev:app/dashboard/board/tracking/page.tsx
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Board
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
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
      <PageContent>
        {loading ? (
          <TrackingSkeleton />
=======
            <BoardSelector
              boards={boards}
              selectedBoardId={boardId}
              onSelectBoard={setBoard}
              onCreateBoard={() => {}}
              loading={boardLoading}
            />
            <span className="text-gray-300 mx-0.5">/</span>
            <span className="text-[13px] font-semibold text-[#1a2530]">Tracking</span>
          </div>
        }
        actions={
          <Link href="/dashboard/board">
            <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs">
              <ArrowLeft className="h-3 w-3" />
              Back to board
            </Button>
          </Link>
        }
      />
      <PageContent>
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
>>>>>>> dev:app/dashboard/board/tracking/page.tsx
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
<<<<<<< HEAD:app/(dashboard)/board/tracking/page.tsx
            <TrackingSkeleton />
=======
            <div className="flex items-center justify-center h-64">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
>>>>>>> dev:app/dashboard/board/tracking/page.tsx
          </PageContent>
        </PageLayout>
      }
    >
      <TrackingPageContent />
    </Suspense>
  );
}
