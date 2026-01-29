"use client";

import { useState, useEffect, useCallback, useRef } from "react";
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
  LayoutDashboard,
  SlidersHorizontal,
  MessageSquare,
  Trello,
  Wallet,
  BarChart3,
  Menu,
  Calendar,
  HardDrive,
  LogOut,
  ChevronUp,
  ChevronRight,
  ChevronDown,
  User,
  Sidebar as SidebarIcon,
  FileText,
  TrendingUp,
  TrendingDown,
  Send,
  CreditCard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ChannelSelector } from "@/components/channel-selector";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { createClient } from "@/lib/supabase/client";
import { normalCall, tokenCall } from "@/lib/axios";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FeedbackWidget } from "@/components/feedback-widget";
import { AvatarImage } from "@/components/ui/avatar-image";
import { playChatSound, shouldPlayInboxSound } from "@/lib/notifications/notification-helpers";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { ProjectSettingsDialog } from "@/components/board/project-settings-dialog";
import { useAuth } from "@/contexts/auth-context";

interface DashboardSidebarProps {
  projects?: Array<{ id: string; name: string; logo_url?: string | null }>;
  currentProjectId?: string;
  userEmail?: string;
}

const ICON_COL_WIDTH = "w-6";
const SIDEBAR_PADDING_X = "px-[7px]";

export function DashboardSidebar({
  projects = [],
  currentProjectId,
  userEmail,
}: DashboardSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarMode = "expanded";
  const [isHovered, setIsHovered] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string | null>(null);
  const [chatCatchUpCount, setChatCatchUpCount] = useState(0);
  const [notificationPreferences, setNotificationPreferences] =
    useState<NotificationPreferences | null>(null);
  const notificationPreferencesRef = useRef<NotificationPreferences | null>(null);
  const previousCatchUpCount = useRef<number | null>(null);
  
  // Keep ref in sync with state
  useEffect(() => {
    notificationPreferencesRef.current = notificationPreferences;
  }, [notificationPreferences]);
  const [userId, setUserId] = useState<string | null>(null);
  const [settingsDialogOpen, setSettingsDialogOpen] = useState(false);

  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(["content"]),
  );
  const [animatedSections, setAnimatedSections] = useState<Set<string>>(
    new Set(["content"]),
  );
  const [animationComplete, setAnimationComplete] = useState<Set<string>>(
    new Set(["content"]),
  );
  const [closingSections, setClosingSections] = useState<Set<string>>(
    new Set(),
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const economyRef = useRef<HTMLDivElement>(null);
  const userDropdownTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastUserDropdownState = useRef<boolean | null>(null);
  const isProcessingUserDropdown = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      const dialogContent = document.querySelector('[data-radix-dialog-content].mobile-sidebar-sheet') as HTMLElement;
      if (!dialogContent) return;

      if (mobileOpen) {
        dialogContent.classList.remove('mobile-sidebar-closing');
        dialogContent.classList.add('mobile-sidebar-opening');
      } else {
        dialogContent.classList.remove('mobile-sidebar-opening');
        dialogContent.classList.add('mobile-sidebar-closing');
      }
    }, 10);

    return () => clearTimeout(timer);
  }, [mobileOpen]);

  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const {
    permissions,
    can,
    loading: permissionsLoading,
  } = useProjectPermissions(currentProjectId || "");

  const { user } = useAuth();

  useEffect(() => {
    async function fetchUserProfile() {
      if (user?.user?.id) {
        setUserId(user.user.id);
        const { data: userData } = await supabase
          .from("users")
          .select("avatar_url, full_name")
          .eq("id", user.user.id)
          .single();

        if (userData) {
          setAvatarUrl(userData.avatar_url);
          setFullName(userData.full_name);
        }
      }
    }
    fetchUserProfile();
  }, [supabase]);

  useEffect(() => {
    if (!userId) return;

    const loadPreferences = async () => {
      try {
        const response = await tokenCall.get("/notifications/preferences");

        if (response.status === 200 && response.data) {
          setNotificationPreferences(
            response.data.preferences || response.data,
          );
        } else {
          setNotificationPreferences(null);
        }
      } catch (error: any) {
        setNotificationPreferences(null);
      }
    };
    loadPreferences();
  }, [userId, supabase]);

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
          newCount > previousCatchUpCount.current
        ) {
          // Fetch the most recent unread item to determine its type
          const { data: recentItems } = await supabase
            .from("chat_inbox")
            .select("type")
            .eq("user_id", userId)
            .eq("project_id", currentProjectId)
            .eq("read", false)
            .order("created_at", { ascending: false })
            .limit(1);

          const prefs = notificationPreferencesRef.current;
          
          if (recentItems && recentItems.length > 0) {
            const itemType = recentItems[0].type as "dm" | "mention" | "thread_reply" | "starred_channel" | "message";
            
            // Check if sound should play based on item type and preferences
            if (shouldPlayInboxSound(itemType, prefs)) {
              console.log("🔊 Playing catch-up notification sound for type:", itemType);
              playChatSound(prefs);
            } else {
              console.log("🔇 Sound skipped for catch-up notification type:", itemType);
            }
          } else {
            // Fallback: play sound if we can't determine type (respects audio_enabled)
            console.log("🔊 Playing catch-up notification sound (type unknown)");
            playChatSound(prefs);
          }
        }

        previousCatchUpCount.current = newCount;
        setChatCatchUpCount(newCount);
      }
    } catch (error) {
      console.error("Error fetching catch-up count:", error);
    }
  }, [currentProjectId, userId, supabase]);



  useEffect(() => {
    if (!currentProjectId || !userId) return;

    fetchCatchUpCount();

    const channel = supabase
      .channel(`sidebar_catchup_${currentProjectId}_${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        async (payload) => {
          const newItem = payload.new as any;
          
          // Check if this is for the current project
          if (newItem.project_id === currentProjectId && !newItem.read) {
            const itemType = newItem.type as "dm" | "mention" | "thread_reply" | "starred_channel" | "message";
            const prefs = notificationPreferencesRef.current;
            
            // Play sound immediately when new catch-up notification is added
            if (shouldPlayInboxSound(itemType, prefs)) {
              console.log("🔊 Playing catch-up notification sound for new item type:", itemType);
              playChatSound(prefs);
            }
          }
          
          // Update count
          fetchCatchUpCount();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          // Update count when items are marked as read
          fetchCatchUpCount();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentProjectId, userId, supabase]);

  useEffect(() => {
    return () => {
      if (userDropdownTimeoutRef.current) {
        clearTimeout(userDropdownTimeoutRef.current);
      }
      lastUserDropdownState.current = null;
    };
  }, []);

  const isCollapsed = sidebarMode !== "expanded";
  const isVisuallyExpanded =
    sidebarMode === "expanded" || (sidebarMode === "expandable" && isHovered);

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

  const navigate = (path: string) => {
    router.push(path);
    setMobileOpen(false);
  };

  const handleUserDropdownChange = useCallback((open: boolean) => {
    if (isProcessingUserDropdown.current) {
      return;
    }

    if (lastUserDropdownState.current === open) {
      return;
    }

    isProcessingUserDropdown.current = true;

    if (userDropdownTimeoutRef.current) {
      clearTimeout(userDropdownTimeoutRef.current);
      userDropdownTimeoutRef.current = null;
    }

    if (open) {
      lastUserDropdownState.current = true;
      if (!userDropdownOpen) {
        setUserDropdownOpen(true);
      }
      setTimeout(() => {
        isProcessingUserDropdown.current = false;
      }, 0);
    } else {
      if (!userDropdownOpen) {
        lastUserDropdownState.current = false;
        isProcessingUserDropdown.current = false;
        return;
      }
      lastUserDropdownState.current = false;
      setUserDropdownOpen(false);
      isProcessingUserDropdown.current = false;
    }
  }, [userDropdownOpen]);

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(section)) {
        setClosingSections((prevClosing) => {
          const newClosing = new Set(prevClosing);
          newClosing.add(section);
          return newClosing;
        });
        setTimeout(() => {
          newSet.delete(section);
          setExpandedSections(new Set(newSet));
          setClosingSections((prevClosing) => {
            const newClosing = new Set(prevClosing);
            newClosing.delete(section);
            return newClosing;
          });
          setAnimationComplete((prev) => {
            const newSet = new Set(prev);
            newSet.delete(section);
            return newSet;
          });
          setAnimatedSections((prev) => {
            const newSet = new Set(prev);
            newSet.delete(section);
            return newSet;
          });
        }, 300);
      } else {
        setClosingSections((prevClosing) => {
          const newClosing = new Set(prevClosing);
          newClosing.delete(section);
          return newClosing;
        });
        newSet.add(section);
        if (!animatedSections.has(section)) {
          setAnimatedSections((prevAnimated) => {
            const newAnimated = new Set(prevAnimated);
            newAnimated.add(section);
            return newAnimated;
          });
          setTimeout(() => {
            setAnimationComplete((prev) => {
              const newSet = new Set(prev);
              newSet.add(section);
              return newSet;
            });
          }, 600);
        }
      }
      return newSet;
    });
  };

  const SidebarRow = ({
    children,
    className,
    onClick,
    title,
    as = "button",
  }: {
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
    title?: string;
    as?: "button" | "div";
  }) => {
    const Comp: any = as;

    return (
      <Comp
        type={as === "button" ? "button" : undefined}
        onClick={onClick}
        title={isVisuallyExpanded ? undefined : title}
        className={cn(
          "w-full flex items-center rounded-md text-[13px] font-medium transition-colors cursor-pointer overflow-hidden",
          SIDEBAR_PADDING_X,
          className,
        )}
      >
        {children}
      </Comp>
    );
  };

  const IconSlot = ({ children }: { children: React.ReactNode }) => (
    <div
      className={cn(
        ICON_COL_WIDTH,
        "flex items-center justify-center shrink-0 pointer-events-none",
      )}
    >
      {children}
    </div>
  );

  const NavItem = ({
    icon: Icon,
    label,
    path,
    badge,
    hasChildren = false,
    isExpanded = false,
    onToggle,
    isChild = false,
    isParent,
  }: {
    icon: any;
    label: string;
    path?: string;
    badge?: string;
    hasChildren?: boolean;
    isExpanded?: boolean;
    onToggle?: () => void;
    isChild?: boolean;
    isParent?: boolean;
  }) => {
    const active = path ? isActive(path) : false;

    const handleClick = () => {
      if (hasChildren && onToggle) {
        onToggle();
      } else if (path) {
        navigate(path);
      }
    };

    const linkClasses = cn(
      `w-full flex items-center h-8 ${SIDEBAR_PADDING_X} rounded-[5px] transition-colors cursor-pointer text-left relative group`,
      isChild && "h-7 rounded-[5px]",
      active
        ? "bg-[#e8e8e8] text-[#2e2e30] font-medium rounded-[5px]"
        : "text-[#2e2e30] hover:bg-[#eeeeee] hover:rounded-[5px] active:bg-[#e8e8e8] active:rounded-[5px] hover:text-[#2e2e30]",
    );

    if (path && !hasChildren) {
      return (
        <Link
          href={path}
          className={linkClasses}
          onClick={() => setMobileOpen(false)}
        >
          {isParent ? (<></>) : (
            <Icon
              size={isChild ? 16 : 18}
              strokeWidth={1.5}
              className={cn(
                "mr-3 shrink-0",
                active ? "text-gray-900" : "text-gray-500 group-hover:text-[#000736] hover:text-[#000736]",
              )}
            />
          )}
          <span
            className={cn(
              "truncate",
              isChild ? "text-[13px]" : "text-[13px] font-medium",
            )}
          >
            {label}
          </span>
          {badge && (
            <span
              className={cn(
                "ml-auto text-[10px] font-medium rounded-full min-w-4 h-4 px-1.5 flex items-center justify-center",
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-gray-200 text-gray-600",
              )}
            >
              {badge}
            </span>
          )}
        </Link>
      );
    }

    return (
      <button onClick={handleClick} className={linkClasses}>
        {isParent ? (<></>) : (
          <Icon
            size={isChild ? 16 : 18}
            strokeWidth={1.5}
            className={cn(
              "mr-3 shrink-0",
              active ? "text-[#2e2e30]" : "text-[#2e2e30] group-hover:text-[#2e2e30] hover:text-[#2e2e30]",
            )}
          />
        )}
        <span
          className={cn(
            "truncate",
            isChild ? "text-[13px]" : "text-[13px] font-medium",
          )}
        >
          {label}
        </span>

        {hasChildren && (
          isExpanded ? (
            <ChevronDown
              className="ml-auto w-4 h-4 text-gray-400 shrink-0"
            />
          ) : (
            <ChevronRight
              className="ml-auto w-4 h-4 text-gray-400 shrink-0"
            />
          )
        )}

        {badge && !hasChildren && (
          <span
            className={cn(
              "ml-auto text-[10px] font-medium rounded-full min-w-4 h-4 px-1.5 flex items-center justify-center",
              active
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-gray-200 text-gray-600",
            )}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  const SidebarContent = ({
    forceExpanded = false,
  }: {
    forceExpanded?: boolean;
  }) => {
    const showExpanded = forceExpanded || isVisuallyExpanded;
    const effectiveSidebarMode = forceExpanded ? "expanded" : sidebarMode;

    return (
      <>
        <div className="flex-1 flex flex-col pt-0 overflow-y-auto overflow-x-hidden">
          <div className={cn("mb-[1px] relative z-10 pointer-events-auto", SIDEBAR_PADDING_X, "-ml-[4px]")}>
            <ChannelSelector
              projects={projects}
              currentProjectId={currentProjectId}
              sidebarMode={forceExpanded ? "expanded" : sidebarMode}
              isVisuallyExpanded={forceExpanded || isVisuallyExpanded}
              onOpenSettings={() => setSettingsDialogOpen(true)}
            />
          </div>

          <nav className={cn("space-y-0.5", SIDEBAR_PADDING_X)}>
            <div
              className={cn(
                "mb-[15px]",
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_dashboard") &&
                "hidden",
              )}
            >
              <NavItem icon={LayoutDashboard} label="Home" path="/dashboard" />
            </div>

            <div
              className={cn(
                "mb-[15px]",
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_board") &&
                "hidden",
              )}
            >
              <NavItem
                icon={Trello}
                label="Content"
                hasChildren={true}
                isExpanded={expandedSections.has("content")}
                onToggle={() => toggleSection("content")}
                isParent={true}
              />
              {(expandedSections.has("content") || closingSections.has("content")) && (
                <div
                  ref={contentRef}
                  className={cn(
                    "space-y-1 mt-1",
                    closingSections.has("content") && "sidebar-expandable-content-closing",
                    !closingSections.has("content") && animatedSections.has("content") && !animationComplete.has("content") && "sidebar-expandable-content",
                    !closingSections.has("content") && animationComplete.has("content") && "sidebar-animation-complete"
                  )}
                >
                  <NavItem
                    icon={Calendar}
                    label="Calendar"
                    path="/dashboard/calendar"
                    isChild
                  />
                  <NavItem
                    icon={FileText}
                    label="Board"
                    path="/dashboard/board"
                    isChild
                  />
                  <NavItem
                    icon={HardDrive}
                    label="Assets"
                    path={
                      currentProjectId
                        ? `/dashboard/projects/${currentProjectId}/drive`
                        : "/dashboard/drive"
                    }
                    isChild
                  />
                </div>
              )}
            </div>

            <div
              className={cn(
                "mb-[15px]",
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_economy") &&
                !can("economy_view_wallet") &&
                "hidden",
              )}
            >
              <NavItem
                icon={Wallet}
                label="Economy"
                hasChildren={true}
                isExpanded={expandedSections.has("economy")}
                onToggle={() => toggleSection("economy")}
                isParent={true}
              />
              {(expandedSections.has("economy") || closingSections.has("economy")) && (
                <div
                  ref={economyRef}
                  className={cn(
                    "space-y-1 mt-1",
                    closingSections.has("economy") && "sidebar-expandable-content-closing",
                    !closingSections.has("economy") && animatedSections.has("economy") && !animationComplete.has("economy") && "sidebar-expandable-content",
                    !closingSections.has("economy") && animationComplete.has("economy") && "sidebar-animation-complete"
                  )}
                >
                  <NavItem
                    icon={BarChart3}
                    label="Overview"
                    path="/dashboard/economy"
                    isChild
                  />
                  <NavItem
                    icon={TrendingUp}
                    label="Income"
                    path="/dashboard/income"
                    isChild
                  />
                  <NavItem
                    icon={TrendingDown}
                    label="Expenses"
                    path="/dashboard/expenses"
                    isChild
                  />
                  <NavItem
                    icon={Send}
                    label="Payouts"
                    path="/dashboard/economy/payouts"
                    isChild
                  />
                  <NavItem
                    icon={CreditCard}
                    label="My Wallet"
                    path="/dashboard/economy/wallet"
                    isChild
                  />
                </div>
              )}
            </div>

            <div
              className={cn(
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_chat") &&
                "hidden",
              )}
            >
              <NavItem
                icon={MessageSquare}
                label="Chat"
                path="/dashboard/chat"
                badge={
                  chatCatchUpCount > 0 ? String(chatCatchUpCount) : undefined
                }
              />
            </div>

            <div
              className={cn(
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_settings") &&
                "hidden",
              )}
            >
              <NavItem icon={User} label="Team" path="/dashboard/team" />
            </div>

            <div
              className={cn(
                currentProjectId &&
                !permissionsLoading &&
                permissions &&
                !can("page_settings") &&
                "hidden",
              )}
            >
              <NavItem
                icon={SlidersHorizontal}
                label="Settings"
                path="/dashboard/settings"
              />
            </div>
          </nav>
        </div>

        <div className="mt-auto pb-4 space-y-2">
          <div className={cn(SIDEBAR_PADDING_X, "relative")}>
            <FeedbackWidget sidebarMode={sidebarMode} />
          </div>

          <div
            className={cn(
              SIDEBAR_PADDING_X,
              "relative z-10 pointer-events-auto",
            )}
          >
            <DropdownMenu
              modal={false}
              open={userDropdownOpen}
              onOpenChange={handleUserDropdownChange}
            >
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title={
                    isVisuallyExpanded ? undefined : userEmail || "Account"
                  }
                  className={cn(
                    "w-full flex items-center rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer overflow-hidden pointer-events-auto",
                    `hover:bg-[#eeeeee] active:bg-[#e8e8e8] py-2.5 ${SIDEBAR_PADDING_X} mb-1`,
                  )}
                >
                  <div className="w-6 flex items-center justify-center shrink-0">
                    <AvatarImage
                      src={avatarUrl}
                      alt={fullName || userEmail || "User"}
                      fallbackText={fullName || userEmail}
                      size="sm"
                    />
                  </div>

                  <div
                    className={cn(
                      "flex-1 text-left min-w-0 ml-3 transition-all duration-200",
                      sidebarMode === "expanded"
                        ? "opacity-100 w-auto"
                        : "opacity-0 w-0 group-hover/sidebar:w-auto group-hover/sidebar:opacity-100",
                    )}
                  >
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {fullName || userEmail?.split("@")[0] || "User"}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {userEmail}
                    </p>
                  </div>

                  <ChevronUp
                    className={cn(
                      "h-4 w-4 text-muted-foreground shrink-0 transition-all duration-200",
                      sidebarMode === "expanded"
                        ? "opacity-100 ml-auto"
                        : "opacity-0 w-0 group-hover/sidebar:opacity-100 group-hover/sidebar:ml-auto",
                    )}
                  />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                side="top"
                className="w-56 mb-2 dropdown-slide-content"
              >
                <DropdownMenuItem
                  onClick={() => router.push("/dashboard/account")}
                  className="cursor-pointer"
                >
                  <User className="h-4 w-4 mr-2" />
                  Account settings
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </>
    );
  };

  return (
    <>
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
            className="p-0 bg-[#dedede] w-[250px] mobile-sidebar-sheet overflow-hidden rounded-[3px]"
          >
            <VisuallyHidden>
              <SheetTitle>Navigation Menu</SheetTitle>
            </VisuallyHidden>
            <div className="flex flex-col h-full bg-[#F8F9FC]">
              <SidebarContent forceExpanded={true} />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <aside
        className="hidden lg:flex flex-col h-full bg-[#f2f2f2] z-40 shrink-0"
        style={{ width: "250px" }}
      >
        <SidebarContent />
      </aside>

      {currentProjectId && (
        <ProjectSettingsDialog
          open={settingsDialogOpen}
          onOpenChange={setSettingsDialogOpen}
          projectId={currentProjectId}
          currentName={
            projects.find((p) => p.id === currentProjectId)?.name || ""
          }
          currentLogoUrl={
            projects.find((p) => p.id === currentProjectId)?.logo_url
          }
          onSuccess={() => router.refresh()}
        />
      )}
    </>
  );
}
