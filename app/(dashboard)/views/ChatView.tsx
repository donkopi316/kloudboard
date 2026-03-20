"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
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

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  is_owner?: boolean;
  full_name?: string | null;
  avatar_url?: string | null;
}

export default function ChatPage() {
  const [projectId, setProjectId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId") || "";
    }
    return "";
  });
  const [isOwner, setIsOwner] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createClient();
  const { user: authUser, loading: authLoading } = useAuth();

  const { can, channelPermissions, loading: permLoading } = useProjectPermissionsContext();
  const loadedProjectIdRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    if (!authUser?.id) {
      if (!authLoading) {
        router.push("/login");
      }
      return;
    }


    const savedProjectId = localStorage.getItem("selectedProjectId");

    if (!savedProjectId) {
      setLoading(false);
      return;
    }

    setProjectId(savedProjectId);

    const { data: project } = await supabase
      .from("projects")
      .select("*")
      .eq("id", savedProjectId)
      .maybeSingle();

    if (project && authUser?.id) {
      const isProjectOwner = project.user_id === authUser.id;
      setIsOwner(isProjectOwner);

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
      const { createClient } = await import("@/lib/supabase/client");
      const supabaseClient = createClient();
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;

      const membersResponse = await fetch(
        `${baseUrl}/projects/${savedProjectId}/team-with-names`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        }
      );

      if (!membersResponse.ok) {
        setLoading(false);
        return;
      }

      const { members: membersWithNames } = await membersResponse.json();
      setTeamMembers(membersWithNames || []);
    }

    setLoading(false);
  }, [authUser, router, supabase]);

  useEffect(() => {
    if (!authLoading) {
      if (authUser?.id) {
        const savedProjectId = localStorage.getItem("selectedProjectId");
        if (savedProjectId && loadedProjectIdRef.current === savedProjectId) return;
        if (savedProjectId) loadedProjectIdRef.current = savedProjectId;
        loadData();
      } else if (!authUser) {
        router.push("/login");
      }
    }
  }, [authUser, authLoading, loadData, router]);

  const loadProjectData = useCallback(async (projectIdToLoad: string) => {
    if (!authUser?.id) return;

    const { data: project } = await supabase
      .from("projects")
      .select("*")
      .eq("id", projectIdToLoad)
      .maybeSingle();

    if (project && authUser?.id) {
      const isProjectOwner = project.user_id === authUser.id;
      setIsOwner(isProjectOwner);

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
      const { createClient } = await import("@/lib/supabase/client");
      const supabaseClient = createClient();
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;

      const membersResponse = await fetch(
        `${baseUrl}/projects/${projectIdToLoad}/team-with-names`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        }
      );
      if (membersResponse.ok) {
        const { members: membersWithNames } = await membersResponse.json();
        setTeamMembers(membersWithNames || []);
      }
    }
  }, [authUser, supabase]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      loadedProjectIdRef.current = newProjectId;
      setProjectId(newProjectId);
      loadProjectData(newProjectId);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, [loadProjectData]);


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

  if (authLoading || loading || permLoading) {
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

  const normalizedTeamMembers = teamMembers.map((m) => ({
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
