"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter, usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Search,
  LayoutGrid,
  MessageSquare,
  CalendarDays,
  LineChart,
  Wallet,
  Users2,
  SlidersHorizontal,
  ChevronRight,
  FileText,
  Image,
  Video,
  File,
  Folder,
  MapPin,
  Lock,
  CheckSquare,
  BarChart3,
  LayoutTemplate,
  DollarSign,
  Receipt,
  Sparkles,
  Brain,
} from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import { KloudIcon } from "@/components/icons/kloud-icon";
import { cn } from "@/lib/utils";
import { getDisplayName, getUserInitials } from "@/lib/utils/user";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow } from "date-fns";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions";

export interface GlobalSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentProjectId?: string;
}

interface Project {
  id: string;
  name: string;
  thumbnail_url?: string;
  owner?: {
    full_name?: string;
    avatar_url?: string;
    email?: string;
  };
  updated_at: string;
}

interface SearchCategory {
  id: string;
  title: string;
  icon: any;
  items: SearchItem[];
  expanded?: boolean;
}

interface SearchItem {
  id: string;
  title: string;
  subtitle?: string;
  icon?: any;
  image?: string;
  avatar?: string;
  avatarFallback?: string;
  time?: string;
  path: string;
  category?: string;
  inactive?: boolean;
}

// Page definitions with correct icons and permission keys (match dashboard-sidebar)
const pageDefinitions: Array<{
  id: string;
  title: string;
  icon: any;
  path: string;
  permissionKey?: PermissionKey;
}> = [
    { id: "dashboard", title: "Dashboard", icon: LayoutGrid, path: "/dashboard", permissionKey: "page_dashboard" },
    { id: "chats", title: "Chats", icon: MessageSquare, path: "/chat", permissionKey: "page_chat" },
    { id: "board", title: "Board", icon: BoardIcon, path: "/board", permissionKey: "page_board" },
    { id: "tasks", title: "Tasks", icon: CheckSquare, path: "/tasks" },
    { id: "calendar", title: "Calendar", icon: CalendarDays, path: "/calendar", permissionKey: "page_calendar" },
    { id: "drive", title: "Drive", icon: KloudIcon, path: "/drive", permissionKey: "page_drive" },
    { id: "economy", title: "Economy", icon: LineChart, path: "/economy", permissionKey: "page_economy" },
    { id: "income", title: "Income", icon: DollarSign, path: "/income", permissionKey: "page_economy" },
    { id: "expenses", title: "Expenses", icon: Receipt, path: "/expenses", permissionKey: "page_economy" },
    { id: "payouts", title: "Payouts", icon: Wallet, path: "/payouts", permissionKey: "page_economy" },
    { id: "analytics", title: "Analytics", icon: BarChart3, path: "/analytics" },
    { id: "templates", title: "Templates", icon: LayoutTemplate, path: "/templates", permissionKey: "page_templates" },
    { id: "kloudie", title: "Kloudie", icon: Sparkles, path: "/kloudie" },
    { id: "memory", title: "Memory", icon: Brain, path: "/memory" },
    { id: "members", title: "Members", icon: Users2, path: "/team", permissionKey: "page_team" },
    { id: "settings", title: "Settings", icon: SlidersHorizontal, path: "/settings", permissionKey: "page_settings" },
  ];

export function GlobalSearchModal({ open, onOpenChange, currentProjectId }: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1); // -1 = no selection
  const [projects, setProjects] = useState<Project[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(["projects", "pages"]));
  const lastFetchedAt = useRef<number>(0);
  const CACHE_MS = 30_000; // reuse data if modal reopened within 30s
  const router = useRouter();
  const pathname = usePathname();
  const { can, loading: permissionsLoading } = useProjectPermissionsContext();

  // Match sidebar: item is inactive when user lacks the required permission for the current project
  const hasAccessToPage = useCallback(
    (permissionKey: PermissionKey | undefined): boolean => {
      if (!permissionKey) return true;
      if (permissionKey === "page_drive") {
        return can("page_drive") && (can("drive_view_files") || can("drive_upload_files"));
      }
      return can(permissionKey);
    },
    [can]
  );

  // Find current page info
  const currentPage = useMemo(() => {
    return pageDefinitions.find((p) => {
      if (p.path === "/dashboard" && pathname === "/dashboard") return true;
      if (p.path !== "/dashboard" && pathname?.startsWith(p.path)) return true;
      return false;
    });
  }, [pathname]);

  // Get current project ID
  const getCurrentProjectId = () => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId");
    }
    return null;
  };

  // Fetch data when modal opens (use cache if data was fetched recently)
  useEffect(() => {
    if (!open) return;
    const now = Date.now();
    if (projects.length > 0 && now - lastFetchedAt.current < CACHE_MS) {
      setLoading(false);
      return;
    }
    fetchData();
  }, [open]);

  const fetchData = async () => {
    setLoading(true);
    const projectId = getCurrentProjectId();

    try {
      // Fetch all data in parallel so total wait is ~max(projects, files, videos) instead of sum
      const opts = { credentials: "include" as RequestCredentials };
      const [projectsRes, filesRes, videosRes] = await Promise.all([
        apiFetch("/api/projects", opts),
        projectId
          ? apiFetch(`/api/projects/${projectId}/drive/files?limit=10`, opts)
          : Promise.resolve(null),
        projectId
          ? apiFetch(`/api/projects/${projectId}/videos?limit=10`, opts)
          : Promise.resolve(null),
      ]);

      if (projectsRes?.ok) {
        const data = await projectsRes.json();
        setProjects(data.projects || []);
      }
      if (filesRes?.ok) {
        const data = await filesRes.json();
        setFiles(data.files || []);
      }
      if (videosRes?.ok) {
        const data = await videosRes.json();
        setVideos(data.videos || []);
      }
    } catch (error) {
      console.error("Error fetching search data:", error);
    } finally {
      setLoading(false);
      lastFetchedAt.current = Date.now();
    }
  };

  // Build categories
  const categories = useMemo((): SearchCategory[] => {
    const projectId = currentProjectId ?? getCurrentProjectId();
    const cats: SearchCategory[] = [];

    // Projects category
    const projectItems: SearchItem[] = projects.map((p) => {
      const ownerLabel = getDisplayName({
        full_name: p.owner?.full_name ?? null,
        email: p.owner?.email ?? null,
      });
      return {
        id: `project-${p.id}`,
        title: p.name,
        subtitle: ownerLabel,
        image: p.thumbnail_url,
        avatar: p.owner?.avatar_url,
        avatarFallback: getUserInitials(ownerLabel),
        time: formatDistanceToNow(new Date(p.updated_at), { addSuffix: true }),
        path: `/projects/${p.id}`,
        category: "projects",
      };
    });

    if (projectItems.length > 0) {
      cats.push({
        id: "projects",
        title: "Projects",
        icon: Folder,
        items: projectItems,
      });
    }

    // Pages category - filter out the current page; mark inactive when user lacks permission (match sidebar)
    const isPageInactive = (p: (typeof pageDefinitions)[number]) =>
      Boolean(
        projectId &&
        !permissionsLoading &&
        p.permissionKey != null &&
        !hasAccessToPage(p.permissionKey)
      );
    const pageItems: SearchItem[] = pageDefinitions
      .filter((p) => p.id !== currentPage?.id) // Don't show current page
      .map((p) => ({
        id: `page-${p.id}`,
        title: p.title,
        icon: p.icon,
        path: p.id === "drive" && projectId ? `/projects/${projectId}/drive` : p.path,
        category: "pages",
        inactive: isPageInactive(p),
      }));

    if (pageItems.length > 0) {
      cats.push({
        id: "pages",
        title: "Pages",
        icon: LayoutGrid,
        items: pageItems,
      });
    }

    // Documents category (files that are documents)
    const docFiles = files.filter((f) =>
      f.mime_type?.includes("document") ||
      f.mime_type?.includes("pdf") ||
      f.mime_type?.includes("text") ||
      f.mime_type === "application/kloudboard.document"
    );
    if (docFiles.length > 0) {
      cats.push({
        id: "documents",
        title: "Documents",
        icon: FileText,
        items: docFiles.map((f) => ({
          id: `doc-${f.id}`,
          title: f.name,
          subtitle: formatDistanceToNow(new Date(f.updated_at), { addSuffix: true }),
          icon: FileText,
          path: projectId ? `/projects/${projectId}/drive/doc/${f.id}` : "#",
          category: "documents",
        })),
      });
    }

    // Images category
    const imageFiles = files.filter((f) => f.mime_type?.startsWith("image/"));
    if (imageFiles.length > 0) {
      cats.push({
        id: "images",
        title: "Images",
        icon: Image,
        items: imageFiles.map((f) => ({
          id: `img-${f.id}`,
          title: f.name,
          subtitle: formatDistanceToNow(new Date(f.updated_at), { addSuffix: true }),
          icon: Image,
          image: f.url,
          path: projectId ? `/projects/${projectId}/drive?file=${f.id}&review=true` : "#",
          category: "images",
        })),
      });
    }

    // Videos category
    const videoFiles = files.filter((f) => f.mime_type?.startsWith("video/"));
    if (videoFiles.length > 0) {
      cats.push({
        id: "videos",
        title: "Videos",
        icon: Video,
        items: videoFiles.map((f) => ({
          id: `vid-${f.id}`,
          title: f.name,
          subtitle: formatDistanceToNow(new Date(f.updated_at), { addSuffix: true }),
          icon: Video,
          path: projectId ? `/projects/${projectId}/drive?file=${f.id}&review=true` : "#",
          category: "videos",
        })),
      });
    }

    // Board Items category
    if (videos.length > 0) {
      cats.push({
        id: "board-items",
        title: "Board Items",
        icon: BoardIcon,
        items: videos.map((v) => {
          const stageLabel = [v.stage?.name, v.status]
            .find((s) => typeof s === "string" && s.trim().length > 0);
          return {
            id: `item-${v.id}`,
            title: v.title,
            subtitle: stageLabel?.trim() || "No stage",
            icon: BoardIcon,
            path: `/board?video=${v.id}`,
            category: "board-items",
          };
        }),
      });
    }

    // Other Files category
    const otherFiles = files.filter((f) =>
      !f.mime_type?.startsWith("image/") &&
      !f.mime_type?.startsWith("video/") &&
      !f.mime_type?.includes("document") &&
      !f.mime_type?.includes("pdf") &&
      !f.mime_type?.includes("text") &&
      f.mime_type !== "application/kloudboard.document" &&
      f.type !== "folder"
    );
    if (otherFiles.length > 0) {
      cats.push({
        id: "files",
        title: "Files",
        icon: File,
        items: otherFiles.map((f) => ({
          id: `file-${f.id}`,
          title: f.name,
          subtitle: formatDistanceToNow(new Date(f.updated_at), { addSuffix: true }),
          icon: File,
          path: projectId ? `/projects/${projectId}/drive` : "#",
          category: "files",
        })),
      });
    }

    return cats;
  }, [projects, files, videos, currentPage, currentProjectId, permissionsLoading, hasAccessToPage]);

  // Filter categories based on query
  const filteredCategories = useMemo(() => {
    if (!query) return categories;

    return categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.subtitle?.toLowerCase().includes(query.toLowerCase())
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, query]);

  // Flatten items for keyboard navigation
  const flatItems = useMemo(() => {
    const items: { item: SearchItem; categoryId: string }[] = [];
    filteredCategories.forEach((cat) => {
      if (expandedCategories.has(cat.id)) {
        cat.items.forEach((item) => {
          items.push({ item, categoryId: cat.id });
        });
      }
    });
    return items;
  }, [filteredCategories, expandedCategories]);

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const handleSelect = useCallback(
    (item: SearchItem) => {
      if (item.inactive) return; // Don't navigate to pages user doesn't have access to
      router.push(item.path);
      onOpenChange(false);
      setQuery("");
    },
    [router, onOpenChange]
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIndex(-1);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(-1);
  }, [query]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, -1));
      } else if (e.key === "Enter" && selectedIndex >= 0 && flatItems[selectedIndex]) {
        e.preventDefault();
        const item = flatItems[selectedIndex].item;
        if (!item.inactive) handleSelect(item);
      }
    },
    [flatItems, selectedIndex, handleSelect]
  );

  let currentItemIndex = -1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-zinc-200 shadow-2xl rounded-2xl" aria-describedby="global-search-description">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription id="global-search-description" className="sr-only">
          Search pages, projects, files, and videos. Use arrow keys to navigate and Enter to open.
        </DialogDescription>
        {/* Search input */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-zinc-200">
          <Search className="h-5 w-5 text-gray-400 shrink-0" />
          <input
            type="text"
            placeholder="Search everything..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 bg-transparent text-lg text-gray-900 placeholder:text-gray-400 focus:outline-none"
            autoFocus
          />
        </div>

        {/* Results */}
        <div className="h-[400px] overflow-y-auto">
          {loading ? (
            <div className="py-3">
              {/* Skeleton for categories */}
              {[1, 2].map((i) => (
                <div key={i} className="mb-3">
                  <div className="flex items-center gap-2 px-5 py-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <div className="ml-6 space-y-1">
                    {[1, 2, 3].map((j) => (
                      <div key={j} className="flex items-center gap-3 px-4 py-2">
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <div className="flex-1 space-y-1">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : filteredCategories.length === 0 && query ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm text-gray-500">No results found</p>
            </div>
          ) : (
            <div className="py-2">
              {/* Current page indicator */}
              {currentPage && !query && (
                <div className="px-5 py-2 mb-2 border-b border-gray-100">
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <MapPin className="h-3 w-3" />
                    <span>Current page:</span>
                    <span className="font-medium text-gray-600">{currentPage.title}</span>
                  </div>
                </div>
              )}
              {filteredCategories.map((category) => {
                const isExpanded = expandedCategories.has(category.id);
                const CategoryIcon = category.icon;

                return (
                  <div key={category.id} className="mb-1">
                    {/* Category header */}
                    <button
                      onClick={() => toggleCategory(category.id)}
                      className="w-full flex items-center gap-2 px-5 py-2 hover:bg-gray-50 transition-colors"
                    >
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 text-gray-400 transition-transform",
                          isExpanded && "rotate-90"
                        )}
                      />
                      <CategoryIcon className="h-4 w-4 text-gray-500" />
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        {category.title}
                      </span>
                      <span className="text-xs text-gray-400 ml-1">
                        ({category.items.length})
                      </span>
                    </button>

                    {/* Category items */}
                    {isExpanded && (
                      <div className="ml-6">
                        {category.items.map((item) => {
                          currentItemIndex++;
                          const isSelected = currentItemIndex === selectedIndex;
                          const ItemIcon = item.icon;

                          if (category.id === "projects") {
                            // Project item with thumbnail
                            return (
                              <button
                                key={item.id}
                                onClick={() => handleSelect(item)}
                                className={cn(
                                  "w-full flex items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-gray-50",
                                  isSelected && selectedIndex >= 0 && "bg-gray-100"
                                )}
                              >
                                <div className="h-12 w-16 rounded-lg bg-gray-100 border border-zinc-200 overflow-hidden shrink-0 flex items-center justify-center">
                                  {item.image ? (
                                    <img
                                      src={item.image}
                                      alt={item.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <Folder className="h-5 w-5 text-gray-400" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-gray-900 truncate">
                                    {item.title}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <div className="h-4 w-4 rounded-full bg-blue-500 flex items-center justify-center text-[9px] font-medium text-white shrink-0 overflow-hidden">
                                      {item.avatar ? (
                                        <img src={item.avatar} alt="" className="h-full w-full object-cover" />
                                      ) : (
                                        item.avatarFallback
                                      )}
                                    </div>
                                    <span className="text-xs text-gray-500 truncate">
                                      {item.subtitle}
                                    </span>
                                  </div>
                                </div>
                                <span className="text-xs text-gray-400 shrink-0">
                                  {item.time}
                                </span>
                              </button>
                            );
                          }

                          // Default item (pages, documents, etc.) — show inactive state for pages without access
                          const isInactive = item.inactive === true;
                          return (
                            <button
                              key={item.id}
                              onClick={() => handleSelect(item)}
                              disabled={isInactive}
                              className={cn(
                                "w-full flex items-center gap-3 px-4 py-2 text-left transition-colors",
                                isInactive
                                  ? "cursor-not-allowed opacity-60 text-muted-foreground hover:bg-transparent"
                                  : "hover:bg-gray-50",
                                isSelected && selectedIndex >= 0 && !isInactive && "bg-gray-100"
                              )}
                              title={isInactive ? "You don't have access" : undefined}
                            >
                              {item.image ? (
                                <div className="h-8 w-8 rounded bg-gray-100 overflow-hidden shrink-0">
                                  <img src={item.image} alt="" className="h-full w-full object-cover" />
                                </div>
                              ) : ItemIcon ? (
                                <div className={cn(
                                  "h-8 w-8 rounded-lg flex items-center justify-center shrink-0",
                                  isInactive ? "bg-gray-100/60" : "bg-gray-100"
                                )}>
                                  <ItemIcon className={cn("h-4 w-4", isInactive ? "text-gray-400" : "text-gray-500")} />
                                </div>
                              ) : null}
                              <div className="flex-1 min-w-0">
                                <p className={cn("text-sm truncate", isInactive && "text-muted-foreground")}>{item.title}</p>
                                {item.subtitle && (
                                  <p className="text-xs text-gray-500 truncate">{item.subtitle}</p>
                                )}
                              </div>
                              {isInactive && (
                                <Lock className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </DialogContent>
    </Dialog>
  );
}

// Hook to use global search with keyboard shortcut
export function useGlobalSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return { open, setOpen };
}
