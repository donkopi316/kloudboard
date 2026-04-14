"use client";

import { useState, useEffect, useCallback, useRef, type ComponentType } from "react";
import Link, { useLinkStatus } from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DiscordModal } from "@/components/discord-modal";
import { ShareModal } from "@/components/share-modal";
import { useAffiliate } from "@/hooks/use-affiliate";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import {
  Menu,
  LogOut,
  Loader2,
  User,
  ChevronDown,
  ChevronRight,
  Plus,
  Check,
  CheckCircle,
  Home,
  Search,
  MessageSquare,
  CalendarDays,
  LineChart,
  SlidersHorizontal,
  Sparkles,
  Lock,
  FolderOpen,
  Gift,
  Users,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { BoardIcon } from "@/components/icons/board-icon";
import { cn, getCurrentUserId } from "@/lib/utils";
import { canCreateIndependentProjectFromProjectList } from "@/lib/project-creation-eligibility";
import { getDisplayName } from "@/lib/utils/user";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/client";
import { tokenCall } from "@/lib/axios";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FeedbackWidget } from "@/components/feedback-widget";
import { Skeleton } from "@/components/ui/skeleton";
import { playChatSound, toBool, hasAnyChatSoundEnabled } from "@/lib/notifications/notification-helpers";
import { useAuth } from "@/contexts/auth-context";
import { GlobalSearchModal, useGlobalSearch } from "@/components/global-search-modal";
import { useQueryClient } from "@tanstack/react-query";
import { preloadDashboardView } from "@/components/dashboard/dashboard-tabs";
import { fetchProjectTeam } from "@/hooks/use-project-team";
import { permissionsQueryKey, fetchPermissionsForUser } from "@/hooks/use-project-permissions";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";
import { useAccountProfile } from "@/hooks/use-account-profile";
import { AvatarImage as ProfileAvatarImage } from "@/components/ui/avatar-image";
import { useRouteTransition } from "@/contexts/route-transition-context";
import { useSidebar } from "@/contexts/sidebar-context";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarContextMenu } from "@/components/sidebar-context-menu";
import { SidebarQuickActions } from "@/components/sidebar-quick-actions";

/** Must render as a descendant of `<Link>` (Next.js useLinkStatus). Fixed 16×16 slot to avoid layout shift. */
function NavLinkPendingIndicator() {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center",
        pending ? "opacity-100" : "opacity-0",
      )}
      aria-hidden
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--sidebar-foreground)]" />
    </span>
  );
}

type DashboardNavIcon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

type DashboardSidebarNavRouter = { prefetch: (href: string) => void };

type DashboardSidebarNavLinkProps = {
  icon: DashboardNavIcon;
  label: string;
  path: string;
  badge?: number | string;
  shortcut?: string;
  tabKey?: string;
  inactive?: boolean;
  active: boolean;
  pathname: string;
  router: DashboardSidebarNavRouter;
  setOptimisticPath: (path: string | null) => void;
  setMobileOpen: (open: boolean) => void;
  beginRouteTransition: () => void;
  prefetchDataForRoute: (path: string) => void;
  compact?: boolean;
};

/** Module-level so React does not remount the whole sidebar on every parent re-render. */
function DashboardSidebarNavLink({
  icon: Icon,
  label,
  path,
  badge,
  shortcut,
  tabKey,
  inactive = false,
  active,
  pathname,
  router,
  setOptimisticPath,
  setMobileOpen,
  beginRouteTransition,
  prefetchDataForRoute,
  compact = false,
}: DashboardSidebarNavLinkProps) {
  if (inactive) {
    const inactiveEl = (
      <div
        className={cn(
          "w-full flex items-center h-9 rounded-lg text-[13px] text-[var(--sidebar-foreground)] opacity-40 cursor-not-allowed select-none",
          compact ? "justify-center px-0" : "gap-2.5 px-3"
        )}
        aria-disabled
        title={compact ? undefined : "You don't have access"}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        role="presentation"
      >
        {compact ? (
          <span className="inline-flex size-9 shrink-0 items-center justify-center">
            <Icon size={18} strokeWidth={1.5} className="opacity-40" />
          </span>
        ) : (
          <>
            <Icon size={18} strokeWidth={1.5} className="shrink-0 opacity-40" />
            <span className="flex-1 truncate">{label}</span>
            <Lock className="size-3 shrink-0 opacity-40" aria-hidden />
          </>
        )}
      </div>
    );
    if (compact) {
      return (
        <Tooltip delayDuration={300}>
          <TooltipTrigger asChild>{inactiveEl}</TooltipTrigger>
          <TooltipContent side="right" className="max-w-[220px]">
            {label} — You don&apos;t have access
          </TooltipContent>
        </Tooltip>
      );
    }
    return inactiveEl;
  }

  const prefetchRoute = () => {
    if (path) router.prefetch(path);
    if (tabKey !== undefined) preloadDashboardView(tabKey);
    if (path === "/board") {
      void import("@/components/videos/kanban-board");
    }
    prefetchDataForRoute(path);
  };

  const link = (
    <Link
      href={path}
      prefetch
      onClick={() => {
        if (path !== pathname) {
          setOptimisticPath(path);
          beginRouteTransition();
        }
        setMobileOpen(false);
      }}
      onMouseEnter={prefetchRoute}
      onFocus={prefetchRoute}
      className={cn(
        "w-full flex items-center h-10 rounded-xl text-[13px] transition-all duration-150 relative",
        compact ? "justify-center px-0" : "gap-2.5 px-3",
        active
          ? "bg-white/[0.1] text-white font-medium shadow-sm shadow-white/[0.03]"
          : "text-gray-400 hover:text-gray-200 hover:bg-white/[0.06] active:bg-white/[0.1]"
      )}
    >
      {compact ? (
        <>
          <span className="relative inline-flex size-9 shrink-0 items-center justify-center">
            <Icon size={18} strokeWidth={1.25} className={cn(active ? "opacity-100" : "opacity-70")} />
            {typeof badge === "number" && badge > 0 && (
              <span
                className="pointer-events-none absolute right-0.5 top-0.5 size-2 rounded-full bg-[var(--brand-primary)] ring-2 ring-[hsl(var(--sidebar))] animate-pulse"
                aria-label={`${badge} unread`}
              />
            )}
            {typeof badge === "string" && (
              <span className="pointer-events-none absolute -right-0.5 -top-1 max-w-[30px] truncate text-[8px] font-semibold leading-none text-indigo-300 bg-indigo-500/15 px-0.5 py-px rounded">
                {badge}
              </span>
            )}
          </span>
          <span className="pointer-events-none absolute left-0.5 top-1/2 z-[1] -translate-y-1/2 inline-flex h-4 w-4 items-center justify-center">
            <NavLinkPendingIndicator />
          </span>
        </>
      ) : (
        <>
          <Icon size={18} strokeWidth={1.25} className={cn("shrink-0", active ? "opacity-100" : "opacity-70")} />
          <span className="flex-1 truncate">{label}</span>
          <NavLinkPendingIndicator />
          {shortcut && (
            <span className="text-[10px] text-[var(--sidebar-foreground)] font-normal tracking-wide opacity-0 group-hover/sidebar:opacity-50 transition-opacity duration-150">
              {shortcut}
            </span>
          )}
          {badge !== undefined && (typeof badge === "string" ? (
            <span className="shrink-0 text-[9px] font-medium text-indigo-300 bg-indigo-500/15 px-1.5 py-0.5 rounded-md">
              {badge}
            </span>
          ) : badge > 0 ? (
            <span className="text-[10px] font-medium bg-indigo-500 text-white rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
              {badge}
            </span>
          ) : null)}
        </>
      )}
    </Link>
  );

  if (compact) {
    return (
      <SidebarContextMenu navLabel={label}>
        <Tooltip delayDuration={300}>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
      </SidebarContextMenu>
    );
  }

  return <SidebarContextMenu navLabel={label}>{link}</SidebarContextMenu>;
}

function FeedbackForm({ onClose }: { onClose: () => void }) {
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const { toast } = useToast();

  const handleSend = async () => {
    if (!feedback.trim()) return;
    setSending(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      toast({ title: "Feedback sent", description: "Thank you for your feedback!" });
      setFeedback("");
      onClose();
    } catch {
      toast({ title: "Error", description: "Failed to send feedback.", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="p-3">
        <textarea
          autoFocus
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ideas to improve this page..."
          className="w-full h-24 bg-transparent text-gray-800 text-[13px] placeholder:text-gray-400 resize-none focus:outline-none"
        />
      </div>
      <div className="px-3 py-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
        <p className="text-[11px] text-gray-400">
          <a href="mailto:support@kloudboard.com" className="text-blue-500 hover:underline">Contact us</a>
        </p>
        <button
          onClick={handleSend}
          disabled={!feedback.trim() || sending}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors shrink-0",
            feedback.trim()
              ? "bg-gray-900 text-white hover:bg-gray-800"
              : "bg-gray-100 text-gray-400 cursor-not-allowed"
          )}
        >
          <span>{sending ? "..." : "Send"}</span>
          <span className="flex items-center gap-0.5 text-[10px] opacity-60">
            <kbd className="font-sans">⌘↵</kbd>
          </span>
        </button>
      </div>
    </div>
  );
}

interface DashboardSidebarProps {
  projects?: Array<{ id: string; name: string; logo_url?: string | null; user_id?: string | null }>;
  currentProjectId?: string;
  userEmail?: string;
  userName?: string;
}

const SIDEBAR_WIDTH = 272;
const SIDEBAR_RAIL_WIDTH = 72;

export function DashboardSidebar({
  projects = [],
  currentProjectId,
  userEmail,
  userName,
}: DashboardSidebarProps) {
  const { mode, setMode, mobileOpen, setMobileOpen } = useSidebar();
  const compact = mode === "mini";
  const [hasMounted, setHasMounted] = useState(false);
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [chatCatchUpCount, setChatCatchUpCount] = useState(0);
  const [isMac, setIsMac] = useState(true);
  const { open: searchOpen, setOpen: setSearchOpen } = useGlobalSearch();
  const previousCatchUpCount = useRef<number | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [showBankConnected, setShowBankConnected] = useState(false);
  const [showDiscordModal, setShowDiscordModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const { isPromoter, promoter, isEnrolling, enroll } = useAffiliate();
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem("kloud-nav-expanded");
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });

  const pathname = usePathname();
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null);

  useEffect(() => {
    setOptimisticPath(null);
  }, [pathname]);

  // Avoid hydration mismatch issues by only rendering sidebar after mount
  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Show "Bank Information Connected" at top when user has completed onboarding (persists across refresh)
  useEffect(() => {
    try {
      if (sessionStorage.getItem("sidebar_show_bank_connected") === "1") {
        setShowBankConnected(true);
      }
    } catch { }
  }, []);

  // Show Discord modal after onboarding/invite accept
  // Listen for layout telling us to show Discord modal (after first project onboarding)
  useEffect(() => {
    const handler = () => setShowDiscordModal(true);
    window.addEventListener("showDiscordModal", handler);
    return () => window.removeEventListener("showDiscordModal", handler);
  }, []);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { beginRouteTransition } = useRouteTransition();
  const supabase = createClient();
  const { user, logout } = useAuth();
  const { can, loading: permissionsLoading, isOwner } = useProjectPermissionsContext();
  const canCreateNewWorkspace = canCreateIndependentProjectFromProjectList(
    getCurrentUserId(user),
    projects,
  );
  const { data: notificationPreferences } = useNotificationPreferences(userId);
  const { data: accountProfile } = useAccountProfile();
  /** Same as card comments + composer: `users.avatar_url` only (no OAuth metadata). */
  const sidebarAvatarUrl = accountProfile?.avatar_url?.trim() || undefined;
  const effectiveUserEmail =
    (userEmail?.trim() || user?.email?.trim() || "") as string;
  const effectiveUserName =
    (userName?.trim() || user?.user_metadata?.full_name?.trim() || "") as string;
  const sidebarProfileLabel =
    accountProfile?.full_name?.trim() ||
    effectiveUserName ||
    effectiveUserEmail ||
    "";

  useEffect(() => {
    const id = user?.user?.id || user?.id;
    if (id) {
      setUserId(id);
    }
  }, [user]);

  useEffect(() => {
    setIsMac(navigator.platform.toUpperCase().indexOf('MAC') >= 0);
  }, []);

  const fetchCatchUpCount = useCallback(async () => {
    if (!currentProjectId || !userId) return;

    try {
      const { count, error } = await supabase
        .from("chat_inbox")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("project_id", currentProjectId)
        .eq("read", false);

      if (!error) {
        const newCount = count ?? 0;

        if (
          previousCatchUpCount.current !== null &&
          newCount > previousCatchUpCount.current &&
          notificationPreferences &&
          hasAnyChatSoundEnabled(notificationPreferences) &&
          toBool(notificationPreferences.chat_audio_all_messages)
        ) {
          console.log("[Sound] DashboardSidebar: playing (chat_inbox catch-up)");
          playChatSound(notificationPreferences, { forChat: true });
        }

        previousCatchUpCount.current = newCount;
        setChatCatchUpCount(newCount);
      }
    } catch (error) {
      console.error("Error fetching catch-up count:", error);
    }
  }, [currentProjectId, userId, supabase, notificationPreferences]);

  useEffect(() => {
    if (!currentProjectId || !userId) return;

    fetchCatchUpCount();

    const channel = supabase
      .channel(`sidebar_catchup_${currentProjectId}_${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          fetchCatchUpCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentProjectId, userId, supabase, fetchCatchUpCount]);

  const prefetchDataForRoute = useCallback(
    (path: string) => {
      if (!currentProjectId || !userId) return;
      if (path === "/chat" || path === "/board") {
        queryClient.prefetchQuery({
          queryKey: ["project-team", currentProjectId],
          queryFn: () => fetchProjectTeam(currentProjectId),
          staleTime: 5 * 60 * 1000,
        });
      }
      if (path === "/board" || path === "/economy" || path === "/settings") {
        queryClient.prefetchQuery({
          queryKey: permissionsQueryKey(currentProjectId, userId),
          queryFn: () => fetchPermissionsForUser(currentProjectId, userId),
          staleTime: 2 * 60 * 1000,
        });
      }
    },
    [currentProjectId, userId, queryClient],
  );

  // Eagerly prefetch the most common dashboard routes and their heavy component
  // chunks once on mount in the background so first navigation feels instant.
  useEffect(() => {
    if (!hasMounted) return;
    const routesToPrefetch = [
      "/dashboard",
      "/chat",
      "/board",
      "/tasks",
      "/calendar",
      currentProjectId ? `/projects/${currentProjectId}/drive` : "/drive",
      "/economy",
    ];
    routesToPrefetch.forEach((path) => {
      router.prefetch(path);
    });

    // Also preload the JS chunks for view components (separate from route prefetch).
    // Use requestIdleCallback so this doesn't compete with the current page's rendering.
    const preloadChunks = () => {
      const viewKeys = ["board", "chat", "economy", "calendar"];
      viewKeys.forEach((key) => preloadDashboardView(key));
    };
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(preloadChunks, { timeout: 4000 });
    } else {
      setTimeout(preloadChunks, 2000);
    }
  }, [hasMounted, router, currentProjectId]);

  const handleLogout = () => {
    logout();
  };

  const toggleSection = useCallback((key: string) => {
    setExpandedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem("kloud-nav-expanded", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const activePath = optimisticPath ?? pathname;


  const isActive = (path: string) => {
    if (path === "/dashboard") {
      return activePath === "/dashboard" || activePath === "/";
    }
    return activePath.startsWith(path);
  };

  const currentProject = projects.find((p) => p.id === currentProjectId);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const handleProjectChange = (projectId: string) => {
    if (projectId === "__new__") {
      window.dispatchEvent(new CustomEvent("createProject"));
      setProjectDropdownOpen(false);
      return;
    }
    localStorage.setItem("selectedProjectId", projectId);
    window.dispatchEvent(new CustomEvent("projectChange", { detail: projectId }));
    setProjectDropdownOpen(false);
    // Avoid router.refresh() on project switch — it refetches the route and makes the screen feel slow
  };

  // Navigation items — grouped with gaps, expandable parents for Economy & Kloudie
  type NavItem = {
    icon: DashboardNavIcon;
    label: string;
    path?: string;
    action?: string;
    shortcut?: string;
    badge?: number | string;
    permissionKey?: PermissionKey;
    tabKey?: string;
    children?: NavItem[];
  };
  type NavEntry = { divider: true } | { sectionLabel: string } | NavItem;

  const allNavItems: Array<NavEntry> = [
      { icon: Home, label: "Dashboard", path: "/dashboard", permissionKey: "page_dashboard", tabKey: "" },
      { icon: Search, label: "Search", action: "search", shortcut: isMac ? "⌘K" : "Ctrl+K" },
      {
        icon: MessageSquare,
        label: "Chat",
        path: "/chat",
        badge: chatCatchUpCount > 0 ? chatCatchUpCount : undefined,
        permissionKey: "page_chat",
        tabKey: "chat",
      },
      { icon: BoardIcon, label: "Board", path: "/board", permissionKey: "page_board", tabKey: "board" },
      { icon: CalendarDays, label: "Calendar", path: "/calendar", permissionKey: "page_calendar", tabKey: "calendar" },
      {
        icon: FolderOpen,
        label: "Drive",
        path: currentProjectId
          ? `/projects/${currentProjectId}/drive`
          : "/drive",
        permissionKey: "page_drive",
        tabKey: "drive",
      },
      { icon: LineChart, label: "Economy", path: "/economy", permissionKey: "page_economy", tabKey: "economy" },
      { sectionLabel: "Agent" },
      { icon: Sparkles, label: "Kloudie", path: "/kloudie", tabKey: "kloudie", badge: "Soon" },
    ];

  const hasAccess = (item: NavEntry | { icon: DashboardNavIcon; label: string; path: string; permissionKey?: PermissionKey; tabKey?: string }): boolean => {
    if ("divider" in item || "sectionLabel" in item) return true;
    if (!("permissionKey" in item) || item.permissionKey == null) return true;
    if (item.permissionKey === "page_drive") {
      return can("page_drive") && (can("drive_view_files") || can("drive_upload_files"));
    }
    if (item.permissionKey === "page_economy") {
      return can("page_economy") || can("page_wallet");
    }
    return can(item.permissionKey);
  };

  // Cache visible nav keys in localStorage so the sidebar renders instantly on refresh.
  const NAV_CACHE_KEY = "kloud-nav-cache";

  // Read cached visible keys synchronously on first render
  const [cachedNavKeys] = useState<Set<string> | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(NAV_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.projectId === currentProjectId && Array.isArray(parsed?.keys)) {
        return new Set<string>(parsed.keys);
      }
    } catch { /* ignore */ }
    return null;
  });

  // Owners see everything immediately (no flash). Non-owners use cache while loading.
  const navItems = allNavItems.filter((item) => {
    if ("divider" in item || "sectionLabel" in item) return true;
    if (!("permissionKey" in item) || item.permissionKey == null) return true;
    if (isOwner) return true;
    if (permissionsLoading || !currentProjectId) {
      // Use cached nav keys if available, otherwise hide gated items
      if (cachedNavKeys && "permissionKey" in item && item.permissionKey) {
        return cachedNavKeys.has(item.permissionKey);
      }
      return false;
    }
    return hasAccess(item);
  });

  // Persist visible nav keys after permissions load (and when permissions change)
  useEffect(() => {
    if (permissionsLoading || !currentProjectId || isOwner) return;
    const visibleKeys = allNavItems
      .filter((item) => "permissionKey" in item && item.permissionKey && hasAccess(item))
      .map((item) => ("permissionKey" in item ? item.permissionKey : ""))
      .filter(Boolean);
    try {
      localStorage.setItem(
        NAV_CACHE_KEY,
        JSON.stringify({ projectId: currentProjectId, keys: visibleKeys }),
      );
    } catch { /* ignore */ }
  }, [permissionsLoading, currentProjectId, isOwner, can]);

  function renderSidebarPanel({ compact: panelCompact, forMobile }: { compact: boolean; forMobile?: boolean }) {
    return (
      <div
        className={cn("flex flex-col h-full group/sidebar", panelCompact && "items-stretch")}
        style={{ background: "hsl(var(--sidebar))", borderRight: "1px solid var(--sidebar-border)" }}
      >
        {/* Bank Information Connected — shown after onboarding redirect */}
        {showBankConnected && !panelCompact && (
          <div className="mx-3 mt-2 mb-1 flex items-center gap-2 rounded-lg border border-green-900/50 bg-green-950/30 px-3 py-2">
            <CheckCircle className="h-4 w-4 shrink-0 text-green-400" />
            <span className="text-xs font-medium text-green-200">
              Bank Information Connected
            </span>
          </div>
        )}
        {/* Project Selector */}
        <div className={cn("pt-3 pb-1.5", panelCompact ? "px-0" : "px-2.5")}>
          <div className={cn(panelCompact ? "flex flex-col items-stretch gap-2" : "flex items-center gap-1")}>
            <div className={cn("min-w-0", panelCompact ? "flex w-full justify-center" : "flex-1")}>
          {projects.length === 0 ? (
            <div className={cn(
              "w-full flex items-center",
              panelCompact ? "h-9 justify-center px-0" : "gap-2.5 px-3 py-2",
            )}>
              <Skeleton className="h-7 w-7 rounded-lg shrink-0 bg-[var(--sidebar-accent)]" />
              {!panelCompact && <Skeleton className="h-3.5 flex-1 bg-[var(--sidebar-accent)]" />}
            </div>
          ) : (
            <DropdownMenu {...(forMobile ? { open: projectDropdownOpen, onOpenChange: setProjectDropdownOpen } : {})}>
              <DropdownMenuTrigger asChild>
                <button
                  suppressHydrationWarning
                  title={panelCompact ? (currentProject?.name || "Select Workspace") : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg hover:bg-[var(--sidebar-accent)] active:bg-[var(--sidebar-accent)] transition-colors duration-150 cursor-pointer group",
                    panelCompact ? "h-9 w-full justify-center px-0 py-0" : "w-full px-3 py-2",
                  )}
                >
                  {currentProject?.logo_url ? (
                    <Avatar className="h-7 w-7 rounded-lg shrink-0">
                      <AvatarImage
                        src={currentProject.logo_url}
                        alt={currentProject.name}
                        className="object-contain"
                      />
                      <AvatarFallback className="rounded-lg bg-[var(--sidebar-accent)] text-[var(--sidebar-foreground)] text-[10px] font-semibold">
                        {getInitials(currentProject.name)}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <Avatar className="h-7 w-7 rounded-lg shrink-0">
                      <AvatarImage
                        src="/icon-512x512.png"
                        alt={currentProject?.name || "kloudboard"}
                        className="object-contain"
                      />
                      <AvatarFallback className="rounded-lg bg-[var(--sidebar-accent)] text-[var(--sidebar-foreground)] text-[10px] font-semibold">
                        {currentProject ? getInitials(currentProject.name) : "?"}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  {!panelCompact && (
                    <>
                      <span className="flex-1 text-left text-[13px] font-semibold truncate text-[var(--sidebar-primary)] group-hover:text-[var(--sidebar-primary)] transition-colors">
                        {currentProject?.name || "Select Workspace"}
                      </span>
                      <ChevronDown size={14} className="text-[var(--sidebar-foreground)] shrink-0 group-hover:text-[var(--sidebar-primary)] transition-colors" />
                    </>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent variant="dark" align="start" sideOffset={0} className="w-56">
                {projects.map((project) => {
                  const isSelected = project.id === currentProjectId;
                  const isPro = (project as { plan?: string }).plan === "pro";
                  return (
                    <DropdownMenuItem
                      key={project.id}
                      onClick={() => handleProjectChange(project.id)}
                      className={cn(
                        "cursor-pointer justify-between h-9 px-2.5 rounded-md",
                        isSelected && "bg-[var(--theme-hover-active)]"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {project.logo_url ? (
                          <Avatar className="h-6 w-6 rounded-md shrink-0">
                            <AvatarImage
                              src={project.logo_url}
                              alt={project.name}
                              className="object-contain"
                            />
                            <AvatarFallback className="rounded-md bg-[var(--theme-hover)] text-[var(--text-tertiary)] text-[10px] font-semibold">
                              {getInitials(project.name)}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <Avatar className="h-6 w-6 rounded-md shrink-0">
                            <AvatarImage
                              src="/icon-512x512.png"
                              alt={project.name}
                              className="object-contain"
                            />
                            <AvatarFallback className="rounded-md bg-[var(--theme-hover)] text-[var(--text-tertiary)] text-[10px] font-semibold">
                              {getInitials(project.name)}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <span className="truncate text-sm">{project.name}</span>
                        {isPro && (
                          <span className="ml-1 text-[9px] font-bold tracking-wider uppercase text-amber-300 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 rounded shrink-0">
                            Pro
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                      )}
                    </DropdownMenuItem>
                  );
                })}
                {canCreateNewWorkspace && (
                  <>
                    <DropdownMenuSeparator className="my-0.5" />
                    <DropdownMenuItem
                      onClick={() => handleProjectChange("__new__")}
                      className="cursor-pointer h-9 px-2.5 rounded-md text-muted-foreground"
                    >
                      <Plus className="h-4 w-4 mr-2.5" />
                      <span className="text-sm">New workspace</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
            </div>
          </div>
        </div>

        {/* Main Navigation */}
        <div className={cn("flex-1 overflow-y-auto pt-1 pb-3", panelCompact ? "px-0" : "px-2.5")}>
          <div className="space-y-0.5">
            {navItems.map((item, index) => {
              if ('divider' in item) {
                return <div key={`divider-${index}`} className={panelCompact ? "h-3" : "h-3"} />;
              }
              if ('sectionLabel' in item) {
                if (panelCompact) {
                  return <div key={`section-${index}`} className="h-3" />;
                }
                return (
                  <div key={`section-${index}`} className="pt-3 pb-1 px-2.5 text-[10px] font-medium text-[var(--sidebar-foreground)] uppercase tracking-widest opacity-60">
                    {item.sectionLabel}
                  </div>
                );
              }
              if ('action' in item && item.action === 'search') {
                if (panelCompact) {
                  const searchBtnCompact = (
                    <button
                      key="search"
                      onClick={() => { setMobileOpen(false); setSearchOpen(true); }}
                      className="w-full flex items-center justify-center h-10 rounded-xl text-[13px] transition-all duration-150 text-gray-400 hover:text-gray-200 hover:bg-white/[0.06] active:bg-white/[0.1]"
                    >
                      <span className="inline-flex size-9 shrink-0 items-center justify-center">
                        <Search size={18} strokeWidth={1.25} className="opacity-70" />
                      </span>
                    </button>
                  );
                  return (
                    <Tooltip key="search" delayDuration={300}>
                      <TooltipTrigger asChild>{searchBtnCompact}</TooltipTrigger>
                      <TooltipContent side="right">Search</TooltipContent>
                    </Tooltip>
                  );
                }
                return (
                  <button
                    key="search"
                    onClick={() => { setMobileOpen(false); setSearchOpen(true); }}
                    className="w-full flex items-center gap-2.5 h-10 rounded-xl px-3 text-[13px] transition-all duration-150 text-gray-400 hover:text-gray-200 hover:bg-white/[0.06] active:bg-white/[0.1]"
                  >
                    <Search size={18} strokeWidth={1.25} className="shrink-0 opacity-70" />
                    <span className="flex-1 text-left truncate">Search</span>
                    <kbd className="inline-flex items-center gap-[5px] rounded-md bg-white/[0.06] px-1.5 py-[3px] font-semibold leading-none text-gray-300"><span className="text-[12px]">⌘</span><span className="text-[8px]">K</span></kbd>
                  </button>
                );
              }
              const hasPermissionKey = "permissionKey" in item && item.permissionKey != null;
              const inactive = Boolean(
                hasPermissionKey &&
                currentProjectId && !permissionsLoading && !hasAccess(item)
              );
              // Show "My Earnings" instead of "Economy" for wallet-only users
              let navLabel = item.label;
              if ("permissionKey" in item && item.permissionKey === "page_economy" && !can("page_economy") && can("page_wallet")) {
                navLabel = "My Earnings";
              }

              const hasChildren = "children" in item && item.children && item.children.length > 0;
              const isExpanded = hasChildren && !!expandedSections[item.path!];
              const childPaths = hasChildren ? item.children!.map((c) => c.path!) : [];
              const isParentOrChildActive = !inactive && (isActive(item.path!) || childPaths.some((p) => isActive(p)));

              if (hasChildren) {
                const ParentIcon = item.icon;
                const parentActive = !inactive && isActive(item.path!);
                const childIsActive = !inactive && !parentActive && childPaths.some((p) => isActive(p));

                // Compact mode: just render parent as icon-only nav link
                if (panelCompact) {
                  return (
                    <DashboardSidebarNavLink
                      key={item.path}
                      icon={item.icon}
                      label={navLabel}
                      path={item.path!}
                      badge={item.badge}
                      tabKey={"tabKey" in item ? item.tabKey : undefined}
                      inactive={inactive}
                      active={parentActive || childIsActive}
                      pathname={pathname}
                      router={router}
                      setOptimisticPath={setOptimisticPath}
                      setMobileOpen={setMobileOpen}
                      beginRouteTransition={beginRouteTransition}
                      prefetchDataForRoute={prefetchDataForRoute}
                      compact
                    />
                  );
                }

                const prefetchParent = () => {
                  if (item.path) router.prefetch(item.path);
                  if (item.tabKey) preloadDashboardView(item.tabKey);
                  prefetchDataForRoute(item.path!);
                };

                return (
                  <div key={item.path}>
                    {/* Parent row: link with inline chevron next to label */}
                    <Link
                      href={item.path!}
                      prefetch
                      onClick={() => {
                        if (item.path !== pathname) {
                          setOptimisticPath(item.path!);
                          beginRouteTransition();
                        }
                        setMobileOpen(false);
                      }}
                      onMouseEnter={prefetchParent}
                      onFocus={prefetchParent}
                      className={cn(
                        "w-full flex items-center h-9 rounded-lg text-[13px] transition-colors duration-150",
                        "gap-2.5 px-3",
                        parentActive
                          ? "bg-[var(--sidebar-accent)] text-white font-medium"
                          : childIsActive
                            ? "text-[var(--sidebar-primary)] font-medium"
                            : "text-[var(--sidebar-foreground)] hover:text-[var(--sidebar-primary)] hover:bg-[var(--sidebar-accent)]"
                      )}
                    >
                      <ParentIcon size={18} strokeWidth={1.5} className={cn("shrink-0", parentActive || childIsActive ? "opacity-100" : "opacity-70")} />
                      <span className="flex-1 truncate">{navLabel}</span>
                      {!inactive && (
                        <button
                          type="button"
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleSection(item.path!); }}
                          className="shrink-0 flex h-5 w-5 items-center justify-center rounded text-[var(--sidebar-foreground)] hover:text-[var(--sidebar-primary)] hover:bg-[var(--sidebar-accent)] transition-colors duration-150"
                          aria-label={isExpanded ? `Collapse ${navLabel}` : `Expand ${navLabel}`}
                        >
                          <ChevronRight
                            size={12}
                            strokeWidth={1.5}
                            className={cn("transition-transform duration-200", isExpanded && "rotate-90")}
                          />
                        </button>
                      )}
                      <NavLinkPendingIndicator />
                    </Link>
                    {/* Animated children */}
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          key="children"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.15, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <div className="pt-0.5 pb-0.5 space-y-px">
                            {item.children!.map((child) => {
                              const childInactive = Boolean(
                                child.permissionKey &&
                                currentProjectId && !permissionsLoading && !hasAccess(child)
                              );
                              const childActive = !childInactive && isActive(child.path!);
                              const ChildIcon = child.icon;
                              const prefetchChild = () => {
                                if (child.path) router.prefetch(child.path);
                                prefetchDataForRoute(child.path!);
                              };

                              if (childInactive) {
                                return (
                                  <div
                                    key={child.path}
                                    className="flex items-center h-8 rounded-md text-[12.5px] pl-10 pr-3 gap-2 text-[var(--sidebar-foreground)] opacity-40 cursor-not-allowed select-none"
                                    aria-disabled
                                  >
                                    <ChildIcon size={15} strokeWidth={1.5} className="shrink-0 opacity-30" />
                                    <span className="flex-1 truncate">{child.label}</span>
                                    <Lock className="size-2.5 shrink-0 opacity-40" aria-hidden />
                                  </div>
                                );
                              }

                              return (
                                <Link
                                  key={child.path}
                                  href={child.path!}
                                  prefetch
                                  onClick={() => {
                                    if (child.path !== pathname) {
                                      setOptimisticPath(child.path!);
                                      beginRouteTransition();
                                    }
                                    setMobileOpen(false);
                                  }}
                                  onMouseEnter={prefetchChild}
                                  onFocus={prefetchChild}
                                  className={cn(
                                    "flex items-center h-8 rounded-md text-[12.5px] transition-colors duration-150",
                                    "pl-10 pr-3 gap-2",
                                    childActive
                                      ? "bg-[var(--sidebar-accent)] text-white font-medium"
                                      : "text-[var(--sidebar-foreground)] hover:text-[var(--sidebar-primary)] hover:bg-[var(--sidebar-accent)]"
                                  )}
                                >
                                  <ChildIcon size={15} strokeWidth={1.5} className={cn("shrink-0", childActive ? "opacity-100" : "opacity-50")} />
                                  <span className="flex-1 truncate">{child.label}</span>
                                  <NavLinkPendingIndicator />
                                </Link>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              }

              return (
                <DashboardSidebarNavLink
                  key={item.path}
                  icon={item.icon}
                  label={navLabel}
                  path={item.path!}
                  badge={item.badge}
                  shortcut={item.shortcut}
                  tabKey={"tabKey" in item ? item.tabKey : undefined}
                  inactive={inactive}
                  active={!inactive && isActive(item.path!)}
                  pathname={pathname}
                  router={router}
                  setOptimisticPath={setOptimisticPath}
                  setMobileOpen={setMobileOpen}
                  beginRouteTransition={beginRouteTransition}
                  prefetchDataForRoute={prefetchDataForRoute}
                  compact={panelCompact}
                />
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className={cn("pb-3 space-y-1", panelCompact ? "px-0" : "px-2.5")}>
          {/* Bottom nav: Team + Settings */}
          <div>
            <DashboardSidebarNavLink
              icon={Users}
              label="Team"
              path="/team"
              inactive={Boolean(currentProjectId && !permissionsLoading && !can("page_team"))}
              active={isActive("/team")}
              pathname={pathname}
              router={router}
              setOptimisticPath={setOptimisticPath}
              setMobileOpen={setMobileOpen}
              beginRouteTransition={beginRouteTransition}
              prefetchDataForRoute={prefetchDataForRoute}
              compact={panelCompact}
            />
            <DashboardSidebarNavLink
              icon={SlidersHorizontal}
              label="Settings"
              path="/settings"
              inactive={Boolean(currentProjectId && !permissionsLoading && !can("page_settings"))}
              active={isActive("/settings")}
              pathname={pathname}
              router={router}
              setOptimisticPath={setOptimisticPath}
              setMobileOpen={setMobileOpen}
              beginRouteTransition={beginRouteTransition}
              prefetchDataForRoute={prefetchDataForRoute}
              compact={panelCompact}
            />
          </div>

          {/* Promo section */}
          <div className={cn("pt-1", panelCompact ? "space-y-2" : "space-y-2.5")}>
          {!panelCompact && (
            <>
          <button
            onClick={() => setShowShareModal(true)}
            className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-3 transition-all duration-200 hover:bg-white/[0.06] hover:border-white/[0.1] w-full text-left"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-[var(--sidebar-foreground)] truncate">
                {isPromoter ? "Affiliate" : "Share kloudboard"}
              </p>
              <p className="text-[10px] text-[var(--sidebar-foreground)] opacity-60 truncate mt-0.5">
                {isPromoter ? "View your stats" : "40% lifetime commission"}
              </p>
            </div>
            <Gift className="h-4 w-4 shrink-0 text-[var(--sidebar-foreground)] ml-2" />
          </button>

          <button
            onClick={() => setShowDiscordModal(true)}
            className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-3 transition-all duration-200 hover:bg-white/[0.06] hover:border-white/[0.1] w-full text-left"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-[var(--sidebar-foreground)] truncate">Join Discord</p>
              <p className="text-[10px] text-[var(--sidebar-foreground)] opacity-60 truncate mt-0.5">Connect with founders</p>
            </div>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 text-[var(--sidebar-foreground)] ml-2">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
            </svg>
          </button>
            </>
          )}
          {panelCompact && (
            <div className="flex flex-col items-stretch gap-1">
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setShowShareModal(true)}
                    className="flex h-9 w-full items-center justify-center rounded-lg text-[var(--sidebar-foreground)] transition-colors hover:bg-[var(--sidebar-accent)] hover:text-[var(--sidebar-primary)]"
                  >
                    <span className="inline-flex size-9 items-center justify-center">
                      <Gift className="h-4 w-4 shrink-0" />
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">{isPromoter ? "Affiliate stats" : "Share kloudboard"}</TooltipContent>
              </Tooltip>
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setShowDiscordModal(true)}
                    className="flex h-9 w-full items-center justify-center rounded-lg text-[var(--sidebar-foreground)] transition-colors hover:bg-[var(--sidebar-accent)] hover:text-[var(--sidebar-primary)]"
                  >
                    <span className="inline-flex size-9 items-center justify-center">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Join Discord</TooltipContent>
              </Tooltip>
            </div>
          )}
          </div>

          {/* Bottom row: Avatar + Give feedback */}
          <div className={cn("flex pt-1", panelCompact ? "w-full flex-col items-stretch gap-1" : "items-center gap-1")}>
            {/* Avatar / Account */}
            {!effectiveUserEmail && !user?.id ? (
              <div className={cn(panelCompact && "flex w-full justify-center")}>
                <Skeleton className="h-9 w-9 rounded-lg bg-[var(--sidebar-accent)] shrink-0" />
              </div>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    suppressHydrationWarning
                    className={cn(
                      "flex shrink-0 items-center justify-center rounded-lg hover:bg-[var(--sidebar-accent)] active:bg-[var(--sidebar-accent)] transition-colors",
                      panelCompact ? "h-9 w-full" : "h-9 w-9",
                    )}
                  >
                    <ProfileAvatarImage
                      src={sidebarAvatarUrl}
                      alt={sidebarProfileLabel}
                      fallbackText={sidebarProfileLabel}
                      size="sm"
                      className="h-7 w-7 min-h-7 min-w-7 text-[10px]"
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent variant="dark" align="start" side="top" className="w-56 mb-1">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium leading-none text-gray-100">{effectiveUserName || "Account"}</p>
                      <p className="text-xs leading-none text-[var(--text-quaternary)] truncate">
                        {effectiveUserEmail || user?.email || ""}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => router.push("/account")}
                    className="cursor-pointer"
                  >
                    <User className="h-4 w-4 mr-2 text-[var(--text-quaternary)]" />
                    <span>Account Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="cursor-pointer text-red-400"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Give feedback — takes remaining space */}
            <div className={cn("min-w-0", !panelCompact && "flex-1", panelCompact && "flex w-full justify-center")}>
              <FeedbackWidget sidebarMode={panelCompact ? "collapsed" : "expanded"} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!hasMounted) {
    return null;
  }

  return (
    <>
      {/* Mobile sidebar sheet (trigger is in PageNavbar) */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          forceMount
          className="p-0 w-[272px] mobile-sidebar-sheet overflow-hidden border-r-0 [&>button:first-child]:hidden"
          style={{ background: "hsl(var(--sidebar))" }}
        >
          <VisuallyHidden>
            <SheetTitle>Navigation Menu</SheetTitle>
          </VisuallyHidden>
          {renderSidebarPanel({ compact: false, forMobile: true })}
        </SheetContent>
      </Sheet>

      {/* Desktop sidebar — hidden below lg (mobile uses Sheet above) */}
      <aside
        className={cn(
          "hidden lg:flex flex-col h-full shrink-0 transition-all duration-300 ease-in-out",
          mode === "hidden" && "w-0 overflow-hidden opacity-0 pointer-events-none",
        )}
        style={
          mode === "hidden"
            ? undefined
            : mode === "mini"
              ? { width: SIDEBAR_RAIL_WIDTH }
              : { width: SIDEBAR_WIDTH }
        }
      >
        {renderSidebarPanel({ compact: compact })}
      </aside>

      {/* Global Search Modal */}
      <GlobalSearchModal open={searchOpen} onOpenChange={setSearchOpen} currentProjectId={currentProjectId} />

      {/* Share Modal */}
      <ShareModal open={showShareModal} onClose={() => setShowShareModal(false)} isPromoter={isPromoter} promoter={promoter} isEnrolling={isEnrolling} onEnroll={enroll} userEmail={userEmail} />

      {/* Discord Modal */}
      <DiscordModal open={showDiscordModal} onClose={() => setShowDiscordModal(false)} />

      {/* Quick-action modals triggered by right-click context menu on nav items */}
      {currentProjectId && <SidebarQuickActions currentProjectId={currentProjectId} />}
    </>
  );
}
