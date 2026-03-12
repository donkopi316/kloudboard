"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions/types";
import { PageAccessDenied } from "@/components/page-access-denied";
import { MessageSquare, FolderPlus, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { getCurrentUserId } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import {
  getChatProjectCacheKey,
  getCachedChatProjectData,
  setCachedChatProjectData,
} from "@/lib/chat/cache";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  is_owner?: boolean;
  full_name?: string;
  avatar_url?: string | null;
}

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
  const [projectId, setProjectId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return (
        localStorage.getItem("selectedProjectId") ||
        initialProjectId ||
        ""
      );
    }
    return initialProjectId || "";
  });
  const [isOwner, setIsOwner] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createClient();
  const { user: authUser, loading: authLoading } = useAuth();
  const { can, loading: permLoading } = useProjectPermissions(projectId);
  const loadedProjectIdRef = useRef<string | null>(null);

  const noChatAccess = !permLoading && !can("page_chat");

  const loadProjectData = useCallback(
    async (projectIdToLoad: string) => {
      if (!authUser?.id || !projectIdToLoad) return;

      const { data: project } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projectIdToLoad)
        .single();

      if (project) {
        setIsOwner(project.user_id === authUser.id);

        try {
          const membersResponse = await apiFetch(
            `/api/projects/${projectIdToLoad}/team`,
          );

          let mapped: TeamMember[] = [];
          if (membersResponse.ok) {
            const data = await membersResponse.json();
            mapped = (data.members || []).map((m: any) => ({
              id: m.id,
              user_id: m.user_id || m.id,
              email: m.email ?? "",
              full_name: (m.full_name || m.name || "") as string,
              avatar_url: m.avatar_url || null,
              role: (m.role || "") as string,
              is_owner: m.is_owner || false,
            }));
          }

          // If backend returned few/no members, supplement from project_members table
          if (mapped.length === 0) {
            try {
              const { data: dbMembers } = await supabase
                .from("project_members")
                .select("id, user_id, role, email, full_name, avatar_url")
                .eq("project_id", projectIdToLoad);
              if (dbMembers && dbMembers.length > 0) {
                mapped = dbMembers.map((m: any) => ({
                  id: m.id,
                  user_id: m.user_id,
                  email: m.email ?? "",
                  full_name: (m.full_name || "") as string,
                  avatar_url: m.avatar_url || null,
                  role: (m.role || "") as string,
                  is_owner: false,
                }));
              }
            } catch {
              // project_members query failed — non-critical
            }
          }

          // Ensure project owner is in the team members list
          const ownerInList = mapped.some(
            (m: TeamMember) => m.user_id === project.user_id,
          );
          if (!ownerInList) {
            // Try multiple tables to find owner profile
            let ownerData:
              | {
                id: string;
                full_name?: string;
                avatar_url?: string;
                email?: string;
              }
              | null = null;
            for (const table of ["users", "profiles"]) {
              try {
                const { data } = await supabase
                  .from(table)
                  .select("id, full_name, avatar_url, email")
                  .eq("id", project.user_id)
                  .single();
                if (data?.full_name || data?.email) {
                  ownerData = data;
                  break;
                }
              } catch {
                // Table might not exist or be inaccessible
              }
            }
            if (ownerData) {
              mapped.unshift({
                id: ownerData.id,
                user_id: ownerData.id,
                email: ownerData.email ?? "",
                full_name: (ownerData.full_name || ownerData.email || "") as string,
                avatar_url: ownerData.avatar_url || null,
                role: "Owner",
                is_owner: true,
              });
            }
          }

          setTeamMembers(mapped);

          const cacheKey = getChatProjectCacheKey(projectIdToLoad);
          setCachedChatProjectData(cacheKey, {
            isOwner: project.user_id === authUser.id,
            teamMembers: mapped,
          });
        } catch {
          // Team members fetch failed — non-critical
        }
      }
    },
    [authUser, supabase],
  );

  useEffect(() => {
    if (authLoading) return;

    if (!authUser?.id) {
      router.push("/login");
      return;
    }

    const savedProjectId =
      localStorage.getItem("selectedProjectId") || initialProjectId || "";
    if (!savedProjectId) {
      setLoading(false);
      return;
    }

    if (loadedProjectIdRef.current === savedProjectId) return;
    loadedProjectIdRef.current = savedProjectId;
    setProjectId(savedProjectId);

    const cacheKey = getChatProjectCacheKey(savedProjectId);
    const cached = getCachedChatProjectData(cacheKey);
    if (cached) {
      setIsOwner(cached.isOwner);
      // Normalize cached members to local TeamMember shape (no nulls for role/full_name)
      setTeamMembers(
        (cached.teamMembers || []).map((m) => ({
          id: m.id,
          user_id: m.user_id,
          email: m.email,
          full_name: (m.full_name || "") as string,
          avatar_url: m.avatar_url ?? null,
          role: (m.role || "") as string,
          is_owner: m.is_owner,
        })),
      );
      setLoading(false);
    }
    loadProjectData(savedProjectId).finally(() => setLoading(false));
  }, [authUser, authLoading, loadProjectData, router, initialProjectId]);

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

  if (authLoading || loading || permLoading) {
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
  const userId = getCurrentUserId(authUser);

  return (
    <PageLayout>
      <PageNavbar title="Chat" />
      <PageContentFullHeight>
        <ChatLayout
          projectId={projectId}
          userId={authUser!.id}
          isOwner={isOwner}
          teamMembers={teamMembers}
          can={(permission) => can(permission as PermissionKey)}
        />
      </PageContentFullHeight>
    </PageLayout>
  );
}

