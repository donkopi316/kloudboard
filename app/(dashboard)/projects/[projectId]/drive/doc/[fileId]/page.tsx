"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { getCachedDoc, setCachedDoc } from "@/lib/drive/doc-cache";
import { getSafeSession } from "@/lib/supabase/client";
import { DocumentEditor } from "@/components/drive/document-editor";
import { DocumentTabsSidebar } from "@/components/drive/document-tabs-sidebar";
import { ShareDocumentModal } from "@/components/drive/share-document-modal";
import {
  migrateToTabbedFormat,
  findTab,
  countTabs,
  updateTabContent,
  removeTab,
  duplicateTab,
  createTab,
  extractHeadings,
  type TabbedDocumentContent,
  type DocumentTab,
} from "@/lib/types/document-tabs.types";
import {
  Loader2,
  Share2,
  AlertCircle,
  FileDown,
  Trash2,
  Menu,
  MoreHorizontal,
  MessageSquareText,
  Pencil,
  Undo,
  Redo,
  Link2,
  Copy,
  Check,
  UserPlus,
} from "lucide-react";
import Image from "next/image";
import { DocEditorSkeleton } from "@/components/skeletons/doc-editor-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/contexts/sidebar-context";
import { ClientOnly } from "@/components/ui/client-only";
import { GlobalInbox } from "@/components/notifications/global-inbox";
import { CommentsPanel } from "@/components/drive/comments-panel";
import { useAiPanel } from "@/contexts/ai-panel-context";
import { isOfficeDocument, resolveDriveFileMimeType } from "@/lib/utils/file-types";

function findFirstTab(tabs: DocumentTab[]): DocumentTab | null {
  if (tabs.length === 0) return null;
  return tabs[0];
}

interface DriveFile {
  id: string;
  name: string;
  document_content: any;
  project_id: string;
  mime_type: string;
  updated_at: string;
  uploaded_by?: string;
}

export default function DocumentPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { mode, setMode, setMobileOpen } = useSidebar();

  const projectId = params.projectId as string;
  const fileId = params.fileId as string;

  const cachedDoc = useRef(getCachedDoc(fileId)).current;
  const [file, setFile] = useState<DriveFile | null>(cachedDoc ?? null);
  const [loading, setLoading] = useState(!cachedDoc);
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [documentName, setDocumentName] = useState(() =>
    cachedDoc ? cachedDoc.name.replace(/\.(doc|docx|kloudboard|kdoc)$/i, "") : "",
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const aiPanel = useAiPanel();
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [savingOverlayOpen, setSavingOverlayOpen] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [saveCompleted, setSaveCompleted] = useState(false);
  const editorRef = useRef<{ getHTML: () => string } | null>(null);
  const [tabbedContent, setTabbedContent] = useState<TabbedDocumentContent | null>(() => {
    if (cachedDoc?.document_content) {
      const tabbed = migrateToTabbedFormat(cachedDoc.document_content);
      return tabbed;
    }
    return null;
  });
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    if (cachedDoc?.document_content) {
      const tabbed = migrateToTabbedFormat(cachedDoc.document_content);
      return tabbed.activeTabId;
    }
    return "";
  });
  // For uploaded Office binaries — rendered as HTML via mammoth.js (.docx) or
  // an "unsupported" message for other formats. We avoid Microsoft's Office
  // Online Viewer because it can't fetch presigned URLs from localhost / from
  // any backend that proxies the file.
  const [officeViewerHtml, setOfficeViewerHtml] = useState<string | null>(null);
  const [officeViewerError, setOfficeViewerError] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; user_id: string; email?: string; full_name?: string; avatar_url?: string | null }>>([]);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const { user: authUser } = useAuth();

  // Full-width editor: hide global sidebar on mount, restore on unmount
  useEffect(() => {
    setMode("hidden");
    return () => {
      setMode("expanded");
      // Clear editor ref when leaving the doc page
      aiPanel.editorRef.current = null;
    };
  }, [setMode, aiPanel.editorRef]);

  useEffect(() => {
    if (authUser?.id) {
      setCurrentUserId(authUser.id);
    }
  }, [authUser]);

  // Fetch team members for @mention in comments
  useEffect(() => {
    async function loadTeamMembers() {
      try {
        const session = await getSafeSession();
        const headers: HeadersInit = {};
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

        const res = await fetch(`/api/projects/${projectId}/team`, {
          credentials: "include",
          headers,
        });
        if (!res.ok) return;
        const data = await res.json();
        const mapped = (data.members || []).map((m: any) => ({
          id: m.id,
          user_id: m.user_id || m.id,
          email: m.email ?? "",
          full_name: m.full_name || m.name || null,
          avatar_url: m.avatar_url || null,
        }));
        setTeamMembers(mapped);
      } catch {
        // Non-critical
      }
    }
    loadTeamMembers();
  }, [projectId]);

  // Load or auto-create share token for inline link preview
  useEffect(() => {
    (async () => {
      try {
        const session = await getSafeSession();
        const headers: HeadersInit = {};
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

        const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
          credentials: "include",
          headers,
        });
        if (!res.ok) return;
        const { file: doc } = await res.json();

        if (doc?.share_token) {
          setShareToken(doc.share_token);
          return;
        }

        // Auto-generate a share token
        const token = `dc-${fileId.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        const patchHeaders: HeadersInit = { "Content-Type": "application/json" };
        if (session?.access_token) patchHeaders.Authorization = `Bearer ${session.access_token}`;
        const patchRes = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
          method: "PATCH",
          credentials: "include",
          headers: patchHeaders,
          body: JSON.stringify({ share_mode: "private", share_token: token }),
        });
        if (patchRes.ok) setShareToken(token);
      } catch {
        // non-critical
      }
    })();
  }, [projectId, fileId]);

  useEffect(() => {
    async function loadDocument() {
      try {
        const session = await getSafeSession();
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

        const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
          credentials: "include",
          headers,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to load (${res.status})`);
        }
        const { file: data } = await res.json();
        setFile(data);
        setDocumentName(data.name.replace(/\.(doc|docx|kloudboard|kdoc)$/i, ""));
        setLastSaved(new Date(data.updated_at));
        // Update the cache with fresh data
        setCachedDoc(fileId, data);

        // Uploaded Office binary — fetch the file as a blob and convert
        // .docx → HTML via mammoth.js (in-browser, no MS round-trip).
        const resolvedMime = resolveDriveFileMimeType(data.name, data.mime_type);
        if (isOfficeDocument(resolvedMime)) {
          const isDocx =
            resolvedMime ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

          if (!isDocx) {
            setOfficeViewerError(
              "Inline preview is only supported for .docx files. Use Download to open this in Word.",
            );
            return;
          }

          try {
            // Use the same-origin /content endpoint (authed via session) so we
            // never depend on CORS or external URL accessibility.
            const fileRes = await fetch(
              `/api/projects/${projectId}/drive/files/${fileId}/content`,
              { credentials: "include", headers },
            );
            if (!fileRes.ok) throw new Error(`download failed (${fileRes.status})`);
            const arrayBuffer = await fileRes.arrayBuffer();

            const mammoth = await import("mammoth");
            const result = await mammoth.convertToHtml({ arrayBuffer });
            setOfficeViewerHtml(result.value || "<p><em>Empty document.</em></p>");
          } catch (err) {
            console.error("[Drive] Office viewer load failed:", err);
            setOfficeViewerError(
              "Could not render this document inline. Use Download to open it in Word.",
            );
          }
          return;
        }

        // Migrate to tabbed format
        const tabbed = migrateToTabbedFormat(data.document_content);
        setTabbedContent(tabbed);
        setActiveTabId(tabbed.activeTabId);
      } catch (error) {
        console.error("Error loading document:", error);
        toast({
          title: "Error loading document",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    }

    loadDocument();
  }, [fileId, projectId, toast]);

  const saveTabbedContent = useCallback(async (tabbed: TabbedDocumentContent) => {
    if (!file) return;

    try {
      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "PATCH",
        credentials: "include",
        headers,
        body: JSON.stringify({ document_content: tabbed }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save");
      }
      setLastSaved(new Date());
    } catch (error) {
      console.error("Error saving document:", error);
      toast({
        title: "Failed to save",
        description: "Your changes may not be saved. Please try again.",
        variant: "destructive",
      });
      throw error;
    }
  }, [file, fileId, projectId, toast]);

  // Called by the editor when content changes — updates the active tab's content and saves
  const tabbedContentRef = useRef(tabbedContent);
  useEffect(() => { tabbedContentRef.current = tabbedContent; }, [tabbedContent]);

  const saveContent = useCallback(async (content: any) => {
    const current = tabbedContentRef.current;
    if (!current) return;

    const updatedTabs = updateTabContent(current.tabs, activeTabId, content);
    const updated: TabbedDocumentContent = { ...current, tabs: updatedTabs, activeTabId };
    setTabbedContent(updated);
    await saveTabbedContent(updated);
  }, [activeTabId, saveTabbedContent]);

  const handleSaveStatusChange = useCallback((status: "idle" | "pending" | "saving" | "saved" | "error") => {
    setSaveStatus(status);
  }, []);

  // Derive active tab content and headings
  const activeTab = useMemo(
    () => (tabbedContent ? findTab(tabbedContent.tabs, activeTabId) : null),
    [tabbedContent, activeTabId],
  );
  const activeContent = activeTab?.content;
  const headings = useMemo(() => extractHeadings(activeContent), [activeContent]);
  const totalTabCount = useMemo(
    () => (tabbedContent ? countTabs(tabbedContent.tabs) : 0),
    [tabbedContent],
  );

  // Helper to update tabs + persist
  const updateAndSave = useCallback((updater: (prev: TabbedDocumentContent) => TabbedDocumentContent) => {
    setTabbedContent((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveTabbedContent(next);
      return next;
    });
  }, [saveTabbedContent]);

  // --- Tab operations ---
  const handleSelectTab = useCallback((tabId: string) => {
    if (tabId === activeTabId) return;
    setActiveTabId(tabId);
    updateAndSave((prev) => ({ ...prev, activeTabId: tabId }));
  }, [activeTabId, updateAndSave]);

  const handleAddTab = useCallback(() => {
    const newTab = createTab(`Tab ${totalTabCount + 1}`);
    updateAndSave((prev) => ({
      ...prev,
      tabs: [...prev.tabs, newTab],
      activeTabId: newTab.id,
    }));
    setActiveTabId(newTab.id);
  }, [totalTabCount, updateAndSave]);

  const handleAddSubtab = useCallback((parentId: string) => {
    const newTab = createTab("Subtab");
    updateAndSave((prev) => {
      const addChild = (tabs: DocumentTab[]): DocumentTab[] =>
        tabs.map((t) =>
          t.id === parentId
            ? { ...t, children: [...t.children, newTab], collapsed: false }
            : { ...t, children: addChild(t.children) },
        );
      return { ...prev, tabs: addChild(prev.tabs), activeTabId: newTab.id };
    });
    setActiveTabId(newTab.id);
  }, [updateAndSave]);

  const handleRenameTab = useCallback((tabId: string, newName: string) => {
    updateAndSave((prev) => {
      const rename = (tabs: DocumentTab[]): DocumentTab[] =>
        tabs.map((t) =>
          t.id === tabId
            ? { ...t, name: newName }
            : { ...t, children: rename(t.children) },
        );
      return { ...prev, tabs: rename(prev.tabs) };
    });
  }, [updateAndSave]);

  const handleDuplicateTab = useCallback((tabId: string) => {
    updateAndSave((prev) => {
      const insertDuplicate = (tabs: DocumentTab[]): DocumentTab[] => {
        const result: DocumentTab[] = [];
        for (const tab of tabs) {
          result.push({ ...tab, children: insertDuplicate(tab.children) });
          if (tab.id === tabId) {
            result.push(duplicateTab(tab));
          }
        }
        return result;
      };
      return { ...prev, tabs: insertDuplicate(prev.tabs) };
    });
  }, [updateAndSave]);

  const handleDeleteTab = useCallback((tabId: string) => {
    if (totalTabCount <= 1) return;

    updateAndSave((prev) => {
      const newTabs = removeTab(prev.tabs, tabId);
      // If we deleted the active tab, pick the first tab
      let newActiveId = prev.activeTabId;
      if (prev.activeTabId === tabId) {
        const firstTab = findFirstTab(newTabs);
        newActiveId = firstTab?.id || "";
      }
      return { ...prev, tabs: newTabs, activeTabId: newActiveId };
    });

    if (activeTabId === tabId) {
      setTabbedContent((prev) => {
        if (!prev) return prev;
        const firstTab = findFirstTab(prev.tabs);
        if (firstTab) setActiveTabId(firstTab.id);
        return prev;
      });
    }
  }, [totalTabCount, activeTabId, updateAndSave]);

  const handleMoveTab = useCallback((tabId: string, direction: "up" | "down") => {
    updateAndSave((prev) => {
      const move = (tabs: DocumentTab[]): DocumentTab[] => {
        const idx = tabs.findIndex((t) => t.id === tabId);
        if (idx !== -1) {
          const swapIdx = direction === "up" ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= tabs.length) return tabs;
          const result = [...tabs];
          [result[idx], result[swapIdx]] = [result[swapIdx], result[idx]];
          return result;
        }
        return tabs.map((t) => ({ ...t, children: move(t.children) }));
      };
      return { ...prev, tabs: move(prev.tabs) };
    });
  }, [updateAndSave]);

  const handleToggleCollapse = useCallback((tabId: string) => {
    updateAndSave((prev) => {
      const toggle = (tabs: DocumentTab[]): DocumentTab[] =>
        tabs.map((t) =>
          t.id === tabId
            ? { ...t, collapsed: !t.collapsed }
            : { ...t, children: toggle(t.children) },
        );
      return { ...prev, tabs: toggle(prev.tabs) };
    });
  }, [updateAndSave]);

  const downloadAsPDF = useCallback(async () => {
    toast({ title: "Preparing PDF...", description: "This may take a moment" });

    const editorElement = document.querySelector('.ProseMirror') as HTMLElement;
    if (!editorElement) {
      toast({ title: "Error", description: "Could not find document content", variant: "destructive" });
      return;
    }

    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const canvas = await html2canvas(editorElement, {
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
      } as any);

      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      const pdf = new jsPDF('p', 'mm', 'a4');
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`${documentName}.pdf`);
      toast({ title: "Downloaded", description: `${documentName}.pdf` });
    } catch (error) {
      console.error('PDF generation error:', error);
      toast({ title: "Error", description: "Failed to generate PDF", variant: "destructive" });
    }
  }, [documentName, toast]);

  const downloadAsWord = useCallback(async () => {
    toast({ title: "Preparing Word document..." });

    const editorElement = document.querySelector('.ProseMirror');
    if (!editorElement) {
      toast({ title: "Error", description: "Could not find document content", variant: "destructive" });
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
        <head>
          <meta charset="utf-8">
          <title>${documentName}</title>
          <style>
            body { font-family: Arial, sans-serif; }
            table { border-collapse: collapse; }
            th, td { border: 1px solid #000; padding: 5px; }
          </style>
        </head>
        <body>
          ${editorElement.innerHTML}
        </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${documentName}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast({ title: "Downloaded", description: `${documentName}.doc` });
  }, [documentName, toast]);

  const deleteDocument = useCallback(async () => {
    if (deleteConfirmText !== "DELETE") return;

    setIsDeleting(true);
    try {
      const session = await getSafeSession();
      const headers: HeadersInit = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "DELETE",
        credentials: "include",
        headers,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete");
      }

      toast({ title: "Document deleted" });
      router.push(`/projects/${projectId}/drive`);
    } catch (error) {
      console.error("Error deleting document:", error);
      toast({ title: "Failed to delete", variant: "destructive" });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  }, [deleteConfirmText, fileId, projectId, router, toast]);

  const saveName = async () => {
    if (!file || !documentName.trim()) return;

    const newName = documentName.trim() + ".kloudboard";
    if (newName === file.name) {
      setIsEditing(false);
      return;
    }

    try {
      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "PATCH",
        credentials: "include",
        headers,
        body: JSON.stringify({ name: newName }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to rename");
      }
      setFile({ ...file, name: newName });
      setIsEditing(false);
      toast({ title: "Document renamed" });
    } catch (error) {
      console.error("Error renaming document:", error);
      toast({
        title: "Failed to rename",
        variant: "destructive",
      });
    }
  };

  const hasUnsavedChanges = saveStatus === "pending" || saveStatus === "saving" || saveStatus === "error";

  const isDocumentOwner = Boolean(
    file && authUser?.id && file.uploaded_by && file.uploaded_by === authUser.id
  );

  const navigateWithGuard = useCallback((href: string) => {
    if (hasUnsavedChanges) {
      setPendingNavigation(href);
      setSavingOverlayOpen(true);
      setSaveCompleted(false);
    } else {
      router.push(href);
    }
  }, [hasUnsavedChanges, router]);

  // Auto-navigate once save completes while overlay is open
  useEffect(() => {
    if (savingOverlayOpen && pendingNavigation && saveStatus === "saved") {
      setSaveCompleted(true);
      const timeout = setTimeout(() => {
        setSavingOverlayOpen(false);
        router.push(pendingNavigation);
        setPendingNavigation(null);
        setSaveCompleted(false);
      }, 600);
      return () => clearTimeout(timeout);
    }
  }, [savingOverlayOpen, pendingNavigation, saveStatus, router]);

  if (loading) {
    return <DocEditorSkeleton />;
  }

  if (!file) {
    return (
      <div className="h-full w-full flex flex-col overflow-hidden bg-white">
        <div className="flex-1 flex flex-col items-center justify-center">
          <p className="text-muted-foreground mb-4">Document not found</p>
          <Button variant="outline" onClick={() => router.back()}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  const saveIndicator = (
    <span className="flex items-center gap-1 shrink-0 text-xs">
      {saveStatus === "saving" && (
        <span className="flex items-center gap-1 text-gray-400">
          <Loader2 className="h-3 w-3 animate-spin" />
          Syncing to Drive...
        </span>
      )}
      {(saveStatus === "saved" || (saveStatus === "idle" && lastSaved)) && (
        <span className="text-gray-400">Synced to Drive</span>
      )}
      {saveStatus === "error" && (
        <span className="flex items-center gap-1 text-red-500">
          <AlertCircle className="h-3 w-3" />
          Failed
        </span>
      )}
    </span>
  );

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-white">
      {/* Header */}
      <header className="flex-shrink-0 bg-white border-b border-gray-100">
        <div className="h-12 px-3 md:px-4 flex items-center">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* Hamburger — mobile: opens sidebar sheet, desktop: expands sidebar */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setMobileOpen(true);
                } else {
                  setMode(mode === "hidden" ? "expanded" : "hidden");
                }
              }}
            >
              <Menu className="h-4 w-4" />
            </Button>

            {/* Breadcrumb — Drive > DocName (editable) */}
            <nav className="flex items-center gap-2 text-[13px] min-w-0">
              <button
                onClick={() => navigateWithGuard(`/projects/${projectId}/drive`)}
                className="hidden md:inline text-gray-500 hover:text-gray-700 transition-colors shrink-0"
              >
                Drive
              </button>
              <span className="hidden md:inline text-gray-300 shrink-0">/</span>
              {isEditing && isDocumentOwner ? (
                <Input
                  value={documentName}
                  onChange={(e) => setDocumentName(e.target.value)}
                  onBlur={saveName}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveName();
                    if (e.key === "Escape") {
                      setDocumentName(file.name.replace(/\.(doc|docx|kloudboard)$/i, ""));
                      setIsEditing(false);
                    }
                  }}
                  className="h-7 w-40 md:w-56 text-[13px] font-semibold px-1.5 py-0 border-gray-300 focus:border-gray-400"
                  autoFocus
                />
              ) : (
                <span
                  className={cn(
                    "text-gray-900 font-semibold truncate max-w-[120px] md:max-w-sm block",
                    isDocumentOwner && "cursor-pointer hover:bg-gray-100 px-1.5 -mx-0.5 rounded transition-colors"
                  )}
                  onClick={() => isDocumentOwner && setIsEditing(true)}
                  onKeyDown={(e) => isDocumentOwner && e.key === "Enter" && setIsEditing(true)}
                  role={isDocumentOwner ? "button" : undefined}
                  tabIndex={isDocumentOwner ? 0 : undefined}
                >
                  {documentName}
                </span>
              )}
            </nav>

            {/* Save indicator */}
            <span className="hidden md:inline text-gray-300 select-none shrink-0">·</span>
            <span className="hidden md:inline">{saveIndicator}</span>
          </div>

          {/* Right side actions */}
          <div className="flex items-center gap-1 md:gap-2 shrink-0">
            {/* Share link bar */}
            <div className="hidden md:flex items-center h-8 rounded-lg border border-[#E4E7EB] overflow-hidden shrink-0">
              <div className="flex items-center gap-1.5 px-2.5 h-full min-w-0 max-w-[260px]">
                <Link2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                {shareToken ? (
                  <span className="text-xs text-gray-500 truncate">
                    {typeof window !== "undefined" ? `${window.location.host}/share/doc/${shareToken}` : ""}
                  </span>
                ) : (
                  <span className="h-3 w-28 rounded bg-gray-100 animate-pulse" />
                )}
              </div>
              <div className="w-px h-4 bg-[#E4E7EB]" />
              <button
                onClick={() => {
                  if (!shareToken) return;
                  const url = `${window.location.origin}/share/doc/${shareToken}`;
                  navigator.clipboard.writeText(url);
                  setShareLinkCopied(true);
                  setTimeout(() => setShareLinkCopied(false), 2000);
                }}
                disabled={!shareToken}
                className="flex items-center justify-center w-8 h-full hover:bg-gray-50 transition-colors disabled:opacity-40"
                title="Copy link"
              >
                {shareLinkCopied ? (
                  <Check className="h-3.5 w-3.5 text-green-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-gray-400" />
                )}
              </button>
              <div className="w-px h-4 bg-[#E4E7EB]" />
              <button
                onClick={() => setShareModalOpen(true)}
                className="flex items-center justify-center w-8 h-full hover:bg-gray-50 transition-colors"
                title="Share settings"
              >
                <UserPlus className="h-3.5 w-3.5 text-gray-500" />
              </button>
            </div>

            <Button
              variant="ghost"
              size="icon"
              className={`h-8 w-8 ${commentsOpen ? "bg-gray-100" : ""}`}
              title="Comments"
              onClick={() => setCommentsOpen(!commentsOpen)}
            >
              <MessageSquareText className="h-4 w-4" />
            </Button>

            {isDocumentOwner && (
              <Button
                size="sm"
                className="gap-1.5 h-8 text-xs bg-gray-900 text-white hover:bg-gray-800 rounded-lg"
                onClick={() => setShareModalOpen(true)}
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share</span>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onSelect={() => document.execCommand("undo")}>
                  <Undo className="h-4 w-4 mr-2" />
                  Undo
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => document.execCommand("redo")}>
                  <Redo className="h-4 w-4 mr-2" />
                  Redo
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadAsPDF}>
                  <FileDown className="h-4 w-4 mr-2" />
                  Download as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadAsWord}>
                  <FileDown className="h-4 w-4 mr-2" />
                  Download as Word
                </DropdownMenuItem>
                {isDocumentOwner && (
                  <>
                    <DropdownMenuItem onClick={() => setIsEditing(true)}>
                      <Pencil className="h-4 w-4 mr-2" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setDeleteDialogOpen(true)}
                      className="text-red-600 focus:text-red-600 focus:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete document
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <ClientOnly fallback={<div className="hidden md:block h-8 w-8" />}>
              <div className="hidden md:block">
                <GlobalInbox />
              </div>
            </ClientOnly>
          </div>
        </div>
      </header>

      {/* Editor area — tabs sidebar rendered inside editor's scroll area */}
      <div className="flex-1 overflow-hidden">
        {officeViewerHtml || officeViewerError ? (
          <div className="h-full overflow-auto bg-[#f9fafb]">
            <div className="mx-auto my-8 max-w-3xl rounded-2xl border border-[#E4E7EB] bg-white px-16 py-16 shadow-sm">
              {officeViewerError ? (
                <div className="text-center text-sm text-gray-500">{officeViewerError}</div>
              ) : (
                <div
                  className="docx-viewer"
                  // mammoth.js produces sanitized HTML from a .docx the user
                  // already has access to via Drive permissions.
                  dangerouslySetInnerHTML={{ __html: officeViewerHtml! }}
                />
              )}
            </div>
          </div>
        ) : (
        <DocumentEditor
          key={activeTabId}
          initialContent={activeContent}
          onSave={saveContent}
          onSaveStatusChange={handleSaveStatusChange}
          documentId={fileId}
          currentUserId={currentUserId || undefined}
          currentUserName={authUser?.full_name || undefined}
          currentUserAvatar={authUser?.avatar_url || undefined}
          teamMembers={teamMembers}
          onEditorReady={(editor) => {
            aiPanel.editorRef.current = editor;
          }}
          onAiPanelTrigger={(ctx) => {
            aiPanel.setSelectedContext(ctx.text ? ctx : null);
            aiPanel.open();
          }}
          leftPanel={
            tabbedContent ? (
              <DocumentTabsSidebar
                tabs={tabbedContent.tabs}
                activeTabId={activeTabId}
                headings={headings}
                canDeleteTab={totalTabCount > 1}
                canManageTabs={isDocumentOwner}
                onSelectTab={handleSelectTab}
                onAddTab={handleAddTab}
                onAddSubtab={handleAddSubtab}
                onRenameTab={handleRenameTab}
                onDuplicateTab={handleDuplicateTab}
                onDeleteTab={handleDeleteTab}
                onMoveTab={handleMoveTab}
                onToggleCollapse={handleToggleCollapse}
              />
            ) : undefined
          }
          rightPanelOpen={commentsOpen}
          rightPanel={
            commentsOpen ? (
              <CommentsPanel
                documentId={fileId}
                onClose={() => setCommentsOpen(false)}
              />
            ) : null
          }
        />
        )}
      </div>

      <ShareDocumentModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        documentId={fileId}
        documentName={documentName}
        projectId={projectId}
        canManageShare={isDocumentOwner}
      />

      {savingOverlayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="flex flex-col items-center">
            <Image
              src="/logo.png"
              alt="Saving..."
              width={80}
              height={80}
              className={saveCompleted ? "brightness-0 invert" : "brightness-0 invert opacity-60 animate-pulse"}
              priority
            />
            <p className="mt-4 text-base font-medium tracking-wide text-white/90">
              {saveCompleted ? "Synced to Drive" : saveStatus === "error" ? "Failed to sync" : "Syncing to Drive..."}
            </p>
            {saveStatus === "error" && !saveCompleted && (
              <div className="flex gap-2 mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs bg-white/10 border-white/20 text-white hover:bg-white/20"
                  onClick={() => {
                    setSavingOverlayOpen(false);
                    setPendingNavigation(null);
                  }}
                >
                  Go back
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs bg-red-600 text-white hover:bg-red-700"
                  onClick={() => {
                    setSavingOverlayOpen(false);
                    if (pendingNavigation) {
                      router.push(pendingNavigation);
                      setPendingNavigation(null);
                    }
                  }}
                >
                  Discard
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <AlertDialogHeader className="p-0">
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1">
                <AlertDialogTitle className="text-lg font-semibold text-gray-900">
                  Delete document
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm text-gray-500">
                  This will permanently delete &ldquo;{documentName}&rdquo; and all its comments.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <div className="px-5 py-4 space-y-3">
            <label className="block text-xs font-medium text-gray-700">
              Type DELETE to confirm
            </label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
              placeholder="DELETE"
              className="font-mono"
            />
          </div>
          <AlertDialogFooter className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 sm:space-x-0">
            <AlertDialogCancel onClick={() => setDeleteConfirmText("")} className="mt-0">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={deleteDocument}
              disabled={deleteConfirmText !== "DELETE" || isDeleting}
              className="bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete Document"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
