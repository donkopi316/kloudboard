"use client";

import { useState, useEffect, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Circle, Check, X, MessageSquare, ChevronDown, Plus, Users, MoreHorizontal, Trash2, CheckCircle2, Loader2, Pencil } from "lucide-react";
import { VideoWithDetails, VideoChecklistItem, VideoFinancial, KanbanStage } from "@/lib/types/video.types";
import { VideoCommentsTab } from "./video-comments-tab";
import { VideoAttachmentsTab } from "./video-attachments-tab";
import { VideoMetadataSection } from "./video-metadata-section";
import { VideoCompletionModal } from "./video-completion-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SimpleTooltip } from "@/components/ui/tooltip";

interface VideoDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  videoId: string | null;
  onSuccess: () => void;
  previewMode?: boolean;
  previewVariant?: 1 | 2 | 3; // 1: minimal, 2: with checklist, 3: full (checklist + attachments)
}

// Mock data for preview mode - Variant 1: Minimal (no checklist, no attachments)
const MOCK_VIDEO_MINIMAL: VideoWithDetails = {
  id: "preview-1",
  project_id: "mock",
  title: "Update brand colors",
  description: "Review and update the primary and secondary brand colors across all marketing materials.",
  status: "Todo",
  due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  custom_fields: {},
  is_archived: false,
  checklist_items: [],
  financials: [],
  attachments: [],
  labels: [
    { id: "l1", video_id: "preview-1", label_id: "lb1", created_at: "", label: { id: "lb1", name: "Branding", color: "#8B5CF6", project_id: "mock", created_at: "" } },
  ],
  assignees: [
    { id: "as1", video_id: "preview-1", user_id: "u1", assigned_at: "", user: { id: "u1", email: "sarah@example.com", full_name: "Sarah Miller" } },
  ],
};

// Mock data for preview mode - Variant 2: With checklist (no attachments)
const MOCK_VIDEO_CHECKLIST: VideoWithDetails = {
  id: "preview-2",
  project_id: "mock",
  title: "Implement user authentication",
  description: "Set up secure user authentication flow with email/password and social login options.",
  status: "In Progress",
  due_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  custom_fields: {},
  is_archived: false,
  checklist_items: [
    { id: "c1", video_id: "preview-2", title: "Set up authentication provider", is_completed: true, order_index: 0, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c2", video_id: "preview-2", title: "Create login form component", is_completed: true, order_index: 1, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c3", video_id: "preview-2", title: "Add password reset flow", is_completed: false, order_index: 2, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c4", video_id: "preview-2", title: "Implement social login", is_completed: false, order_index: 3, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c5", video_id: "preview-2", title: "Add session management", is_completed: false, order_index: 4, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
  ],
  financials: [],
  attachments: [],
  labels: [
    { id: "l1", video_id: "preview-2", label_id: "lb1", created_at: "", label: { id: "lb1", name: "Backend", color: "#10B981", project_id: "mock", created_at: "" } },
    { id: "l2", video_id: "preview-2", label_id: "lb2", created_at: "", label: { id: "lb2", name: "Security", color: "#EF4444", project_id: "mock", created_at: "" } },
  ],
  assignees: [
    { id: "as1", video_id: "preview-2", user_id: "u2", assigned_at: "", user: { id: "u2", email: "james@example.com", full_name: "James Wilson" } },
  ],
};

// Mock data for preview mode - Variant 3: Full (with checklist and attachments)
const MOCK_VIDEO_FULL: VideoWithDetails = {
  id: "preview-3",
  project_id: "mock",
  title: "Design homepage hero section",
  description: "Create a compelling hero section with clear value proposition, animated elements, and strong call-to-action buttons.",
  status: "In Progress",
  due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  custom_fields: {},
  is_archived: false,
  checklist_items: [
    { id: "c1", video_id: "preview-3", title: "Research competitor designs", is_completed: true, order_index: 0, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c2", video_id: "preview-3", title: "Create wireframes", is_completed: true, order_index: 1, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c3", video_id: "preview-3", title: "Design high-fidelity mockup", is_completed: false, order_index: 2, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
    { id: "c4", video_id: "preview-3", title: "Get feedback from team", is_completed: false, order_index: 3, created_at: "", updated_at: "", stage_name: "In Progress" } as any,
  ],
  financials: [],
  attachments: [
    { id: "a1", video_id: "preview-3", name: "hero-wireframe.png", file_url: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=300&fit=crop", file_type: "image", created_at: new Date().toISOString(), uploaded_by: "u1", is_cover: false },
    { id: "a2", video_id: "preview-3", name: "brand-guidelines.pdf", file_url: "#", file_type: "document", created_at: new Date().toISOString(), uploaded_by: "u1", is_cover: false },
  ],
  labels: [
    { id: "l1", video_id: "preview-3", label_id: "lb1", created_at: "", label: { id: "lb1", name: "Design", color: "#8B5CF6", project_id: "mock", created_at: "" } },
    { id: "l2", video_id: "preview-3", label_id: "lb2", created_at: "", label: { id: "lb2", name: "High Priority", color: "#EF4444", project_id: "mock", created_at: "" } },
  ],
  assignees: [
    { id: "as1", video_id: "preview-3", user_id: "u1", assigned_at: "", user: { id: "u1", email: "alex@example.com", full_name: "Alex Chen" } },
  ],
};

// Helper to get mock video by variant
const getMockVideo = (variant: number): VideoWithDetails => {
  switch (variant) {
    case 1:
      return MOCK_VIDEO_MINIMAL;
    case 2:
      return MOCK_VIDEO_CHECKLIST;
    case 3:
    default:
      return MOCK_VIDEO_FULL;
  }
};

const MOCK_STAGES: KanbanStage[] = [
  { id: "1", project_id: "mock", board_id: "mock-board", name: "Todo", color: "#6B7280", order_index: 0, created_at: "", updated_at: "" },
  { id: "2", project_id: "mock", board_id: "mock-board", name: "In Progress", color: "#3B82F6", order_index: 1, created_at: "", updated_at: "" },
  { id: "3", project_id: "mock", board_id: "mock-board", name: "Review", color: "#8B5CF6", order_index: 2, created_at: "", updated_at: "" },
  { id: "4", project_id: "mock", board_id: "mock-board", name: "Done", color: "#10B981", order_index: 3, created_at: "", updated_at: "" },
];

export function VideoDetailModal({
  open,
  onOpenChange,
  projectId,
  videoId,
  onSuccess,
  previewMode = false,
  previewVariant = 3,
}: VideoDetailModalProps) {
  const [video, setVideo] = useState<VideoWithDetails | null>(null);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [newChecklistItem, setNewChecklistItem] = useState("");
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [description, setDescription] = useState("");
  const [newFinancial, setNewFinancial] = useState({
    type: "income" as "income" | "expense",
    category: "",
    amount: "",
    description: "",
  });
  const [editingFinancial, setEditingFinancial] = useState<VideoFinancial | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editingTitleValue, setEditingTitleValue] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (open && videoId) {
      if (previewMode) {
        // Use mock data in preview mode based on variant
        const mockVideo = getMockVideo(previewVariant);
        setVideo(mockVideo);
        setDescription(mockVideo.description || "");
        setStages(MOCK_STAGES);
        setTeamMembers([
          { user_id: "u1", email: "alex@example.com", full_name: "Alex Chen" },
          { user_id: "u2", email: "sarah@example.com", full_name: "Sarah Miller" },
          { user_id: "u3", email: "james@example.com", full_name: "James Wilson" },
        ]);
      } else {
        fetchVideo();
        fetchStages();
        fetchTeamMembers();
      }
    }
  }, [open, videoId, projectId, previewMode, previewVariant]);

  const fetchVideo = async () => {
    if (!videoId) return;

    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`);
      if (response.ok) {
        const data = await response.json();
        setVideo(data.video);
        setDescription(data.video.description || "");
      }
    } catch (error) {
      console.error("Error fetching video:", error);
    }
  };

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  const handleTitleSave = async () => {
    const trimmed = editingTitleValue.trim();
    if (!trimmed || !video || trimmed === video.title) {
      setIsEditingTitle(false);
      return;
    }
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (response.ok) {
        setVideo((prev) => prev ? { ...prev, title: trimmed } : null);
        handleVideoUpdated();
        toast({ title: "Title updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update title", variant: "destructive" });
    }
    setIsEditingTitle(false);
  };

  const handleVideoUpdated = () => {
    setActivityRefreshKey((k) => k + 1);
    if (onSuccess) {
      onSuccess();
    }
    fetchVideo();
  };

  const fetchStages = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/stages`);
      if (response.ok) {
        const data = await response.json();
        setStages(data.stages || []);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`);
      if (response.ok) {
        const data = await response.json();
        setTeamMembers(data.members || []);
      }
    } catch (error) {
      console.error("Error fetching team members:", error);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (previewMode) {
      // In preview mode, update locally
      setVideo(prev => prev ? { ...prev, status: newStatus } : null);
      toast({ title: "Status updated" });
      return;
    }

    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.ok) {
        handleVideoUpdated();
        toast({ title: "Status updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    }
  };

  const handleUpdateDescription = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });

      if (response.ok) {
        handleVideoUpdated();
        setIsEditingDescription(false);
        toast({ title: "Description updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update description", variant: "destructive" });
    }
  };

  const handleToggleChecklistItem = async (item: VideoChecklistItem) => {
    if (!video) return;

    const nextCompleted = !item.is_completed;
    setVideo((prev) =>
      prev
        ? {
          ...prev,
          checklist_items: (prev.checklist_items || []).map((i: any) =>
            i.id === item.id ? { ...i, is_completed: nextCompleted } : i
          ),
        }
        : null
    );

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_completed: nextCompleted }),
          credentials: "include",
        }
      );

      if (!response.ok) {
        setVideo((prev) =>
          prev
            ? {
              ...prev,
              checklist_items: (prev.checklist_items || []).map((i: any) =>
                i.id === item.id ? { ...i, is_completed: item.is_completed } : i
              ),
            }
            : null
        );
        toast({ title: "Failed to update", variant: "destructive" });
      }
    } catch (error) {
      console.error("Error toggling checklist item:", error);
      setVideo((prev) =>
        prev
          ? {
            ...prev,
            checklist_items: (prev.checklist_items || []).map((i: any) =>
              i.id === item.id ? { ...i, is_completed: item.is_completed } : i
            ),
          }
          : null
      );
      toast({ title: "Failed to update", variant: "destructive" });
    }
  };

  const handleAssignChecklistItem = async (itemId: string, userId: string | null) => {
    if (!video) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/stage-checklist/${itemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assigned_to: userId }),
          credentials: "include",
        }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error assigning checklist item:", error);
    }
  };

  const handleAddChecklistItem = async () => {
    if (!video || !newChecklistItem.trim()) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: newChecklistItem.trim() }),
          credentials: "include",
        }
      );

      if (response.ok) {
        setNewChecklistItem("");
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error adding checklist item:", error);
    }
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    if (!video) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist/${itemId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error deleting checklist item:", error);
    }
  };

  const handleAddFinancial = async () => {
    if (!video || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
          credentials: "include",
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record added",
        });
      }
    } catch (error) {
      console.error("Error adding financial:", error);
      toast({
        title: "Error",
        description: "Failed to add financial record",
        variant: "destructive",
      });
    }
  };

  const handleEditFinancial = (financial: VideoFinancial) => {
    setEditingFinancial(financial);
    setNewFinancial({
      type: financial.type,
      category: financial.category,
      amount: financial.amount.toString(),
      description: financial.description || "",
    });
  };

  const handleUpdateFinancial = async () => {
    if (!video || !editingFinancial || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${editingFinancial.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
          credentials: "include",
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        setEditingFinancial(null);
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record updated",
        });
      }
    } catch (error) {
      console.error("Error updating financial:", error);
      toast({
        title: "Error",
        description: "Failed to update financial record",
        variant: "destructive",
      });
    }
  };

  const handleDeleteFinancial = async (financialId: string) => {
    if (!video) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${financialId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record deleted",
        });
      }
    } catch (error) {
      console.error("Error deleting financial:", error);
      toast({
        title: "Error",
        description: "Failed to delete financial record",
        variant: "destructive",
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingFinancial(null);
    setNewFinancial({
      type: "income",
      category: "",
      amount: "",
      description: "",
    });
  };

  const handleDeleteVideo = async () => {
    if (!video) return;

    try {
      setIsDeleting(true);
      const response = await apiFetch(`/api/projects/${projectId}/videos/${video.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Item deleted" });
        setShowDeleteConfirm(false);
        onOpenChange(false);
        onSuccess();
      } else {
        toast({ title: "Failed to delete item", variant: "destructive" });
      }
    } catch (error) {
      console.error("Error deleting video:", error);
      toast({ title: "Failed to delete item", variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  };

  const calculateFinancialSummary = () => {
    if (!video?.financials) return { income: 0, expenses: 0, net: 0 };

    const income = video.financials
      .filter((f) => f.type === "income")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    const expenses = video.financials
      .filter((f) => f.type === "expense")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    return { income, expenses, net: income - expenses };
  };

  const financialSummary = video ? calculateFinancialSummary() : { income: 0, expenses: 0, net: 0 };
  const currentStageItems = video?.checklist_items?.filter((i: any) => i.stage_name === video.status) || [];
  const completedItems = currentStageItems.filter((i) => i.is_completed).length;
  const totalItems = currentStageItems.length;

  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [activeRightTab, setActiveRightTab] = useState<"activity" | "chat">("activity");
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(event.target as Node)) {
        setShowStatusDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleStatusSelect = (stageName: string) => {
    if (stageName !== video?.status) {
      handleStatusChange(stageName);
    }
    setShowStatusDropdown(false);
  };

  const hasChecklist = totalItems > 0;
  const hasAttachments = video?.attachments && video.attachments.length > 0;

  const currentStage = stages.find((s) => s.name === video?.status);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[880px] max-h-[85vh] overflow-hidden p-0 gap-0 border-gray-200 rounded-xl shadow-xl [&>button.absolute]:hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{video?.title || "Loading item..."}</DialogTitle>
          <DialogDescription>Video detail modal</DialogDescription>
        </DialogHeader>

        {!video ? (
          <div className="p-8 space-y-4">
            <div className="h-5 w-20 bg-gray-100 rounded-full animate-pulse" />
            <div className="h-8 w-3/4 bg-gray-100 rounded animate-pulse" />
            <div className="h-24 w-full bg-gray-50 rounded-lg animate-pulse mt-6" />
          </div>
        ) : (
          <div className="flex flex-col max-h-[85vh]">
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                {/* Status pill */}
                <div className="relative flex-shrink-0" ref={statusDropdownRef}>
                  <button
                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:bg-gray-50 shadow-sm transition-all"
                  >
                    <span className="text-[12px] font-medium text-gray-700">{video.status}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                  </button>

                  {showStatusDropdown && stages.length > 0 && (
                    <div className="absolute top-10 left-0 z-50 bg-white border border-gray-200 rounded-lg shadow-xl py-1.5 min-w-[180px]">
                      {stages.map((stage) => (
                        <button
                          key={stage.id}
                          onClick={() => handleStatusSelect(stage.name)}
                          className={`w-full px-3 py-2 text-left text-[13px] hover:bg-gray-50 flex items-center gap-2.5 transition-colors ${video.status === stage.name ? 'bg-gray-50' : ''
                            }`}
                        >
                          <span className="text-gray-700 flex-1">{stage.name}</span>
                          {video.status === stage.name && (
                            <Check className="h-4 w-4 text-blue-500" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Title */}
                {isEditingTitle ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input
                      ref={titleInputRef}
                      value={editingTitleValue}
                      onChange={(e) => setEditingTitleValue(e.target.value)}
                      onBlur={(e) => {
                        const related = e.relatedTarget as HTMLElement | null;
                        if (related?.dataset.titleCancel) {
                          setEditingTitleValue(video.title);
                          setIsEditingTitle(false);
                          return;
                        }
                        handleTitleSave();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          (e.target as HTMLInputElement).blur();
                        }
                        if (e.key === "Escape") {
                          setEditingTitleValue(video.title);
                          setIsEditingTitle(false);
                        }
                      }}
                      className="w-[360px] max-w-full text-[20px] font-semibold text-gray-900 leading-tight bg-blue-50/60 border-2 border-blue-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none rounded-lg px-2.5 py-1 shadow-sm"
                      placeholder="Enter title..."
                    />
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleTitleSave}
                      className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors flex-shrink-0"
                    >
                      <Check className="h-4 w-4" strokeWidth={2.5} />
                    </button>
                    <button
                      data-title-cancel
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setEditingTitleValue(video.title);
                        setIsEditingTitle(false);
                      }}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors flex-shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="inline-flex items-center gap-1.5 group/title rounded-lg px-2.5 py-1 cursor-text hover:bg-gray-100 transition-colors min-w-0 max-w-[420px]"
                    onClick={() => {
                      if (!previewMode) {
                        setEditingTitleValue(video.title);
                        setIsEditingTitle(true);
                      }
                    }}
                  >
                    <h1 className="text-[20px] font-semibold text-gray-900 leading-tight truncate min-w-0">
                      {video.title}
                    </h1>
                    {!previewMode && (
                      <Pencil className="h-3.5 w-3.5 text-gray-300 group-hover/title:text-gray-500 opacity-0 group-hover/title:opacity-100 transition-all flex-shrink-0" />
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-1 flex-shrink-0">
                  {!previewMode && (
                    <>
                      <button
                        onClick={() => setShowCompletionModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium text-gray-600 hover:bg-green-50 hover:text-green-700 transition-colors"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete
                      </button>
                      <div className="w-px h-4 bg-gray-200 mx-0.5" />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => setShowCompletionModal(true)}>
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Mark as complete
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => setShowDeleteConfirm(true)}
                            className="text-red-600 focus:text-red-600 focus:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                  <button
                    onClick={() => onOpenChange(false)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 overflow-y-auto">
              <div className="flex">
                {/* Left Column - Main Content */}
                <div className="flex-1 p-6 space-y-6">
                  {/* Properties Card with Description */}
                  <div className="bg-gray-50/80 rounded-xl border border-gray-100 p-4">
                    <VideoMetadataSection
                      projectId={projectId}
                      videoId={video.id}
                      dueDate={video.due_date}
                      currentStatus={video.status}
                      onUpdate={handleVideoUpdated}
                    />

                    {/* Description row */}
                    <div className="flex items-start min-h-[28px] mt-2 pt-2 border-t border-gray-200/60">
                      <span className="text-[12px] text-gray-500 w-[72px] flex-shrink-0 pt-1">Description</span>
                      <div className="flex-1">
                        {isEditingDescription ? (
                          <div className="space-y-2">
                            <Textarea
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                              onBlur={() => {
                                setIsEditingDescription(false);
                                setDescription(video.description || "");
                              }}
                              placeholder="Add a description..."
                              rows={2}
                              className="resize-none text-[13px] border-gray-200 bg-white shadow-sm focus:border-gray-300 focus:ring-gray-300"
                              autoFocus
                            />
                            <div className="flex justify-end">
                              <button
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleUpdateDescription();
                                }}
                                className="px-3 py-1.5 text-[11px] font-medium bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className="text-[13px] text-gray-700 leading-relaxed px-2 py-1 -mx-2 rounded-md cursor-text hover:bg-white transition-colors"
                            onClick={() => setIsEditingDescription(true)}
                          >
                            {video.description ? (
                              <span>{video.description}</span>
                            ) : (
                              <span className="text-gray-400">None</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Checklist */}
                  {hasChecklist && (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                          Checklist
                        </h3>
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-gray-200 rounded-full h-1.5">
                            <div
                              className="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
                              style={{ width: `${totalItems > 0 ? (completedItems / totalItems) * 100 : 0}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-gray-500 font-medium tabular-nums">
                            {completedItems}/{totalItems}
                          </span>
                        </div>
                      </div>

                      <div className="bg-gray-50/80 rounded-xl border border-gray-100 overflow-hidden">
                        <div className="divide-y divide-gray-100">
                          {video.checklist_items
                            ?.filter((item: any) => item.stage_name === video.status)
                            .map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center gap-3 py-2.5 px-3 hover:bg-white group transition-colors"
                              >
                                <button
                                  onClick={() => handleToggleChecklistItem(item)}
                                  className="flex-shrink-0"
                                >
                                  <div className={`w-[18px] h-[18px] rounded flex items-center justify-center transition-all ${item.is_completed
                                    ? 'bg-blue-500'
                                    : 'border-2 border-gray-300 hover:border-blue-400'
                                    }`}>
                                    {item.is_completed && (
                                      <Check className="h-3 w-3 text-white stroke-[3]" />
                                    )}
                                  </div>
                                </button>
                                <span
                                  className={`text-[13px] flex-1 ${item.is_completed ? "line-through text-gray-400" : "text-gray-700"
                                    }`}
                                >
                                  {item.title}
                                </span>
                                {!previewMode && (
                                  <button
                                    onClick={() => handleDeleteChecklistItem(item.id)}
                                    className="p-1 text-gray-300 hover:text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                        </div>

                        {video.checklist_items?.filter((item: any) => item.stage_name === video.status).length === 0 && (
                          <div className="text-center py-6">
                            <p className="text-[12px] text-gray-400">No tasks for this stage</p>
                          </div>
                        )}

                        {!previewMode && (
                          <div className="flex items-center gap-2 p-3 bg-white border-t border-gray-100">
                            <Input
                              placeholder="Add a task..."
                              value={newChecklistItem}
                              onChange={(e) => setNewChecklistItem(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  handleAddChecklistItem();
                                }
                              }}
                              className="h-8 text-[13px] bg-gray-50 border-gray-200 placeholder:text-gray-400 focus:bg-white flex-1"
                            />
                            <Button
                              onClick={handleAddChecklistItem}
                              disabled={!newChecklistItem.trim()}
                              size="sm"
                              className="h-8 px-3 bg-gray-900 hover:bg-gray-800 text-white disabled:bg-gray-200 disabled:text-gray-400"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Attachments */}
                  <div>
                    <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">
                      Attachments
                    </h3>
                    <VideoAttachmentsTab
                      projectId={projectId}
                      videoId={videoId || ""}
                      videoTitle={video.title}
                      initialAttachments={video.attachments}
                      previewMode={previewMode}
                      onChange={handleVideoUpdated}
                    />
                  </div>
                </div>

                {/* Right Column - Activity/Chat + Attachment Preview */}
                <div className="w-[340px] border-l border-gray-100 bg-gray-50/50 flex-shrink-0 flex flex-col">
                  {/* Tab Header */}
                  <div className="px-5 pt-4 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                      <button
                        onClick={() => setActiveRightTab("activity")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeRightTab === "activity"
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                          }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Activity
                      </button>
                      <button
                        onClick={() => setActiveRightTab("chat")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeRightTab === "chat"
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                          }`}
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                        Chat
                      </button>
                    </div>
                  </div>

                  {/* Tab Content */}
                  <div className="flex-1 overflow-y-auto p-5">
                    <VideoCommentsTab
                      projectId={projectId}
                      videoId={videoId || ""}
                      onChange={handleVideoUpdated}
                      mode={activeRightTab}
                      activityRefreshKey={activityRefreshKey}
                    />
                  </div>

                  {/* Attachment preview - bottom right */}
                  {(() => {
                    const imageExts = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"];
                    const isImage = (a: { file_url?: string; file_type?: string; name?: string }) =>
                      a.file_type === "image" ||
                      (typeof a.file_type === "string" && a.file_type.startsWith("image/")) ||
                      (a.file_url && imageExts.some((ext) => a.file_url!.toLowerCase().includes(`.${ext}`))) ||
                      (a.name && imageExts.some((ext) => a.name!.toLowerCase().endsWith(`.${ext}`)));
                    const firstImage = video.attachments?.find(isImage) ?? video.attachments?.[0];
                    if (!firstImage || !projectId || !videoId) return null;
                    const apiUrl = `/api/projects/${projectId}/videos/${videoId}/attachments/${firstImage.id}/image`;
                    const directUrl = firstImage.file_url && (firstImage.file_url.startsWith("http://") || firstImage.file_url.startsWith("https://"))
                      ? firstImage.file_url
                      : null;
                    return (
                      <div className="p-4 pt-0 flex justify-end">
                        <div className="w-[200px] h-[140px] rounded-lg overflow-hidden border border-gray-200 bg-white shadow-sm flex items-center justify-center">
                          <img
                            src={directUrl || apiUrl}
                            alt={firstImage.name || "Attachment"}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="sm:max-w-[400px] p-0 gap-0 border-gray-200 rounded-xl shadow-xl">
          <DialogHeader className="px-5 pt-5 pb-0">
            <DialogTitle className="text-base font-semibold text-gray-900">Delete item</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 mt-1">
              Are you sure you want to delete &apos;{video?.title}&apos;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDeleteConfirm(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={handleDeleteVideo}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Completion Modal */}
      {video && (
        <VideoCompletionModal
          open={showCompletionModal}
          onOpenChange={setShowCompletionModal}
          projectId={projectId}
          videoId={video.id}
          videoTitle={video.title}
          currentAssignees={video.assignees}
          onComplete={() => {
            setShowCompletionModal(false);
            onOpenChange(false);
            onSuccess();
          }}
        />
      )}
    </Dialog>
  );
}