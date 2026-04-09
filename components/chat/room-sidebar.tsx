"use client";

import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChannelCategory, ChatChannelWithMembers } from "@/lib/types/chat.types";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import {
  loadSidebarChannelOrder,
  saveSidebarChannelOrder,
  orderChannelsBySavedIds,
  orderTeamMembersBySavedUserIds,
  type SidebarChannelOrder,
} from "@/lib/chat/channel-sidebar-order";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, Hash, Search, Users, Inbox, Star, Clock, Globe, Circle, Mail, Briefcase, Loader2, MessageSquare, ChevronRight, ChevronDown, FolderPlus, Trash2, X, Settings, Shield, StarOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChannelInfoModal } from "./channel-info-modal";

function categoryCollapseStorageKey(userId: string, projectId: string) {
  return `chat_category_collapsed_v1:${userId}:${projectId}`;
}

function loadCategoryCollapsed(
  userId: string,
  projectId: string
): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(
      categoryCollapseStorageKey(userId, projectId)
    );
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== "object") return {};
    const o = p as Record<string, unknown>;
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "boolean") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function saveCategoryCollapsed(
  userId: string,
  projectId: string,
  map: Record<string, boolean>
) {
  try {
    localStorage.setItem(
      categoryCollapseStorageKey(userId, projectId),
      JSON.stringify(map)
    );
  } catch {
    /* ignore */
  }
}

/** Persists alongside real category ids in `categoryCollapsed` / localStorage. */
const SIDEBAR_NO_CATEGORY_COLLAPSE_KEY = "__no_category__";

/** Same glyph, size, stroke, and tint for “Messages” search header and hit rows. */
function MessagesSearchGlyph({ className }: { className?: string }) {
  return (
    <MessageSquare
      className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground/40", className)}
      strokeWidth={2}
      aria-hidden
    />
  );
}

export type ChannelSidebarReorderItem = {
  channel_id: string;
  category_id: string | null;
  sidebar_position: number;
};

type ReorderChannelItem = ChannelSidebarReorderItem;

function buildChannelReorderPayload(
  sortedCats: ChannelCategory[],
  unc: ChatChannelWithMembers[],
  byCat: Map<string, ChatChannelWithMembers[]>
): ReorderChannelItem[] {
  const items: ReorderChannelItem[] = [];
  for (const cat of sortedCats) {
    const list = byCat.get(cat.id) || [];
    list.forEach((ch, i) => {
      items.push({
        channel_id: ch.id,
        category_id: cat.id,
        sidebar_position: i,
      });
    });
  }
  unc.forEach((ch, i) => {
    items.push({
      channel_id: ch.id,
      category_id: null,
      sidebar_position: i,
    });
  });
  return items;
}

/** Multiple SortableContexts need pointer-friendly collision; closestCenter often misses cross-list drops. */
const mainChannelsCollisionDetection: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  if (within.length > 0) return within;
  return closestCorners(args);
};

function findChannelBucketKey(
  channelId: string,
  sortedCats: ChannelCategory[],
  byCat: Map<string, ChatChannelWithMembers[]>,
  unc: ChatChannelWithMembers[]
): string | null | undefined {
  for (const c of sortedCats) {
    if (byCat.get(c.id)?.some((ch) => ch.id === channelId)) return c.id;
  }
  if (unc.some((ch) => ch.id === channelId)) return null;
  return undefined;
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, DayAvailability>;
}

interface MessageSearchResult {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface RoomSidebarProps {
  projectId: string;
  channels: ChatChannelWithMembers[];
  channelCategories?: ChannelCategory[];
  isOwner?: boolean;
  onChannelsRefresh?: () => void;
  /** Apply reorder/move to parent state immediately (before API completes). */
  onSidebarReorderOptimistic?: (items: ChannelSidebarReorderItem[]) => void;
  selectedChannelId: string | null;
  onChannelSelect: (channelId: string, messageId?: string) => void;
  onCreateChannel: () => void;
  onStartDM: () => void;
  onCreateDM?: (userId: string) => void;
  onOpenInbox: () => void;
  userId: string;
  teamMembers: TeamMember[];
  loading?: boolean;
  unreadInboxCount?: number;
  isInboxOpen?: boolean;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  can?: (permission: string) => boolean;
  dmAccessMode?: "none" | "all" | "specific";
  dmAllowedMemberIds?: string[];
}

export function RoomSidebar({
  projectId,
  channels,
  channelCategories = [],
  isOwner = false,
  onChannelsRefresh = () => {},
  onSidebarReorderOptimistic,
  selectedChannelId,
  onChannelSelect,
  onCreateChannel,
  onStartDM,
  onCreateDM,
  onOpenInbox,
  userId,
  teamMembers,
  loading = false,
  unreadInboxCount = 0,
  isInboxOpen = false,
  isOnline = () => false,
  getUserPresence = () => undefined,
  can = () => true,
  dmAccessMode = "all",
  dmAllowedMemberIds = [],
}: RoomSidebarProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MessageSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [sidebarOrder, setSidebarOrder] = useState<SidebarChannelOrder | null>(null);
  const [categoryCollapsed, setCategoryCollapsed] = useState<Record<string, boolean>>({});
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [createCategoryLoading, setCreateCategoryLoading] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<ChannelCategory | null>(null);
  const [deleteCategoryLoading, setDeleteCategoryLoading] = useState(false);
  /** Renders channel under DragOverlay so cross-category drags are not clipped by scroll overflow. */
  const [mainChannelsDragId, setMainChannelsDragId] = useState<string | null>(null);
  // Context menu state
  const [contextMenuChannel, setContextMenuChannel] = useState<ChatChannelWithMembers | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  // Channel info modal (opened from context menu)
  const [infoModalChannel, setInfoModalChannel] = useState<ChatChannelWithMembers | null>(null);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [infoModalTab, setInfoModalTab] = useState<"about" | "members" | "permissions">("about");
  // Channel delete confirmation
  const [channelToDelete, setChannelToDelete] = useState<ChatChannelWithMembers | null>(null);
  const [deleteChannelLoading, setDeleteChannelLoading] = useState(false);
  const supabaseRef = useRef(createClient());
  const orderSnapshotRef = useRef({
    starredIds: [] as string[],
    mainIds: [] as string[],
    dmMemberIds: [] as string[],
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  useEffect(() => {
    setSidebarOrder(loadSidebarChannelOrder(userId, projectId));
  }, [userId, projectId]);

  useEffect(() => {
    setCategoryCollapsed(loadCategoryCollapsed(userId, projectId));
  }, [userId, projectId]);

  const sortedCategories = useMemo(
    () => [...channelCategories].sort((a, b) => a.position - b.position),
    [channelCategories]
  );

  // Debounced message search
  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const channelIds = channels.map(c => c.id);
    if (channelIds.length === 0) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabaseRef.current
          .from("channel_messages")
          .select("id, channel_id, user_id, content, created_at")
          .ilike("content", `%${query}%`)
          .eq("is_deleted", false)
          .is("parent_id", null)
          .in("channel_id", channelIds)
          .order("created_at", { ascending: false })
          .limit(20);

        if (error) throw error;
        setSearchResults(data || []);
      } catch (err) {
        console.error("Message search error:", err);
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, channels]);

  const isSearching = searchQuery.trim().length > 0;

  const filteredChannels = channels.filter(channel => {
    if (!isSearching) return true;
    const channelName = channel.type === 'dm'
      ? getDMChannelName(channel, userId, teamMembers)
      : channel.name || '';
    return channelName.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const generalChannels = filteredChannels.filter(c => c.type === 'general');
  const regularChannels = filteredChannels.filter(c => c.type === 'channel');
  const dmChannels = filteredChannels.filter(c => c.type === 'dm');

  const starredChannels = filteredChannels.filter(c => {
    if (c.type === 'dm') return false;
    const membership = c.members?.find((m: any) => m.user_id === userId);
    return membership?.is_starred === true;
  });

  const unstarredGeneralChannels = generalChannels.filter(c => !starredChannels.some(s => s.id === c.id));
  const unstarredRegularChannels = regularChannels.filter(c => !starredChannels.some(s => s.id === c.id));

  const starredChannelsOrdered = useMemo(
    () => orderChannelsBySavedIds(starredChannels, sidebarOrder?.starred),
    [starredChannels, sidebarOrder?.starred]
  );

  const mainChannelsOrdered = useMemo(() => {
    return [...unstarredGeneralChannels, ...unstarredRegularChannels];
  }, [unstarredGeneralChannels, unstarredRegularChannels]);

  const { uncategorizedChannels, channelsByCategoryId } = useMemo(() => {
    const byCat = new Map<string, ChatChannelWithMembers[]>();
    sortedCategories.forEach((c) => byCat.set(c.id, []));
    const unc: ChatChannelWithMembers[] = [];
    for (const ch of mainChannelsOrdered) {
      if (ch.category_id && byCat.has(ch.category_id)) {
        byCat.get(ch.category_id)!.push(ch);
      } else {
        unc.push(ch);
      }
    }
    return {
      uncategorizedChannels: unc,
      channelsByCategoryId: byCat,
    };
  }, [mainChannelsOrdered, sortedCategories]);

  const otherMembers = teamMembers.filter(m => m.user_id !== userId);

  const visibleDmMembers = useMemo(() => {
    if (dmAccessMode === "specific") {
      return otherMembers.filter(
        (m) => dmAllowedMemberIds.includes(m.user_id) || dmAllowedMemberIds.includes(m.id)
      );
    }
    return otherMembers;
  }, [otherMembers, dmAccessMode, dmAllowedMemberIds]);

  const dmMembersOrdered = useMemo(
    () => orderTeamMembersBySavedUserIds(visibleDmMembers, sidebarOrder?.dmMembers),
    [visibleDmMembers, sidebarOrder?.dmMembers]
  );

  const mainChannelsDragChannel = useMemo(
    () =>
      mainChannelsDragId
        ? mainChannelsOrdered.find((c) => c.id === mainChannelsDragId) ?? null
        : null,
    [mainChannelsDragId, mainChannelsOrdered]
  );

  orderSnapshotRef.current = {
    starredIds: starredChannelsOrdered.map((c) => c.id),
    mainIds: [],
    dmMemberIds: dmMembersOrdered.map((m) => m.user_id),
  };

  const handleDragEndStarred = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const { starredIds, dmMemberIds } = orderSnapshotRef.current;
      const oldIndex = starredIds.indexOf(String(active.id));
      const newIndex = starredIds.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0) return;
      const next: SidebarChannelOrder = {
        starred: arrayMove([...starredIds], oldIndex, newIndex),
        main: [],
        dmMembers: dmMemberIds,
      };
      saveSidebarChannelOrder(userId, projectId, next);
      setSidebarOrder(next);
    },
    [projectId, userId]
  );

  const postChannelReorder = useCallback(
    async (items: ReorderChannelItem[]) => {
      if (!isOwner || items.length === 0) return;
      onSidebarReorderOptimistic?.(items);
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/reorder`,
          {
            method: "POST",
            body: JSON.stringify({ items }),
          }
        );
        if (!res.ok) {
          const t = await res.text();
          throw new Error(t || res.statusText);
        }
        onChannelsRefresh();
      } catch {
        onChannelsRefresh();
        toast({
          title: "Error",
          description: "Failed to save channel order",
          variant: "destructive",
        });
      }
    },
    [
      isOwner,
      projectId,
      onChannelsRefresh,
      onSidebarReorderOptimistic,
      toast,
    ]
  );

  const handleDragEndMain = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || !isOwner) return;
      const activeId = String(active.id);
      const overId = String(over.id);
      if (activeId === overId) return;

      const byCat = new Map<string, ChatChannelWithMembers[]>();
      sortedCategories.forEach((c) => {
        byCat.set(c.id, [...(channelsByCategoryId.get(c.id) || [])]);
      });
      let unc = [...uncategorizedChannels];

      const resolveBucketKeyForOver = (): string | null | undefined => {
        if (overId.startsWith("cat-drop-")) {
          return overId === "cat-drop-uncat"
            ? null
            : overId.replace("cat-drop-", "");
        }
        return findChannelBucketKey(
          overId,
          sortedCategories,
          byCat,
          unc
        );
      };

      const removeChannel = (
        chId: string
      ): ChatChannelWithMembers | undefined => {
        for (const c of sortedCategories) {
          const arr = byCat.get(c.id);
          if (!arr) continue;
          const i = arr.findIndex((x) => x.id === chId);
          if (i >= 0) {
            const [removed] = arr.splice(i, 1);
            return removed;
          }
        }
        const i = unc.findIndex((x) => x.id === chId);
        if (i >= 0) {
          const [removed] = unc.splice(i, 1);
          return removed;
        }
        return undefined;
      };

      if (overId.startsWith("cat-drop-")) {
        const targetKey =
          overId === "cat-drop-uncat"
            ? null
            : overId.replace("cat-drop-", "");
        const moved = removeChannel(activeId);
        if (!moved) return;
        const updated: ChatChannelWithMembers = {
          ...moved,
          category_id: targetKey,
        };
        if (targetKey === null) {
          unc.push(updated);
        } else {
          const list = byCat.get(targetKey);
          if (list) list.push(updated);
        }
        void postChannelReorder(
          buildChannelReorderPayload(sortedCategories, unc, byCat)
        );
        return;
      }

      const fromKey = findChannelBucketKey(
        activeId,
        sortedCategories,
        byCat,
        unc
      );
      const toKey = resolveBucketKeyForOver();
      if (fromKey === undefined || toKey === undefined) return;

      if (fromKey === toKey) {
        const list =
          fromKey === null ? unc : (byCat.get(fromKey) as ChatChannelWithMembers[]);
        const oldIndex = list.findIndex((c) => c.id === activeId);
        const newIndex = list.findIndex((c) => c.id === overId);
        if (oldIndex < 0 || newIndex < 0) return;
        const nextList = arrayMove(list, oldIndex, newIndex);
        if (fromKey === null) {
          unc = nextList;
        } else {
          byCat.set(fromKey, nextList);
        }
        void postChannelReorder(
          buildChannelReorderPayload(sortedCategories, unc, byCat)
        );
        return;
      }

      const moved = removeChannel(activeId);
      if (!moved) return;
      const updated: ChatChannelWithMembers = {
        ...moved,
        category_id: toKey,
      };
      const targetList =
        toKey === null ? unc : (byCat.get(toKey) as ChatChannelWithMembers[]);
      const overIndex = targetList.findIndex((c) => c.id === overId);
      if (overIndex < 0) {
        targetList.push(updated);
      } else {
        targetList.splice(overIndex, 0, updated);
      }
      if (toKey === null) {
        unc = targetList;
      } else {
        byCat.set(toKey, targetList);
      }
      void postChannelReorder(
        buildChannelReorderPayload(sortedCategories, unc, byCat)
      );
    },
    [
      isOwner,
      sortedCategories,
      channelsByCategoryId,
      uncategorizedChannels,
      postChannelReorder,
    ]
  );

  const handleDragEndDm = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const { starredIds, dmMemberIds } = orderSnapshotRef.current;
      const oldIndex = dmMemberIds.indexOf(String(active.id));
      const newIndex = dmMemberIds.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0) return;
      const next: SidebarChannelOrder = {
        starred: starredIds,
        main: [],
        dmMembers: arrayMove([...dmMemberIds], oldIndex, newIndex),
      };
      saveSidebarChannelOrder(userId, projectId, next);
      setSidebarOrder(next);
    },
    [projectId, userId]
  );

  const handleCreateCategory = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const name = newCategoryName.trim();
      if (!name || !isOwner) return;
      setCreateCategoryLoading(true);
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/categories`,
          {
            method: "POST",
            body: JSON.stringify({ name }),
          }
        );
        if (!res.ok) throw new Error(await res.text());
        setNewCategoryName("");
        setCreateCategoryOpen(false);
        onChannelsRefresh();
        toast({ title: "Category created" });
      } catch {
        toast({
          title: "Error",
          description: "Failed to create category",
          variant: "destructive",
        });
      } finally {
        setCreateCategoryLoading(false);
      }
    },
    [newCategoryName, isOwner, projectId, onChannelsRefresh, toast]
  );

  const toggleCategoryCollapsed = useCallback(
    (key: string) => {
      setCategoryCollapsed((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        saveCategoryCollapsed(userId, projectId, next);
        return next;
      });
    },
    [userId, projectId]
  );

  const confirmDeleteCategory = useCallback(async () => {
    if (!categoryToDelete || !isOwner) return;
    setDeleteCategoryLoading(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/categories/${categoryToDelete.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || res.statusText);
      }
      setCategoryToDelete(null);
      onChannelsRefresh();
      toast({
        title: "Category deleted",
        description:
          "Channels from this category now appear in the main list without a category.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete category",
        variant: "destructive",
      });
    } finally {
      setDeleteCategoryLoading(false);
    }
  }, [categoryToDelete, isOwner, projectId, onChannelsRefresh, toast]);

  const handleChannelContextMenu = useCallback(
    (e: React.MouseEvent, channel: ChatChannelWithMembers) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenuChannel(channel);
      setContextMenuPos({ x: e.clientX, y: e.clientY });
      setContextMenuOpen(true);
    },
    []
  );

  const handleToggleStarFromMenu = useCallback(async (channel: ChatChannelWithMembers) => {
    const membership = channel.members.find((m: any) => m.user_id === userId);
    const currentlyStarred = membership?.is_starred === true;
    const newStarred = !currentlyStarred;
    try {
      const { error } = await supabaseRef.current
        .from("channel_members")
        .update({ is_starred: newStarred })
        .eq("channel_id", channel.id)
        .eq("user_id", userId);
      if (error) throw error;
      onChannelsRefresh();
      toast({ title: newStarred ? "Channel starred" : "Channel unstarred" });
    } catch {
      toast({ title: "Error", description: "Failed to update star", variant: "destructive" });
    }
  }, [userId, onChannelsRefresh, toast]);

  const confirmDeleteChannel = useCallback(async () => {
    if (!channelToDelete || !isOwner) return;
    setDeleteChannelLoading(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channelToDelete.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || res.statusText);
      }
      setChannelToDelete(null);
      onChannelsRefresh();
      toast({ title: "Channel deleted", description: `"${channelToDelete.name}" has been removed.` });
    } catch {
      toast({ title: "Error", description: "Failed to delete channel", variant: "destructive" });
    } finally {
      setDeleteChannelLoading(false);
    }
  }, [channelToDelete, isOwner, projectId, onChannelsRefresh, toast]);

  const dmChannelsByUserId = new Map<string, ChatChannelWithMembers>();
  dmChannels.forEach(channel => {
    const otherMember = channel.members.find((m: any) => m.user_id !== userId);
    if (otherMember) {
      dmChannelsByUserId.set(otherMember.user_id, channel);
    }
  });

  return (
    <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-white">
      <div className="h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Search */}
        <div className="px-3 pt-3 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/40 pointer-events-none" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                "h-9 text-[13px] rounded-lg pl-9 placeholder:text-muted-foreground/40 transition-all duration-150",
                "bg-gray-50 border border-gray-200/90",
                "focus-visible:bg-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300 focus-visible:border-gray-300",
                searchQuery ? "pr-9" : "pr-3"
              )}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground/60 hover:text-foreground hover:bg-gray-200/80"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Catch-up / Inbox */}
        <div className={cn("px-3 pb-1", isSearching && "hidden")}>
          <button
            type="button"
            onClick={onOpenInbox}
            className={cn(
              "w-full flex items-center gap-3 py-2 px-3 rounded-xl text-sm cursor-pointer transition-all duration-150",
              isInboxOpen
                ? "bg-gray-100"
                : "hover:bg-gray-50"
            )}
          >
            <Inbox size={16} className={cn("flex-shrink-0", isInboxOpen ? "text-gray-700" : "text-gray-400")} />
            <span className={cn("flex-1 text-left text-[13px]", isInboxOpen ? "font-medium text-gray-900" : "text-gray-700")}>Catch-up</span>
            {unreadInboxCount > 0 && (
              <span className="text-[11px] font-medium text-white bg-blue-600 rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
                {unreadInboxCount}
              </span>
            )}
          </button>
        </div>

        {/* Native overflow so @dnd-kit drags work (Radix ScrollArea viewport often blocks them). */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="px-3 pb-4">
            {loading ? (
              <div className="space-y-1">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-2 px-2">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isSearching ? (
              <>
                {/* Matching channels */}
                {filteredChannels.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Hash className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Channels</span>
                    </div>
                    <div className="space-y-px">
                      {filteredChannels.map(channel => (
                        <ChannelConversationItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Message search results */}
                <div>
                  <div className="flex items-center gap-1.5 px-2 py-1.5">
                    <MessagesSearchGlyph />
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Messages</span>
                  </div>
                  {searchLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground/40" />
                    </div>
                  ) : searchResults.length > 0 ? (
                    <div className="space-y-px">
                      {searchResults.map(result => {
                        const channel = channels.find(c => c.id === result.channel_id);
                        const channelName = channel
                          ? channel.type === 'dm'
                            ? getDMChannelName(channel, userId, teamMembers)
                            : channel.name || 'Unknown'
                          : 'Unknown';
                        const sender = teamMembers.find(m => m.user_id === result.user_id);
                        const senderName = sender?.full_name || sender?.email?.split('@')[0] || 'Unknown';

                        return (
                          <button
                            key={result.id}
                            type="button"
                            onClick={() => onChannelSelect(result.channel_id, result.id)}
                            className="w-full flex items-start gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150 hover:bg-gray-50"
                          >
                            <MessagesSearchGlyph className="mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] text-muted-foreground/60 truncate">
                                  {senderName} in <span className="font-medium text-muted-foreground">{channelName}</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
                                  {formatTime(result.created_at)}
                                </span>
                              </div>
                              <p className="text-[13px] text-foreground truncate mt-0.5">
                                {highlightMatch(result.content, searchQuery)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Search className="h-5 w-5 text-muted-foreground/20 mb-2" />
                      <p className="text-[13px] text-muted-foreground/40">No messages found</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Starred Channels */}
                {starredChannelsOrdered.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Star className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Starred</span>
                    </div>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEndStarred}
                    >
                      <SortableContext
                        items={starredChannelsOrdered.map((c) => c.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-px">
                          {starredChannelsOrdered.map((channel) => (
                            <SortableChannelRow key={channel.id} id={channel.id}>
                              <ChannelConversationItem
                                channel={channel}
                                isSelected={!isInboxOpen && channel.id === selectedChannelId}
                                onClick={() => onChannelSelect(channel.id)}
                                onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                                userId={userId}
                                teamMembers={teamMembers}
                                isOnline={isOnline}
                                isStarred={true}
                              />
                            </SortableChannelRow>
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </div>
                )}

                {/* Channels Section (categorized + uncategorized) */}
                <div className="mb-3">
                  <div className="flex items-center px-2 py-1.5 gap-0.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide flex-1">
                      Channels
                    </span>
                    {can("chat_create_channels") && isOwner && (
                      <button
                        type="button"
                        onClick={() => setCreateCategoryOpen(true)}
                        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground/30 hover:text-muted-foreground transition-colors"
                        title="Add category"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {can("chat_create_channels") && (
                      <button
                        type="button"
                        onClick={onCreateChannel}
                        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground/30 hover:text-muted-foreground transition-colors"
                        title="New channel"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {mainChannelsOrdered.length === 0 &&
                  sortedCategories.length === 0 ? (
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Hash size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No channels yet</span>
                    </div>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={mainChannelsCollisionDetection}
                      onDragStart={(e: DragStartEvent) => {
                        if (!isOwner) return;
                        setMainChannelsDragId(String(e.active.id));
                      }}
                      onDragEnd={(e: DragEndEvent) => {
                        try {
                          handleDragEndMain(e);
                        } finally {
                          setMainChannelsDragId(null);
                        }
                      }}
                      onDragCancel={() => setMainChannelsDragId(null)}
                    >
                      <div className="space-y-2">
                        {sortedCategories.map((cat) => {
                          const list = channelsByCategoryId.get(cat.id) || [];
                          const collapsed = categoryCollapsed[cat.id];
                          return (
                            <div key={cat.id} className="space-y-px">
                              <CategoryDropHeader dropId={`cat-drop-${cat.id}`}>
                                <div className="space-y-1">
                                  <div className="flex items-center gap-0.5 pr-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleCategoryCollapsed(cat.id)}
                                      className="flex flex-1 min-w-0 items-center gap-1 px-2 py-1.5 text-left rounded-md hover:bg-gray-50/80"
                                    >
                                      {collapsed ? (
                                        <ChevronRight className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                                      ) : (
                                        <ChevronDown className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                                      )}
                                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide truncate">
                                        {cat.name}
                                      </span>
                                    </button>
                                    {can("chat_create_channels") && isOwner && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          setCategoryToDelete(cat);
                                        }}
                                        className="flex-shrink-0 h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground/35 hover:text-destructive hover:bg-red-50 transition-colors"
                                        title="Delete category"
                                        aria-label={`Delete category ${cat.name}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  {!collapsed &&
                                    list.length === 0 &&
                                    isOwner && (
                                      <div className="mx-1 mb-0.5 min-h-[36px] rounded-lg border border-dashed border-muted-foreground/25 flex items-center justify-center px-2 text-[11px] text-muted-foreground/45 text-center">
                                        Drop a channel here
                                      </div>
                                    )}
                                </div>
                              </CategoryDropHeader>
                              {!collapsed && list.length > 0 && (
                                <SortableContext
                                  id={`main-cat-${cat.id}`}
                                  items={list.map((c) => c.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  <div className="space-y-px">
                                    {list.map((channel) => (
                                      <SortableChannelRow
                                        key={channel.id}
                                        id={channel.id}
                                        dragDisabled={!isOwner}
                                        ghostWhileDragging={isOwner}
                                      >
                                        <ChannelConversationItem
                                          channel={channel}
                                          isSelected={
                                            !isInboxOpen &&
                                            channel.id === selectedChannelId
                                          }
                                          onClick={() =>
                                            onChannelSelect(channel.id)
                                          }
                                          onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                                          userId={userId}
                                          teamMembers={teamMembers}
                                          isOnline={isOnline}
                                        />
                                      </SortableChannelRow>
                                    ))}
                                  </div>
                                </SortableContext>
                              )}
                            </div>
                          );
                        })}
                        {sortedCategories.length > 0 &&
                          (uncategorizedChannels.length > 0 || isOwner) && (
                            <div className="space-y-px">
                              <CategoryDropHeader dropId="cat-drop-uncat">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-0.5 pr-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleCategoryCollapsed(
                                          SIDEBAR_NO_CATEGORY_COLLAPSE_KEY
                                        )
                                      }
                                      className="flex flex-1 min-w-0 items-center gap-1 px-2 py-1.5 text-left rounded-md hover:bg-gray-50/80"
                                    >
                                      {categoryCollapsed[
                                        SIDEBAR_NO_CATEGORY_COLLAPSE_KEY
                                      ] ? (
                                        <ChevronRight className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                                      ) : (
                                        <ChevronDown className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                                      )}
                                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide truncate">
                                        No category
                                      </span>
                                    </button>
                                  </div>
                                  {!categoryCollapsed[
                                    SIDEBAR_NO_CATEGORY_COLLAPSE_KEY
                                  ] &&
                                    uncategorizedChannels.length === 0 &&
                                    isOwner && (
                                      <div className="mx-1 mb-0.5 min-h-[36px] rounded-lg border border-dashed border-muted-foreground/25 flex items-center justify-center px-2 text-[11px] text-muted-foreground/45 text-center">
                                        Drop a channel here
                                      </div>
                                    )}
                                </div>
                              </CategoryDropHeader>
                              {!categoryCollapsed[
                                SIDEBAR_NO_CATEGORY_COLLAPSE_KEY
                              ] &&
                                uncategorizedChannels.length > 0 && (
                                  <SortableContext
                                    id="main-uncat"
                                    items={uncategorizedChannels.map(
                                      (c) => c.id
                                    )}
                                    strategy={verticalListSortingStrategy}
                                  >
                                    <div className="space-y-px">
                                      {uncategorizedChannels.map((channel) => (
                                        <SortableChannelRow
                                          key={channel.id}
                                          id={channel.id}
                                          dragDisabled={!isOwner}
                                          ghostWhileDragging={isOwner}
                                        >
                                          <ChannelConversationItem
                                            channel={channel}
                                            isSelected={
                                              !isInboxOpen &&
                                              channel.id === selectedChannelId
                                            }
                                            onClick={() =>
                                              onChannelSelect(channel.id)
                                            }
                                            onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                                            userId={userId}
                                            teamMembers={teamMembers}
                                            isOnline={isOnline}
                                          />
                                        </SortableChannelRow>
                                      ))}
                                    </div>
                                  </SortableContext>
                                )}
                            </div>
                          )}
                        {sortedCategories.length === 0 &&
                          uncategorizedChannels.length > 0 && (
                            <SortableContext
                              id="main-uncat"
                              items={uncategorizedChannels.map((c) => c.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              <div className="space-y-px">
                                {uncategorizedChannels.map((channel) => (
                                  <SortableChannelRow
                                    key={channel.id}
                                    id={channel.id}
                                    dragDisabled={!isOwner}
                                    ghostWhileDragging={isOwner}
                                  >
                                    <ChannelConversationItem
                                      channel={channel}
                                      isSelected={
                                        !isInboxOpen &&
                                        channel.id === selectedChannelId
                                      }
                                      onClick={() =>
                                        onChannelSelect(channel.id)
                                      }
                                      onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                                      userId={userId}
                                      teamMembers={teamMembers}
                                      isOnline={isOnline}
                                    />
                                  </SortableChannelRow>
                                ))}
                              </div>
                            </SortableContext>
                          )}
                      </div>
                      <DragOverlay dropAnimation={null}>
                        {mainChannelsDragChannel ? (
                          <MainChannelDragOverlay
                            channel={mainChannelsDragChannel}
                          />
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                  )}
                </div>

                {/* Direct Messages Section — hidden when DM access is "none" */}
                {dmAccessMode !== "none" && (
                <div>
                  <div className="px-2 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Direct Messages</span>
                  </div>
                  {dmMembersOrdered.length > 0 ? (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEndDm}
                    >
                      <SortableContext
                        items={dmMembersOrdered.map((m) => m.user_id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-px">
                          {dmMembersOrdered.map((member) => {
                            const existingChannel = dmChannelsByUserId.get(member.user_id);
                            const isSelected =
                              !isInboxOpen && existingChannel?.id === selectedChannelId;
                            const hasUnread = existingChannel
                              ? (existingChannel.unread_count || 0) > 0
                              : false;

                            return (
                              <SortableChannelRow key={member.user_id} id={member.user_id}>
                                <DMConversationItem
                                  member={member}
                                  existingChannel={existingChannel}
                                  isSelected={isSelected}
                                  hasUnread={hasUnread}
                                  onClick={() => {
                                    if (existingChannel) {
                                      onChannelSelect(existingChannel.id);
                                    } else if (onCreateDM) {
                                      onCreateDM(member.user_id);
                                    } else {
                                      onStartDM();
                                    }
                                  }}
                                  isOnline={isOnline}
                                  getUserPresence={getUserPresence}
                                />
                              </SortableChannelRow>
                            );
                          })}
                        </div>
                      </SortableContext>
                    </DndContext>
                  ) : (
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Users size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No team members</span>
                    </div>
                  )}
                </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <Dialog open={createCategoryOpen} onOpenChange={setCreateCategoryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New category</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateCategory} className="space-y-4">
            <Input
              placeholder="Category name"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="h-10"
              autoFocus
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateCategoryOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createCategoryLoading || !newCategoryName.trim()}>
                {createCategoryLoading && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={categoryToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteCategoryLoading) setCategoryToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this category?</AlertDialogTitle>
            <AlertDialogDescription>
              {categoryToDelete
                ? `Channels in "${categoryToDelete.name}" will appear outside any category in the sidebar. This removes the category for everyone on the team.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteCategoryLoading}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteCategoryLoading}
              onClick={() => void confirmDeleteCategory()}
            >
              {deleteCategoryLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Delete category"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Channel right-click context menu */}
      <DropdownMenu open={contextMenuOpen} onOpenChange={(open) => {
        if (!open) {
          setContextMenuOpen(false);
          setContextMenuChannel(null);
          setContextMenuPos(null);
        }
      }}>
        <DropdownMenuTrigger asChild>
          <div
            style={{
              position: "fixed",
              left: contextMenuPos?.x ?? 0,
              top: contextMenuPos?.y ?? 0,
              width: 0,
              height: 0,
              pointerEvents: "none",
            }}
          />
        </DropdownMenuTrigger>
        {contextMenuChannel && (
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={2}
            className="w-52"
          >
            <DropdownMenuItem
              onClick={() => {
                setInfoModalChannel(contextMenuChannel);
                setInfoModalTab("about");
                setInfoModalOpen(true);
              }}
            >
              <Settings className="h-4 w-4 mr-2" />
              Channel Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setInfoModalChannel(contextMenuChannel);
                setInfoModalTab("permissions");
                setInfoModalOpen(true);
              }}
            >
              <Shield className="h-4 w-4 mr-2" />
              Permissions
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void handleToggleStarFromMenu(contextMenuChannel)}
            >
              {contextMenuChannel.members.find((m: any) => m.user_id === userId)?.is_starred ? (
                <>
                  <StarOff className="h-4 w-4 mr-2" />
                  Unstar Channel
                </>
              ) : (
                <>
                  <Star className="h-4 w-4 mr-2" />
                  Star Channel
                </>
              )}
            </DropdownMenuItem>
            {isOwner && contextMenuChannel.type !== "general" && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setChannelToDelete(contextMenuChannel)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Channel
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        )}
      </DropdownMenu>

      {/* Channel delete confirmation */}
      <AlertDialog
        open={channelToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteChannelLoading) setChannelToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this channel?</AlertDialogTitle>
            <AlertDialogDescription>
              {channelToDelete
                ? `This will permanently delete "#${channelToDelete.name}" and all its messages. This action cannot be undone.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteChannelLoading}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteChannelLoading}
              onClick={() => void confirmDeleteChannel()}
            >
              {deleteChannelLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Delete channel"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Channel info modal (opened from context menu) */}
      {infoModalChannel && (
        <ChannelInfoModal
          open={infoModalOpen}
          onOpenChange={(open) => {
            setInfoModalOpen(open);
            if (!open) setInfoModalChannel(null);
          }}
          channel={infoModalChannel}
          teamMembers={teamMembers}
          userId={userId}
          isOwner={isOwner}
          projectId={projectId}
          onChannelUpdated={onChannelsRefresh}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          globalCan={can}
          initialTab={infoModalTab}
        />
      )}
    </aside>
  );
}

function MainChannelDragOverlay({
  channel,
}: {
  channel: ChatChannelWithMembers;
}) {
  const name = channel.name || "Unnamed Channel";
  const lastMessage = (channel as { last_message?: { content?: string } })
    .last_message;
  const preview = lastMessage?.content || "No messages yet";

  return (
    <div className="flex min-w-0 items-stretch rounded-lg bg-white py-0.5 shadow-xl ring-1 ring-gray-200/90 cursor-grabbing select-none w-[min(100vw-2rem,300px)]">
      <div className="flex min-w-0 flex-1 items-center gap-3 py-2 px-2">
        <Hash className="h-4 w-4 shrink-0 text-gray-400" />
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[13px] font-medium text-foreground truncate">
            {name}
          </p>
          <p className="text-[12px] text-muted-foreground/50 truncate">
            {preview}
          </p>
        </div>
      </div>
    </div>
  );
}

function CategoryDropHeader({
  dropId,
  children,
}: {
  dropId: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-md transition-colors",
        isOver && "bg-blue-50/90 ring-1 ring-blue-200/60"
      )}
    >
      {children}
    </div>
  );
}

function SortableChannelRow({
  id,
  children,
  dragDisabled = false,
  ghostWhileDragging = false,
}: {
  id: string;
  children: ReactNode;
  dragDisabled?: boolean;
  /** Hide the in-list item while dragging when using DragOverlay (avoids double visuals + overflow jank). */
  ghostWhileDragging?: boolean;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: dragDisabled });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(ghostWhileDragging && isDragging ? { opacity: 0 } : {}),
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex min-w-0 items-stretch rounded-lg",
        !dragDisabled &&
          "touch-none cursor-grab active:cursor-grabbing [&_button]:cursor-grab [&_button]:active:cursor-grabbing",
        isDragging &&
          !ghostWhileDragging &&
          "relative z-50 opacity-90 shadow-md ring-1 ring-gray-200/80 bg-white"
      )}
      title={
        dragDisabled ? undefined : "Drag to reorder or move to another category"
      }
      {...(!dragDisabled ? listeners : {})}
    >
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

interface ChannelConversationItemProps {
  channel: ChatChannelWithMembers;
  isSelected: boolean;
  onClick: () => void;
  userId: string;
  teamMembers: TeamMember[];
  isOnline: (userId: string) => boolean;
  isStarred?: boolean;
  onContextMenu?: (e: React.MouseEvent) => void;
}

function ChannelConversationItem({ channel, isSelected, onClick, userId, teamMembers, isOnline, isStarred = false, onContextMenu }: ChannelConversationItemProps) {
  const hasUnread = (channel.unread_count || 0) > 0;
  const channelName = channel.name || 'Unnamed Channel';
  const lastMessage = (channel as any).last_message;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'No messages yet';

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={cn(
        "w-full flex items-center gap-3 py-2 pl-1 pr-2 rounded-lg text-left cursor-pointer transition-all duration-150",
        isSelected
          ? "bg-gray-100"
          : "hover:bg-gray-50"
      )}
    >
      {/* Channel Icon */}
      <Hash size={16} className={cn("flex-shrink-0", isSelected ? "text-gray-700" : "text-gray-400")} />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn(
              "text-[13px] truncate",
              hasUnread ? "font-semibold text-foreground" : "text-foreground"
            )}>
              {channelName}
            </span>
            {isStarred && (
              <Star className="h-3 w-3 text-muted-foreground/40 flex-shrink-0" />
            )}
          </div>
          {lastMessageTime && (
            <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
              {lastMessageTime}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className={cn(
            "text-[12px] truncate flex-1",
            hasUnread ? "text-muted-foreground" : "text-muted-foreground/50"
          )}>
            {lastMessagePreview}
          </p>
          {hasUnread && (
            <span className="text-[10px] font-medium text-muted-foreground bg-gray-200 rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center flex-shrink-0">
              {channel.unread_count}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

interface DMConversationItemProps {
  member: TeamMember;
  existingChannel?: ChatChannelWithMembers;
  isSelected: boolean;
  hasUnread: boolean;
  onClick: () => void;
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function DMConversationItem({ member, existingChannel, isSelected, hasUnread, onClick, isOnline, getUserPresence }: DMConversationItemProps) {
  const memberName = member.full_name || member.email?.split('@')[0] || 'Unknown';
  const online = isOnline(member.user_id);
  const lastMessage = existingChannel ? (existingChannel as any).last_message : null;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'Start a conversation';

  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full flex items-center gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
          isSelected
            ? "bg-gray-100"
            : "hover:bg-gray-50"
        )}
      >
        {/* Avatar with status popover */}
        <UserAvatarWithStatus
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={cn(
                "text-[13px] truncate",
                hasUnread ? "font-semibold text-foreground" : "text-foreground"
              )}>
                {memberName}
              </span>
              <span className={cn(
                "h-1.5 w-1.5 rounded-full flex-shrink-0",
                online ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </div>
            {lastMessageTime && (
              <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
                {lastMessageTime}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <p className={cn(
              "text-[12px] truncate flex-1",
              hasUnread ? "text-muted-foreground" : "text-muted-foreground/50"
            )}>
              {lastMessagePreview}
            </p>
            {hasUnread && existingChannel && (
              <span className="text-[10px] font-medium text-muted-foreground bg-gray-200 rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center flex-shrink-0">
                {existingChannel.unread_count}
              </span>
            )}
          </div>
        </div>
      </button>
    </div>
  );
}

/* ── User avatar with click-to-show availability popover ── */

interface UserAvatarWithStatusProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvatarWithStatus({ member, memberName, online, getUserPresence }: UserAvatarWithStatusProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const openPopover = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setPopoverOpen(true);
  };

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full focus:outline-none"
          onClick={openPopover}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPopover(e);
            }
          }}
        >
          <Avatar className="size-9">
            <AvatarImage src={member.avatar_url || undefined} alt={memberName} />
            <AvatarFallback className="text-xs bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          {/* Status indicator dot */}
          <span className={cn(
            "pointer-events-none absolute bottom-0 right-0 z-10 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className="w-64 p-0 rounded-xl shadow-lg border border-gray-200"
        onClick={(e) => e.stopPropagation()}
      >
        <UserAvailabilityCard
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />
      </PopoverContent>
    </Popover>
  );
}

/* ── Availability card shown inside the popover ── */

interface UserAvailabilityCardProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvailabilityCard({ member, memberName, online, getUserPresence }: UserAvailabilityCardProps) {
  const presence = getUserPresence(member.user_id);
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    function updateTime() {
      if (presence?.timezone) {
        try {
          const time = new Date().toLocaleTimeString("en-US", {
            timeZone: presence.timezone,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          });
          setCurrentTime(time);
        } catch {
          setCurrentTime("");
        }
      }
    }

    updateTime();
    const interval = setInterval(updateTime, 30000); // update every 30s
    return () => clearInterval(interval);
  }, [presence?.timezone]);

  const formatTimezone = (tz: string) => {
    // Convert "America/New_York" to "New York" or "Europe/Oslo" to "Oslo"
    const parts = tz.split("/");
    return parts[parts.length - 1].replace(/_/g, " ");
  };

  return (
    <div className="p-4">
      {/* User info header */}
      <div className="flex items-center gap-3 mb-3">
        <div className="relative flex size-9 shrink-0 items-center justify-center">
          <Avatar className="size-9">
            <AvatarImage src={member.avatar_url || undefined} alt={memberName} />
            <AvatarFallback className="text-sm bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          <span className={cn(
            "pointer-events-none absolute bottom-0 right-0 z-10 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{memberName}</p>
          <p className="text-xs text-muted-foreground">{member.role || "Member"}</p>
        </div>
      </div>

      {/* Status */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Circle
            size={8}
            className={cn(
              "flex-shrink-0",
              online
                ? "fill-emerald-500 text-emerald-500"
                : "fill-gray-300 text-gray-300"
            )}
          />
          <span className={cn(
            "text-[13px]",
            online ? "text-emerald-600" : "text-muted-foreground"
          )}>
            {online ? "Online" : "Offline"}
          </span>
        </div>

        {member.email && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Mail size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span className="truncate">{member.email}</span>
          </div>
        )}

        {/* Timezone & local time */}
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Globe size={12} className="flex-shrink-0 text-muted-foreground/50" />
          <span>{presence?.timezone ? formatTimezone(presence.timezone) : "No timezone set"}</span>
        </div>

        {presence?.timezone && currentTime && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Local time: {currentTime}</span>
          </div>
        )}

        {!online && presence?.online_at && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Last seen {formatLastSeen(presence.online_at)}</span>
          </div>
        )}
      </div>

      {/* Working hours */}
      <AvailabilitySummary availability={presence?.availability} />
    </div>
  );
}

const AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

function formatTime12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 || 12;
  const ampm = h < 12 ? "a" : "p";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function AvailabilitySummary({ availability }: { availability?: Record<string, DayAvailability> }) {
  const data = availability || DEFAULT_AVAILABILITY;

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <div className="flex items-center gap-1.5 mb-2">
        <Briefcase size={11} className="text-muted-foreground/40" />
        <p className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Working hours</p>
      </div>
      <div className="space-y-0.5">
        {AVAILABILITY_DAYS.map(({ key, label }) => {
          const day = data[key];
          const enabled = day?.enabled;
          return (
            <div
              key={key}
              className={cn(
                "flex items-center justify-between py-0.5 text-[12px]",
                enabled ? "text-gray-600" : "text-gray-300",
              )}
            >
              <span className="w-8 font-medium">{label}</span>
              <span>
                {enabled
                  ? `${formatTime12(day.start)} – ${formatTime12(day.end)}`
                  : "Off"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function highlightMatch(content: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return content;

  const idx = content.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return content.length > 100 ? content.slice(0, 100) + "..." : content;

  // Show a window around the match
  const matchStart = idx;
  const matchEnd = idx + trimmed.length;
  const windowStart = Math.max(0, matchStart - 30);
  const windowEnd = Math.min(content.length, matchEnd + 50);

  const before = (windowStart > 0 ? "..." : "") + content.slice(windowStart, matchStart);
  const match = content.slice(matchStart, matchEnd);
  const after = content.slice(matchEnd, windowEnd) + (windowEnd < content.length ? "..." : "");

  return (
    <>
      {before}
      <span className="bg-yellow-100 text-yellow-900 rounded-sm px-0.5">{match}</span>
      {after}
    </>
  );
}

function formatLastSeen(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  return `${diffDays}d ago`;
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false });
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  } else {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}

function getDMChannelName(channel: ChatChannelWithMembers, userId: string, teamMembers: TeamMember[]): string {
  const otherMember = channel.members.find((m: any) => m.user_id !== userId);
  if (!otherMember) return "Unknown";

  const member = teamMembers.find(tm => tm.user_id === otherMember.user_id);
  return member?.full_name || member?.email?.split('@')[0] || "Unknown User";
}

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
