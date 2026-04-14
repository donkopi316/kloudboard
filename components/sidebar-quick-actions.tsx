"use client";

import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import {
  SIDEBAR_OPEN_MODAL_EVENT,
  type SidebarOpenModalDetail,
} from "@/components/sidebar-context-menu";
import { getCurrentUserId } from "@/lib/utils";
import { useAuth } from "@/contexts/auth-context";

// Lazy-load modals so they don't bloat the sidebar bundle
const InviteMemberDialog = lazy(() =>
  import("@/components/team/invite-member-dialog").then((m) => ({
    default: m.InviteMemberDialog,
  })),
);
const CreateEventDialog = lazy(() =>
  import("@/components/calendar/create-event-dialog").then((m) => ({
    default: m.CreateEventDialog,
  })),
);
const CreateChannelModal = lazy(() =>
  import("@/components/chat/create-channel-modal").then((m) => ({
    default: m.CreateChannelModal,
  })),
);
const CreateFolderModal = lazy(() =>
  import("@/components/drive/create-folder-modal").then((m) => ({
    default: m.CreateFolderModal,
  })),
);
const AddPayoutModal = lazy(() =>
  import("@/components/economy/add-payout-modal").then((m) => ({
    default: m.AddPayoutModal,
  })),
);
const ExpenseModal = lazy(() =>
  import("@/components/expense-modal").then((m) => ({
    default: m.ExpenseModal,
  })),
);
const IncomeModal = lazy(() =>
  import("@/components/income-modal").then((m) => ({
    default: m.IncomeModal,
  })),
);

interface SidebarQuickActionsProps {
  currentProjectId: string;
}

/**
 * Rendered once in DashboardSidebar. Listens for `sidebar:open-modal`
 * custom events and opens the corresponding modal.
 */
export function SidebarQuickActions({ currentProjectId }: SidebarQuickActionsProps) {
  const { user } = useAuth();
  const userId = getCurrentUserId(user) ?? "";

  const [openModal, setOpenModal] = useState<string | null>(null);

  const handleEvent = useCallback((e: Event) => {
    const detail = (e as CustomEvent<SidebarOpenModalDetail>).detail;
    setOpenModal(detail.actionId);
  }, []);

  useEffect(() => {
    window.addEventListener(SIDEBAR_OPEN_MODAL_EVENT, handleEvent);
    return () => window.removeEventListener(SIDEBAR_OPEN_MODAL_EVENT, handleEvent);
  }, [handleEvent]);

  const close = () => setOpenModal(null);
  const noop = () => {};

  if (!currentProjectId) return null;

  return (
    <Suspense fallback={null}>
      {/* Team — Invite member */}
      {openModal === "invite-member" && (
        <InviteMemberDialog
          projectId={currentProjectId}
          onInviteSent={close}
          open
          onOpenChange={(open) => { if (!open) close(); }}
        />
      )}

      {/* Calendar — Create event */}
      {openModal === "create-event" && (
        <CreateEventDialog
          open
          onOpenChange={(open) => { if (!open) close(); }}
          onSuccess={close}
          projectId={currentProjectId}
        />
      )}

      {/* Chat — Create channel */}
      {openModal === "create-channel" && (
        <CreateChannelModal
          open
          onOpenChange={(open) => { if (!open) close(); }}
          projectId={currentProjectId}
          currentUserId={userId}
          onSuccess={close}
        />
      )}

      {/* Drive — Create folder */}
      {openModal === "create-folder" && (
        <CreateFolderModal
          open
          onOpenChange={(open) => { if (!open) close(); }}
          projectId={currentProjectId}
          onFolderCreated={close}
        />
      )}

      {/* Drive — Upload file */}
      {openModal === "upload-file" && (
        <UploadFileTrigger
          projectId={currentProjectId}
          onDone={close}
        />
      )}

      {/* Economy — Create payout */}
      {openModal === "create-payout" && (
        <AddPayoutModal
          isOpen
          onClose={close}
          onSubmit={async () => { close(); }}
          projectId={currentProjectId}
          currentUserId={userId}
        />
      )}

      {/* Economy — Add expense */}
      {openModal === "add-expense" && (
        <ExpenseModal
          isOpen
          onClose={close}
          onSuccess={close}
          projectId={currentProjectId}
        />
      )}

      {/* Economy — Add income */}
      {openModal === "add-income" && (
        <IncomeModal
          isOpen
          onClose={close}
          onSuccess={close}
          projectId={currentProjectId}
        />
      )}
    </Suspense>
  );
}

// ── Upload file helper ──────────────────────────────────────────────────────
// The UploadModal requires a folders list and heavier context. Instead of
// duplicating that, we dispatch a custom event that the Drive page (or the
// global upload panel) can listen for. If the user isn't on the Drive page,
// we open a minimal upload modal with an empty folder list.

const UploadModal = lazy(() =>
  import("@/components/drive/upload-modal").then((m) => ({
    default: m.UploadModal,
  })),
);

function UploadFileTrigger({
  projectId,
  onDone,
}: {
  projectId: string;
  onDone: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <UploadModal
        open
        onOpenChange={(open) => { if (!open) onDone(); }}
        projectId={projectId}
        folders={[]}
        onUploadComplete={onDone}
      />
    </Suspense>
  );
}
