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
import { Lock, MessageSquare, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { getCurrentUserId } from "@/lib/utils";
import { useProject } from "@/hooks/use-project";
import { useTeamMembers } from "@/hooks/use-team-members";

export default function ChatPage() {
  const { projectId, loading: projectLoading } = useProject();
  const { user: authUser, loading: authLoading } = useAuth();
  const { data: rawMembers = [] } = useTeamMembers(projectId || null);
  const { can, channelPermissions, loading: permLoading } = useProjectPermissionsContext();

  const loading = authLoading || projectLoading || permLoading;

  // Derive ownership from team members list (owner has is_owner flag or we check user_id match)
  const isOwner = useMemo(() => {
    if (!authUser?.id || !rawMembers.length) return false;
    return rawMembers.some((m: any) => m.user_id === authUser.id && m.is_owner);
  }, [authUser, rawMembers]);

  if (!projectId && !loading) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">No Project Selected</h2>
          <p className="text-muted-foreground">
            Please select a project from the dropdown to access RocketChat
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return <ChatSkeleton />;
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

  if (!can("page_chat")) {
    return (
      <PageLayout>
        <PageNavbar title="Chat" />
        <PageContentFullHeight>
          <div
            className="h-full flex items-center justify-center"
            style={{ paddingBottom: "10vh" }}
          >
            <div className="text-center max-w-md">
              <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <Lock className="h-8 w-8 text-muted-foreground" />
              </div>
              <h2 className="text-xl font-semibold mb-2">Access Restricted</h2>
              <p className="text-muted-foreground">
                You don't have permission to access the chat. Contact your
                project owner to request access.
              </p>
            </div>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  if (!authUser) return <ChatSkeleton />;
  const userId = getCurrentUserId(authUser);

  const normalizedTeamMembers = rawMembers.map((m: any) => ({
    id: m.id,
    user_id: m.user_id,
    email: m.email,
    role: m.role ?? undefined,
    is_owner: m.is_owner,
    full_name: m.full_name ?? undefined,
    avatar_url: m.avatar_url ?? undefined,
  }));

  return (
    <PageLayout>
      <PageNavbar title="Chat" />
      <PageContentFullHeight>
        <ChatLayout
          projectId={projectId}
          userId={userId}
          isOwner={isOwner}
          teamMembers={normalizedTeamMembers}
          can={(permission) => can(permission as PermissionKey)}
          channelPermissions={channelPermissions ?? undefined}
        />
      </PageContentFullHeight>
    </PageLayout>
  );
}
