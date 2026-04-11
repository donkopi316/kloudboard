"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Trash2,
  FileText,
  FolderPlus,
  LayoutGrid,
  CheckSquare,
  Loader2,
  Globe,
  MoreHorizontal,
  Eye,
  LayoutTemplate,
  Copy,
  Check,
  Gift,
  Columns3,
  Tag,
  Lock,
  ExternalLink,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { CreateTemplateModal } from "@/components/templates/create-template-modal";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { TemplatesSkeleton } from "@/components/skeletons/templates-skeleton";
import { useAuth } from "@/contexts/auth-context";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { PageAccessDenied } from "@/components/page-access-denied";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import type { PermissionKey } from "@/lib/permissions";
import { useBoardTemplates } from "@/hooks/use-board-templates";
import { UseTemplateModal } from "@/components/board-templates/use-template-modal";
import { VisibilityBadge } from "@/components/board-templates/visibility-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { BoardTemplateListItem, MarketplaceTemplateItem } from "@/lib/types/board-template.types";

function TemplCopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-8 w-8 p-0 shrink-0"
      onClick={() => {
        navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
    </Button>
  );
}

function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  }
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months} ${months === 1 ? "month" : "months"} ago`;
  }
  const years = Math.floor(diffDays / 365);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

export default function TemplatesPage() {
  const [projectId, setProjectId] = useState<string>("");
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("templates");
  const [pendingDelete, setPendingDelete] = useState<{ type: "checklist" | "board"; template: any } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [useTemplateModal, setUseTemplateModal] = useState<{ id: string; name: string } | null>(null);
  const [openMenuForId, setOpenMenuForId] = useState<string | null>(null);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { currentBoard, boards, boardId } = useBoard(projectId || undefined);
  const { can, loading: permissionsLoading } = useProjectPermissionsContext();
  const {
    templates: boardTemplates,
    loading: boardTemplatesLoading,
    fetchTemplates: fetchBoardTemplates,
    deleteTemplate: deleteBoardTemplate,
    marketplaceTemplates,
    marketplaceLoading,
    fetchMarketplaceTemplates,
    updateTemplateVisibility,
  } = useBoardTemplates();

  useEffect(() => {
    async function loadData() {
      if (!authUser?.id) {
        if (!authLoading) {
          router.push("/login");
        }
        return;
      }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setProjectId(savedProjectId);
        fetchTemplates(savedProjectId);
        fetchBoardTemplates();
        fetchMarketplaceTemplates();
      }

      setLoading(false);
    }

    if (!authLoading) {
      loadData();
    }
  }, [authUser, authLoading, router, supabase]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setProjectId(newProjectId);
      if (newProjectId) {
        fetchTemplates(newProjectId);
        fetchBoardTemplates();
        fetchMarketplaceTemplates();
      }
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, []);

  const fetchTemplates = async (projId: string) => {
    try {
      const { getAccessToken } = await import("@/lib/utils/token");
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Templates Page] Failed to get session:', error);
        }
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await apiFetch(`/api/projects/${projId}/templates`, {
        credentials: "include",
        headers,
      });

      if (!response.ok) {
        console.error('[Templates Page] Failed to fetch templates:', response.status, response.statusText);
        if (response.status === 401) {
          try {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (session?.access_token && !error) {
              const retryHeaders: HeadersInit = {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              };
              const retryResponse = await apiFetch(`/api/projects/${projId}/templates`, {
                credentials: "include",
                headers: retryHeaders,
              });
              if (retryResponse.ok) {
                const retryData = await retryResponse.json();
                setTemplates(retryData.templates || []);
                return;
              }
            }
          } catch (retryError) {
            console.error('[Templates Page] Retry failed:', retryError);
          }
        }
        return;
      }

      const data = await response.json();
      setTemplates(data.templates || []);
    } catch (error) {
      console.error("Error fetching templates:", error);
    }
  };

  const handleDeleteTemplate = (template: any, type: "checklist" | "board") => {
    setPendingDelete({ type, template });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      const { template, type } = pendingDelete;

      if (type === "board") {
        const ok = await deleteBoardTemplate(template.id);
        if (ok) {
          toast({ title: "Template deleted" });
          fetchBoardTemplates();
        } else {
          toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
        }
      } else {
        const url = `/api/projects/${projectId}/templates/${template.id}`;
        const res = await apiFetch(url, { method: "DELETE" });
        if (res.ok) {
          toast({ title: "Template deleted" });
          fetchTemplates(projectId);
        } else {
          toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
        }
      }
    } catch {
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setPendingDelete(null);
    }
  };

  const handleBackToBoard = () => router.push("/board");

  if (!authUser?.id) {
    return null;
  }

  const noTemplatesAccess = Boolean(
    projectId && !permissionsLoading && !can("page_templates"),
  );

  useEffect(() => {
    if (!noTemplatesAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      projectId || null,
    );
    if (target) {
      router.replace(target);
    }
  }, [noTemplatesAccess, can, projectId, router]);

  if (noTemplatesAccess) {
    return null;
  }

  if (!projectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <button
                onClick={handleBackToBoard}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                Board
              </button>
              <span className="text-gray-300 mx-0.5">/</span>
              <span>Templates</span>
            </div>
          }
        />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
          <div className="text-center max-w-sm">
            <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
              <FileText className="h-7 w-7 text-gray-400" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
            <p className="text-sm text-gray-500 mb-6">
              Create a project to start managing templates.
            </p>
            <Button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('createProject'));
              }}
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

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <button
              onClick={handleBackToBoard}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Board
            </button>
            {currentBoard && (
              <>
                <span className="text-gray-300 mx-0.5">/</span>
                <button
                  onClick={handleBackToBoard}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {currentBoard.name}
                </button>
              </>
            )}
            <span className="text-gray-300 mx-0.5">/</span>
            <span>Templates</span>
          </div>
        }
        actions={
          activeTab === "checklist" && can("templates_create") ? (
            <Button
              onClick={() => setCreateModalOpen(true)}
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
            >
              <Plus className="h-3 w-3" />
              New Template
            </Button>
          ) : undefined
        }
      />

      <PageContent scrollable={false}>
        <div className="h-full flex flex-col">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="templates">Board Templates</TabsTrigger>
              <TabsTrigger value="checklist">Checklist Templates</TabsTrigger>
            </TabsList>

            {/* Tab 1: Templates (My Templates + Community Templates) */}
            <TabsContent value="templates">
              {/* My Templates section */}
              <div className="mt-6">
                <h2 className="text-lg font-semibold text-gray-900">My Templates</h2>
                <p className="text-sm text-gray-500 mt-0.5">Manage your saved board templates.</p>
              </div>

              {boardTemplatesLoading ? (
                <div className="mt-5">
                  <TemplatesSkeleton />
                </div>
              ) : boardTemplates.length === 0 ? (
                <div className="mt-5 flex flex-col items-center justify-center py-16 border border-dashed border-[#E4E7EB] rounded-xl">
                  <div className="h-11 w-11 rounded-xl bg-gray-100 flex items-center justify-center mb-3">
                    <LayoutGrid className="h-5 w-5 text-gray-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-1">No templates yet</h3>
                  <p className="text-xs text-gray-500 mb-4 text-center max-w-xs">
                    Save a board as a template from the board settings menu.
                  </p>
                  <Button
                    onClick={() => router.push("/board?hint=save-template")}
                    size="sm"
                    className="gap-1.5 h-8 bg-gray-900 text-white hover:bg-gray-800"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Go to Board
                  </Button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {boardTemplates.map((template: BoardTemplateListItem) => {
                    const shareUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/b/${(template as any).slug || template.id}`;
                    return (
                      <div
                        key={template.id}
                        className="rounded-xl border border-[#E4E7EB] bg-white hover:border-gray-300 transition-all"
                      >
                        <div className="px-5 py-4">
                          {/* Row 1: Name + visibility + updated */}
                          <div className="flex items-center gap-2.5 mb-3">
                            <h3 className="text-sm font-semibold text-gray-900 truncate">{template.name}</h3>
                            <Select
                              value={template.visibility || "private"}
                              onValueChange={async (value) => {
                                const ok = await updateTemplateVisibility(template.id, value as any);
                                if (ok) {
                                  toast({ title: `Template is now ${value}` });
                                  fetchBoardTemplates();
                                } else {
                                  toast({ title: "Failed to update visibility", variant: "destructive" });
                                }
                              }}
                            >
                              <SelectTrigger className="h-6 w-auto gap-1 px-2 text-[10px] font-medium border-0 shadow-none bg-gray-100 rounded-md [&>svg]:h-3 [&>svg]:w-3">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="private">
                                  <span className="flex items-center gap-1.5">
                                    <Lock className="h-3 w-3 text-gray-400" />
                                    Private
                                  </span>
                                </SelectItem>
                                <SelectItem value="shared">
                                  <span className="flex items-center gap-1.5">
                                    <ExternalLink className="h-3 w-3 text-amber-500" />
                                    Shared
                                  </span>
                                </SelectItem>
                                <SelectItem value="marketplace">
                                  <span className="flex items-center gap-1.5">
                                    <Globe className="h-3 w-3 text-emerald-500" />
                                    Marketplace
                                  </span>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <span className="text-[11px] text-gray-400 ml-auto shrink-0">
                              Updated {formatRelativeDate(template.updated_at).toLowerCase()}
                            </span>
                          </div>

                          {/* Row 2: Stats */}
                          <div className="flex items-center gap-4 text-[11px] text-gray-400 mb-3">
                            <span className="flex items-center gap-1">
                              <Columns3 className="h-3 w-3" />
                              {template.stage_count || 0} columns
                            </span>
                            <span className="flex items-center gap-1">
                              <Tag className="h-3 w-3" />
                              {(template as any).label_count || 0} labels
                            </span>
                            <span className="flex items-center gap-1">
                              <LayoutGrid className="h-3 w-3" />
                              {template.card_count || 0} cards
                            </span>
                            {template.use_count > 0 && (
                              <span>{template.use_count} {template.use_count === 1 ? "use" : "uses"}</span>
                            )}
                          </div>

                          {/* Row 3: Share link (if shared/public) */}
                          {(template.visibility === "shared" || template.visibility === "marketplace") && (
                            <div className="flex items-center gap-1.5 mb-3">
                              <div className="flex-1 h-8 px-3 rounded-lg border border-[#E4E7EB] bg-gray-50 flex items-center min-w-0">
                                <span className="text-[11px] text-gray-500 truncate">{shareUrl}</span>
                              </div>
                              <TemplCopyButton url={shareUrl} />
                            </div>
                          )}

                          {/* Row 4: Actions */}
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1.5"
                              onClick={() => {
                                const url = `/b/${(template as any).slug || template.id}`;
                                window.open(url, "_blank");
                              }}
                            >
                              <Eye className="h-3 w-3" />
                              Preview
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs gap-1.5 text-gray-500"
                              onClick={() => setUseTemplateModal({ id: template.id, name: template.name })}
                            >
                              <Copy className="h-3 w-3" />
                              Duplicate
                            </Button>
                            <div className="ml-auto">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-gray-400 hover:text-red-500 hover:bg-red-50"
                                onClick={() => handleDeleteTemplate(template, "board")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Community Templates section */}
              <div className="mt-10">
                <h2 className="text-lg font-semibold text-gray-900">Community Templates</h2>
                <p className="text-sm text-gray-500 mt-0.5">Discover and use templates shared by others.</p>
              </div>

              {marketplaceLoading ? (
                <div className="mt-5">
                  <TemplatesSkeleton />
                </div>
              ) : marketplaceTemplates.length === 0 ? (
                <div className="mt-5 flex flex-col items-center justify-center py-16 border border-dashed border-[#E4E7EB] rounded-xl">
                  <div className="h-11 w-11 rounded-xl bg-gray-100 flex items-center justify-center mb-3">
                    <Globe className="h-5 w-5 text-gray-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-1">Coming soon</h3>
                  <p className="text-xs text-gray-500 text-center max-w-sm">
                    Browse and use templates shared by others to get started faster.
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  {/* Table header (same layout as My Templates) */}
                  <div className="grid grid-cols-[1fr_180px_180px_140px] gap-4 px-5 pb-3 border-b border-[#E4E7EB]">
                    <span className="text-[13px] font-medium text-gray-500">Name</span>
                    <span className="text-[13px] font-medium text-gray-500">Last Updated</span>
                    <span className="text-[13px] font-medium text-gray-500">Created By</span>
                    <span className="text-[13px] font-medium text-gray-500">Created</span>
                  </div>

                  {/* Table rows */}
                  {marketplaceTemplates.map((template: MarketplaceTemplateItem) => (
                    <div
                      key={template.id}
                      className="grid grid-cols-[1fr_180px_180px_140px] gap-4 px-5 py-3.5 border-b border-[#E4E7EB] last:border-b-0 hover:bg-gray-50/60 transition-colors cursor-pointer group"
                      onClick={() => router.push(`/templates/${template.id}`)}
                    >
                      {/* Name + visibility badge */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm text-gray-900 truncate">
                          {template.name}
                        </span>
                        <VisibilityBadge visibility="marketplace" />
                      </div>

                      {/* Last updated (no updated_at in marketplace item yet, so use created_at as a proxy) */}
                      <div className="flex items-center">
                        <span className="text-sm text-gray-500">
                          Updated {formatRelativeDate(template.created_at).toLowerCase()}
                        </span>
                      </div>

                      {/* Created by */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-7 w-7 shrink-0">
                          {template.creator_avatar_url && (
                            <AvatarImage src={template.creator_avatar_url} />
                          )}
                          <AvatarFallback className="text-[10px] font-medium bg-gray-100 text-gray-600">
                            {template.creator_name
                              ? template.creator_name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
                              : "?"}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm text-gray-700 truncate">
                          {template.creator_name || "Unknown"}
                        </span>
                      </div>

                      {/* Created */}
                      <div className="flex items-center">
                        <span className="text-sm text-gray-500">
                          {formatRelativeDate(template.created_at)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Tab 2: Checklist Templates */}
            <TabsContent value="checklist">
              {loading ? (
                <TemplatesSkeleton />
              ) : templates.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24">
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-4">
                    <CheckSquare className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="text-base font-semibold text-gray-900 mb-1">No checklist templates yet</h3>
                  <p className="text-sm text-gray-500 mb-5 text-center max-w-xs">
                    {can("templates_create")
                      ? "Define a set of checklist tasks per stage. When you create a new card and pick this template, the tasks are added automatically."
                      : "No checklist templates have been created yet."}
                  </p>
                  {can("templates_create") && (
                    <Button
                      onClick={() => setCreateModalOpen(true)}
                      size="sm"
                      className="gap-1.5 h-8 bg-gray-900 text-white hover:bg-gray-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create checklist template
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-sm font-medium text-gray-900">Checklist templates</h2>
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 tabular-nums">
                        {templates.length}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">Predefined tasks that auto-populate when you create a new card.</p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {templates.map((template) => {
                      const items: { title: string; stage_name: string }[] = template.checklist_items || [];
                      const stageGroups = items.reduce<Record<string, string[]>>((acc, item) => {
                        if (!acc[item.stage_name]) acc[item.stage_name] = [];
                        acc[item.stage_name].push(item.title);
                        return acc;
                      }, {});
                      const stageNames = Object.keys(stageGroups);

                      return (
                        <button
                          key={template.id}
                          onClick={() => can("templates_edit") && setEditingTemplate(template)}
                          className="text-left w-[340px] rounded-lg border border-[#E4E7EB] hover:border-gray-300 hover:shadow-md transition-all duration-150 group bg-white overflow-hidden"
                        >
                          <div className="px-3.5 py-3">
                            <div className="flex items-center gap-2">
                              <h3 className="text-[13px] font-semibold text-gray-900 truncate flex-1 min-w-0">
                                {template.name}
                              </h3>
                              {can("templates_delete") && (
                                <div
                                  role="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteTemplate(template, "checklist");
                                  }}
                                  className="p-1 -mr-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </div>
                              )}
                            </div>
                            {template.description && (
                              <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">
                                {template.description}
                              </p>
                            )}

                            {/* Checklist preview */}
                            {stageNames.length > 0 ? (
                              <div className="mt-3 space-y-2 max-h-[140px] overflow-hidden">
                                {stageNames.map((stageName) => (
                                  <div key={stageName}>
                                    <p className="text-[11px] font-medium text-gray-500 mb-0.5">{stageName}</p>
                                    <div className="space-y-0.5">
                                      {stageGroups[stageName].slice(0, 3).map((title, i) => (
                                        <div key={i} className="flex items-center gap-1.5">
                                          <div className="h-3 w-3 rounded border border-gray-200 shrink-0" />
                                          <span className="text-[11px] text-gray-500 truncate">{title}</span>
                                        </div>
                                      ))}
                                      {stageGroups[stageName].length > 3 && (
                                        <p className="text-[10px] text-gray-300 pl-[18px]">
                                          +{stageGroups[stageName].length - 3} more
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-3 text-[11px] text-gray-300">No checklist items</p>
                            )}

                            <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100">
                              <div className="flex items-center gap-1 text-[11px] text-gray-300">
                                <CheckSquare className="h-3 w-3" />
                                <span className="tabular-nums">{items.length} {items.length === 1 ? "task" : "tasks"} across {stageNames.length} {stageNames.length === 1 ? "stage" : "stages"}</span>
                              </div>
                              <span className="text-[11px] text-gray-300">
                                Used {template.use_count || 0} times
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {can("templates_create") && (
                      <button
                        onClick={() => setCreateModalOpen(true)}
                        className="w-[340px] rounded-lg border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center min-h-[90px] group"
                      >
                        <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-gray-500 transition-colors">
                          <Plus className="h-4 w-4" />
                          <span className="text-[13px] font-medium">New checklist template</span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </PageContent>

      <CreateTemplateModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        projectId={projectId}
        boards={boards}
        defaultBoardId={boardId}
        onSuccess={() => fetchTemplates(projectId)}
      />

      <CreateTemplateModal
        open={!!editingTemplate}
        onOpenChange={(open) => !open && setEditingTemplate(null)}
        projectId={projectId}
        boards={boards}
        defaultBoardId={boardId}
        template={editingTemplate}
        onSuccess={() => {
          fetchTemplates(projectId);
          setEditingTemplate(null);
        }}
      />

      {/* Use Template Modal */}
      {useTemplateModal && (
        <UseTemplateModal
          open={!!useTemplateModal}
          onOpenChange={(open) => { if (!open) setUseTemplateModal(null); }}
          boardId={useTemplateModal.id}
          boardName={useTemplateModal.name}
        />
      )}

      {/* Delete confirmation dialog */}
      <Dialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <DialogContent className="sm:max-w-[400px] p-0 gap-0 border-gray-200 rounded-xl shadow-xl">
          <DialogHeader className="px-5 pt-5 pb-0">
            <DialogTitle className="text-base font-semibold text-gray-900">Delete template</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 mt-1">
              Are you sure you want to delete &apos;{pendingDelete?.template?.name}&apos;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPendingDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={confirmDelete}
              disabled={isDeleting}
              className="bg-red-600 text-white hover:bg-red-700 shadow-sm"
            >
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
