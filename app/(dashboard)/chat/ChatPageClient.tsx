"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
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
import { getCurrentUserId } from "@/lib/utils";
import { useProject } from "@/hooks/use-project";
import { useTeamMembers } from "@/hooks/use-team-members";

interface ChatPageClientProps {
  initialProjectId?: string | null;
}

const ChatLayout = dynamic(
  () =>
    import("@/components/chat/chat-layout").then((m) => ({
      default: m.ChatLayout,
    })),
  {
    ssr: false,
    loading: () => <ChatSkeleton />,
  },
);

export default function ChatPageClient({ initialProjectId }: ChatPageClientProps) {
  const { projectId, loading: projectLoading } = useProject();
  const { user: authUser, loading: authLoading } = useAuth();
  const { data: rawMembers = [] } = useTeamMembers(projectId || null);
  const { can, channelPermissions, loading: permLoading } = useProjectPermissionsContext();

  const loading = authLoading || projectLoading || permLoading;
  const noChatAccess = !permLoading && !can("page_chat");

  const isOwner = useMemo(() => {
    if (!authUser?.id || !rawMembers.length) return false;
    return rawMembers.some((m: any) => m.user_id === authUser.id && m.is_owner);
  }, [authUser, rawMembers]);

  if (loading) {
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
          userId={authUser!.id}
          isOwner={isOwner}
          teamMembers={normalizedTeamMembers}
          can={(permission) => can(permission as PermissionKey)}
          channelPermissions={channelPermissions ?? undefined}
        />
      </PageContentFullHeight>
    </PageLayout>
  );
}

