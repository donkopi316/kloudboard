"use client";

import { useMemo } from "react";
import { ChatLayout } from "@/components/chat/chat-layout";
import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions/types";
import { MessageSquare, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useProjectContext } from "@/contexts/project-context";
import { useProjectTeamFull } from "@/hooks/use-project-team";

export default function ChatPageInner() {
  const { projectId } = useProjectContext();
  const { user: authUser } = useAuth();
  const { can, loading: permLoading, isOwner, dmAccessMode, dmAllowedMemberIds } = useProjectPermissionsContext();
  const { data: teamMembersRaw, isLoading: teamLoading } = useProjectTeamFull(projectId || null);

  const teamMembers = useMemo(
    () =>
      (teamMembersRaw ?? []).map((m) => ({
        id: m.id || m.user_id || "",
        user_id: m.user_id || m.id || "",
        email: m.email ?? "",
        full_name: m.full_name || m.name || undefined,
        avatar_url: m.avatar_url || null,
        role: m.role || undefined,
        is_owner: m.is_owner || false,
      })),
    [teamMembersRaw],
  );

  const noChatAccess = !permLoading && !can("page_chat");

  if (permLoading || teamLoading) {
    return <ChatSkeleton />;
  }
  if (noChatAccess) {
    return null;
  }

  if (!projectId) {
    return (
      <PageLayout>
        <PageNavbar title="Chat" />
        <PageContentFullHeight>
          <div
            className="h-full flex items-center justify-center"
            style={{ paddingBottom: "10vh" }}
          >
            <div className="text-center max-w-md">
              <div className="h-20 w-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <MessageSquare className="h-10 w-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-3">Team Chat</h2>
              <p className="text-muted-foreground mb-6">
                Create a project to start chatting with your team, sharing
                updates, and collaborating in real-time.
              </p>
              <Button
                size="lg"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("createProject"))
                }
                className="gap-2"
              >
                <FolderPlus className="h-5 w-5" />
                Create Your First Project
              </Button>
            </div>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  if (!authUser) return <ChatSkeleton />;

  return (
    <div className="h-full w-full overflow-hidden">
      <ChatLayout
        projectId={projectId}
        userId={authUser.id}
        isOwner={isOwner}
        teamMembers={teamMembers}
        can={(permission) => can(permission as PermissionKey)}
        dmAccessMode={dmAccessMode}
        dmAllowedMemberIds={dmAllowedMemberIds}
      />
    </div>
  );
}

