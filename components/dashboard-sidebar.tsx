"use client";

import { useState, useEffect, useCallback, useRef, type ComponentType } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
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
  User,
  ChevronDown,
  Plus,
  Check,
  CheckCircle,
  Home,
  Search,
  MessagesSquare,
  CalendarDays,
  FolderOpen,
  LineChart,
  SlidersHorizontal,
  MessageCircle,
  Sparkles,
  Workflow,
  Lock,
} from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import { cn } from "@/lib/utils";
import { getDisplayName, getUserInitials } from "@/lib/utils/user";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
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
import { Skeleton } from "@/components/ui/skeleton";
import { playChatSound, toBool, hasAnyChatSoundEnabled } from "@/lib/notifications/notification-helpers";
import { useAuth } from "@/contexts/auth-context";
import { GlobalSearchModal, useGlobalSearch } from "@/components/global-search-modal";
import { preloadDashboardView } from "@/components/dashboard/dashboard-tabs";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";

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
  projects?: Array<{ id: string; name: string; logo_url?: string | null }>;
  currentProjectId?: string;
  userEmail?: string;
  userName?: string;
  userAvatarUrl?: string;
}

const SIDEBAR_WIDTH = 240;

export function DashboardSidebar({
  projects = [],
  currentProjectId,
  userEmail,
  userName,
  userAvatarUrl,
}: DashboardSidebarProps) {
  const [hasMounted, setHasMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [chatCatchUpCount, setChatCatchUpCount] = useState(0);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [isMac, setIsMac] = useState(true);
  const { open: searchOpen, setOpen: setSearchOpen } = useGlobalSearch();
  const previousCatchUpCount = useRef<number | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [showBankConnected, setShowBankConnected] = useState(false);

  const pathname = usePathname();

  // Show "Bank Information Connected" at top when user has completed onboarding (persists across refresh)
  useEffect(() => {
    try {
      if (sessionStorage.getItem("sidebar_show_bank_connected") === "1") {
        setShowBankConnected(true);
      }
    } catch { }
  }, []);
  const router = useRouter();
  const supabase = createClient();
  const { user } = useAuth();
  const { can, loading: permissionsLoading, isOwner } = useProjectPermissions(currentProjectId ?? null);
  const { data: notificationPreferences } = useNotificationPreferences(userId);

  useEffect(() => {
    if (user?.user?.id) {
      setUserId(user.user.id);
    }
  }, [user]);

  useEffect(() => {
    setHasMounted(true);
  }, []);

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

  // Eagerly prefetch the most common dashboard routes once on mount in the background
  useEffect(() => {
    if (!hasMounted) return;
    // Prefetch key routes so first navigation feels instant
    const routesToPrefetch = [
      "/dashboard",
      "/dashboard/chat",
      "/dashboard/board",
      "/dashboard/calendar",
      "/dashboard/drive",
      "/dashboard/economy",
    ];
    routesToPrefetch.forEach((path) => {
      router.prefetch(path);
    });
  }, [hasMounted, router, currentProjectId]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const isActive = (path: string) => {
    if (path === "/dashboard") {
      return pathname === "/dashboard";
    }
    return pathname.startsWith(path);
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

  // Navigation items with optional permission key (no key = always visible, e.g. Search)
  // tabKey: used to preload dashboard view chunk on hover for faster tab switch
  type NavIcon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  const allNavItems: Array<
    | { divider: true }
    | { sectionLabel: string }
    | {
      icon: NavIcon;
      label: string;
      path?: string;
      action?: string;
      shortcut?: string;
      badge?: number;
      permissionKey?: PermissionKey;
      tabKey?: string;
    }
  > = [
      { icon: Home, label: "Dashboard", path: "/dashboard", permissionKey: "page_dashboard", tabKey: "" },
      { icon: Search, label: "Search", action: "search", shortcut: isMac ? "⌘K" : "Ctrl+K" },
      { divider: true },
      {
        icon: MessagesSquare,
        label: "Chat",
        path: "/dashboard/chat",
        badge: chatCatchUpCount > 0 ? chatCatchUpCount : undefined,
        permissionKey: "page_chat",
        tabKey: "chat",
      },
      { icon: BoardIcon, label: "Board", path: "/dashboard/board", permissionKey: "page_board", tabKey: "board" },
      { icon: CalendarDays, label: "Calendar", path: "/dashboard/calendar", permissionKey: "page_calendar", tabKey: "calendar" },
      {
        icon: FolderOpen,
        label: "Drive",
        path: "/dashboard/drive",
        permissionKey: "page_drive",
        tabKey: "drive",
      },
      { icon: LineChart, label: "Economy", path: "/dashboard/economy", permissionKey: "page_economy", tabKey: "economy" },
      { icon: SlidersHorizontal, label: "Settings", path: "/dashboard/settings", permissionKey: "page_settings", tabKey: "settings" },
      { sectionLabel: "Coming soon" },
      { icon: Sparkles, label: "AI Playground", action: "ai-coming-soon" as const },
      { icon: Workflow, label: "Automations", action: "ai-coming-soon" as const },

    ];

  const hasAccess = (item: (typeof allNavItems)[number]): boolean => {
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

  // Only show items the user has access to; hide disabled (no-access) items entirely
  const navItems = allNavItems.filter((item) => {
    if ("divider" in item || "sectionLabel" in item) return true;
    if (!("permissionKey" in item) || item.permissionKey == null) return true;
    if (!currentProjectId || permissionsLoading) return false;
    return hasAccess(item);
  });

  // Nav Item Component
  const NavItem = ({
    icon: Icon,
    label,
    path,
    badge,
    shortcut,
    tabKey,
    inactive = false,
  }: {
    icon: any;
    label: string;
    path: string;
    badge?: number;
    shortcut?: string;
    tabKey?: string;
    inactive?: boolean;
  }) => {
    const active = !inactive && isActive(path);

    if (inactive) {
      return (
        <div
          className={cn(
            "w-full flex items-center gap-2 h-10 px-3 rounded-lg text-[13px] text-muted-foreground/50 cursor-not-allowed select-none"
          )}
          aria-disabled
          title="You don't have access"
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
          <Icon size={18} strokeWidth={1.25} className="shrink-0 opacity-50" />
          <span className="flex-1 truncate">{label}</span>
          <Lock className="size-3.5 shrink-0 opacity-50" aria-hidden />
        </div>
      );
    }

    const prefetchRoute = () => {
      if (path) router.prefetch(path);
      if (tabKey !== undefined) preloadDashboardView(tabKey);
    };

    const isBoardPath = path === "/dashboard/board";

    return (
      <Link
        href={path}
        prefetch={!isBoardPath}
        onClick={() => setMobileOpen(false)}
        onMouseEnter={prefetchRoute}
        onFocus={prefetchRoute}
        className={cn(
          "w-full flex items-center gap-2 h-10 px-3 rounded-lg text-[13px] transition-all duration-150",
          active
            ? "bg-gray-200/80 text-foreground font-medium"
            : "text-muted-foreground hover:text-foreground hover:bg-[#ebebf0] active:bg-gray-200"
        )}
      >
        <Icon size={18} strokeWidth={1.25} className="shrink-0 opacity-70" />
        <span className="flex-1 truncate">{label}</span>
        {shortcut && (
          <span className="text-[11px] text-muted-foreground/60 font-medium">
            {shortcut}
          </span>
        )}
        {badge !== undefined && badge > 0 && (
          <span className="text-[11px] font-medium bg-primary text-primary-foreground rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
            {badge}
          </span>
        )}
      </Link>
    );
  };

  const SidebarContent = () => {
    return (
      <div
        className="flex flex-col h-full bg-[#f4f4f6] group/sidebar"
      >
        {/* Bank Information Connected — shown after onboarding redirect */}
        {showBankConnected && (
          <div className="mx-3 mt-2 mb-1 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 dark:border-green-900/50 dark:bg-green-950/30 px-3 py-2">
            <CheckCircle className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
            <span className="text-xs font-medium text-green-800 dark:text-green-200">
              Bank Information Connected
            </span>
          </div>
        )}
        {/* Project Selector */}
        <div className="px-3 pt-2 pb-1">
          {projects.length === 0 ? (
            <div className="w-full flex items-center gap-2.5 px-3 py-2.5">
              <Skeleton className="h-7 w-7 rounded-lg shrink-0 bg-gray-200/80" />
              <Skeleton className="h-4 flex-1 bg-gray-200/80" />
            </div>
          ) : (
            <DropdownMenu open={projectDropdownOpen} onOpenChange={setProjectDropdownOpen}>
              <DropdownMenuTrigger asChild>
                <button suppressHydrationWarning className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded hover:bg-[#ebebf0] active:bg-gray-200 transition-all duration-150 cursor-pointer group">
                  {currentProject?.logo_url ? (
                    <Avatar className="h-7 w-7 rounded-lg shrink-0">
                      <AvatarImage
                        src={currentProject.logo_url}
                        alt={currentProject.name}
                        className="object-contain"
                      />
                      <AvatarFallback className="rounded-lg bg-gray-200 text-gray-600 text-xs font-semibold">
                        {getInitials(currentProject.name)}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <Avatar className="h-7 w-7 rounded-lg shrink-0">
                      <AvatarImage
                        src="/logo.png"
                        alt={currentProject?.name || "Kloudboard"}
                        className="object-contain"
                      />
                      <AvatarFallback className="rounded-lg bg-gray-200 text-gray-600 text-xs font-semibold">
                        {currentProject ? getInitials(currentProject.name) : "?"}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <span className="flex-1 text-left text-sm font-semibold truncate group-hover:text-gray-900 transition-colors">
                    {currentProject?.name || "Select Workspace"}
                  </span>
                  <ChevronDown size={16} className="text-muted-foreground shrink-0 group-hover:text-gray-600 transition-colors" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={0} className="w-56 p-1.5">
                {projects.map((project) => {
                  const isSelected = project.id === currentProjectId;
                  return (
                    <DropdownMenuItem
                      key={project.id}
                      onClick={() => handleProjectChange(project.id)}
                      className={cn(
                        "cursor-pointer justify-between h-9 px-2.5 rounded-md",
                        isSelected && "bg-accent"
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
                            <AvatarFallback className="rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold">
                              {getInitials(project.name)}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <Avatar className="h-6 w-6 rounded-md shrink-0">
                            <AvatarImage
                              src="/logo.png"
                              alt={project.name}
                              className="object-contain"
                            />
                            <AvatarFallback className="rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold">
                              {getInitials(project.name)}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <span className="truncate text-sm">{project.name}</span>
                      </div>
                      {isSelected && (
                        <Check className="h-4 w-4 text-foreground shrink-0" />
                      )}
                    </DropdownMenuItem>
                  );
                })}
                {isOwner && (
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

        {/* Main Navigation */}
        <div className="flex-1 overflow-y-auto px-3 pt-1 pb-4">
          <div className="space-y-0.5">
            {navItems.map((item, index) => {
              if ('divider' in item) {
                return <div key={`divider-${index}`} className="h-3" />;
              }
              if ('sectionLabel' in item) {
                return (
                  <div key={`section-${index}`} className="pt-2 pb-1 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                    {item.sectionLabel}
                  </div>
                );
              }
              if ('action' in item && item.action === 'search') {
                return (
                  <button
                    key="search"
                    onClick={() => setSearchOpen(true)}
                    className="w-full flex items-center gap-2 h-10 px-3 rounded-lg text-[13px] transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-[#ebebf0] active:bg-gray-200"
                  >
                    <Search size={18} strokeWidth={1.25} className="shrink-0 opacity-70" />
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {item.shortcut && (
                      <span className="text-[13px] text-muted-foreground transition-opacity duration-200 opacity-0 group-hover/sidebar:opacity-100">
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                );
              }
              if ('action' in item && item.action === 'ai-coming-soon') {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="w-full flex items-center gap-2 h-10 px-3 rounded-lg text-[13px] text-muted-foreground/60 cursor-default"
                    title="Coming soon"
                  >
                    <Icon size={18} strokeWidth={1.25} className="shrink-0 opacity-50" />
                    <span className="flex-1 truncate">{item.label}</span>
                    <span className="shrink-0 text-[10px] font-semibold text-[#2563EB] bg-[#2563EB]/10 px-2 py-0.5 rounded-md">
                      Soon
                    </span>
                  </div>
                );
              }
              const hasPermissionKey = "permissionKey" in item && item.permissionKey != null;
              const inactive = Boolean(
                hasPermissionKey &&
                (!currentProjectId || permissionsLoading || !hasAccess(item))
              );
              // Show "My Earnings" instead of "Economy" for wallet-only users
              let navLabel = item.label;
              if ("permissionKey" in item && item.permissionKey === "page_economy" && !can("page_economy") && can("page_wallet")) {
                navLabel = "My Earnings";
              }
              return (
                <NavItem
                  key={item.path}
                  icon={item.icon}
                  label={navLabel}
                  path={item.path!}
                  badge={item.badge}
                  shortcut={item.shortcut}
                  tabKey={"tabKey" in item ? item.tabKey : undefined}
                  inactive={inactive}
                />
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 space-y-2">
          {/* Quick links */}
          <Popover open={feedbackOpen} onOpenChange={setFeedbackOpen}>
            <PopoverTrigger asChild>
              <button suppressHydrationWarning className="w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-[13px] transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-[#ebebf0] active:bg-gray-200">
                <MessageCircle size={16} strokeWidth={1.5} className="shrink-0 opacity-60" />
                <span className="flex-1 text-left">Give us Feedback</span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-[300px] p-0 rounded-xl shadow-lg border border-gray-200">
              <FeedbackForm onClose={() => setFeedbackOpen(false)} />
            </PopoverContent>
          </Popover>

          <a
            href="https://discord.gg/XZh4aYH4D7"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-[13px] transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-[#ebebf0] active:bg-gray-200"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 opacity-60">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
            </svg>
            <span className="flex-1 text-left">Join Discord Community</span>
          </a>

          {/* User Profile */}
          {!userEmail ? (
            <div className="w-full flex items-center gap-2.5 px-2 py-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 min-w-0 space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button suppressHydrationWarning className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-[#ebebf0] active:bg-gray-200 transition-colors">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={userAvatarUrl || undefined} />
                    <AvatarFallback className="text-xs bg-primary text-primary-foreground font-medium">
                      {getUserInitials(userName || userEmail)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-sm font-medium truncate">
                      {userName || userEmail?.split("@")[0]}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {userEmail}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-56 mb-1">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{userName || "Account"}</p>
                    <p className="text-xs leading-none text-muted-foreground truncate">
                      {userEmail}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => router.push("/dashboard/account")}
                  className="cursor-pointer"
                >
                  <User className="h-4 w-4 mr-2 text-muted-foreground" />
                  <span>Account Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    );
  };

  if (!hasMounted) {
    return null;
  }

  return (
    <>
      {/* Mobile Menu Button */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            forceMount
            className="p-0 w-[240px] mobile-sidebar-sheet overflow-hidden"
          >
            <VisuallyHidden>
              <SheetTitle>Navigation Menu</SheetTitle>
            </VisuallyHidden>
            <SidebarContent />
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex flex-col h-full shrink-0"
        style={{ width: `${SIDEBAR_WIDTH}px` }}
      >
        <SidebarContent />
      </aside>

      {/* Global Search Modal */}
      <GlobalSearchModal open={searchOpen} onOpenChange={setSearchOpen} currentProjectId={currentProjectId} />
    </>
  );
}
