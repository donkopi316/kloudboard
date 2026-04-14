"use client";

import type { ReactNode, ComponentType } from "react";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
} from "@/components/ui/context-menu";
import {
  UserPlus,
  CalendarPlus,
  Hash,
  Upload,
  FolderPlus,
  Banknote,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";

// ── Action definitions per nav label ────────────────────────────────────────

export type SidebarQuickAction = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

const ACTIONS_BY_NAV: Record<string, SidebarQuickAction[]> = {
  Team: [
    { id: "invite-member", label: "Invite member", icon: UserPlus },
  ],
  Calendar: [
    { id: "create-event", label: "Create event", icon: CalendarPlus },
  ],
  Chat: [
    { id: "create-channel", label: "Create channel", icon: Hash },
  ],
  Drive: [
    { id: "upload-file", label: "Upload file", icon: Upload },
    { id: "create-folder", label: "Create folder", icon: FolderPlus },
  ],
  Economy: [
    { id: "create-payout", label: "Add payout", icon: Banknote },
    { id: "add-expense", label: "Add expense", icon: ArrowUpRight },
    { id: "add-income", label: "Add income", icon: ArrowDownLeft },
  ],
  "My Earnings": [
    { id: "add-income", label: "Add income", icon: ArrowDownLeft },
  ],
};

/** Check whether a nav label has context-menu actions defined. */
export function hasContextActions(navLabel: string): boolean {
  return navLabel in ACTIONS_BY_NAV;
}

// ── Custom event for opening quick-action modals ────────────────────────────

export const SIDEBAR_OPEN_MODAL_EVENT = "sidebar:open-modal";

export interface SidebarOpenModalDetail {
  actionId: string;
}

function dispatchOpenModal(actionId: string) {
  window.dispatchEvent(
    new CustomEvent<SidebarOpenModalDetail>(SIDEBAR_OPEN_MODAL_EVENT, {
      detail: { actionId },
    }),
  );
}

// ── Context menu wrapper ────────────────────────────────────────────────────

interface SidebarContextMenuProps {
  navLabel: string;
  children: ReactNode;
}

/**
 * Wraps a sidebar nav link with a right-click context menu showing
 * quick actions for that section. If no actions are defined for the
 * given `navLabel`, children are rendered unwrapped.
 */
export function SidebarContextMenu({ navLabel, children }: SidebarContextMenuProps) {
  const actions = ACTIONS_BY_NAV[navLabel];
  if (!actions) return <>{children}</>;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>{navLabel}</ContextMenuLabel>
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <ContextMenuItem
              key={action.id}
              onClick={() => dispatchOpenModal(action.id)}
            >
              <Icon className="h-4 w-4" />
              {action.label}
            </ContextMenuItem>
          );
        })}
      </ContextMenuContent>
    </ContextMenu>
  );
}
