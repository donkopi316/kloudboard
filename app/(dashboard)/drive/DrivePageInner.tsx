"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { DriveSidebar, DriveSection } from "@/components/drive/drive-sidebar";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DriveContent } from "@/components/drive/drive-content";
import { DriveContentSkeleton } from "@/components/skeletons/drive-skeleton";
import { useProjectUploads, useUploadContext } from "@/contexts/upload-context";
import { MAX_FILE_SIZE_BYTES, isFileTooLarge, formatMaxFileSize } from "@/lib/file-upload";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { isDriveFileReviewable, isOfficeDocument, resolveDriveFileMimeType } from "@/lib/utils/file-types";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import {
  DriveFile,
  SortBy,
  SortOrder,
  type DriveFolderPermissionLevel,
} from "@/lib/types/drive.types";
import { usePersistedDriveViewMode } from "@/hooks/use-drive-view-mode";
import {
  levelAllowsDelete,
  levelAllowsEdit,
  levelAllowsManage,
  levelAllowsUpload,
} from "@/lib/drive-folder-access";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useWorkspaceStorageQuota } from "@/hooks/use-workspace-storage-quota";
import { useDriveRecentFiles } from "@/hooks/use-drive-recent-files";
import { formatBytes, getStorageWarningLevel } from "@/lib/storage";
import { getAuthHeaders, apiFetch } from "@/lib/api-client";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { StorageLimitBanner, StorageBlockedModal } from "@/components/storage";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { useDriveFiles } from "@/hooks/use-drive-files";


function DrivePageContent() {
  const [viewMode, setViewMode] = usePersistedDriveViewMode();
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>([]);
  const [createFolderModalOpen, setCreateFolderModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [reviewFile, setReviewFile] = useState<DriveFile | null>(null);
  // Seed from React Query cache (prefetched in layout) to avoid skeleton flash
  const resolvedInitProjectId = typeof window !== "undefined" ? localStorage.getItem("selectedProjectId") : null;
  const { data: prefetchedDrive } = useDriveFiles(resolvedInitProjectId);
  const [files, setFiles] = useState<DriveFile[]>(() => prefetchedDrive?.files ?? []);
  const [folderSharePermission, setFolderSharePermission] =
    useState<DriveFolderPermissionLevel | null>(() => prefetchedDrive?.folderSharePermission ?? null);
  const [loading, setLoading] = useState(() => !prefetchedDrive);
  const [projectId, setProjectId] = useState<string | null>(resolvedInitProjectId);
  const [storageBlockedOpen, setStorageBlockedOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeSection, setActiveSection] = useState<DriveSection>('my-drive');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { can, isOwner } = useProjectPermissionsContext();
  const uploadContext = useUploadContext();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Preview mode support: ?preview=true&section=starred&review=true
  const previewMode = searchParams.get("preview") === "true";
  const previewSection = searchParams.get("section") as DriveSection | null;
  const previewReview = searchParams.get("review") === "true";

  // Set section from URL param in preview mode
  useEffect(() => {
    if (previewMode && previewSection) {
      setActiveSection(previewSection);
    }
  }, [previewMode, previewSection]);

  // Show review viewer in preview mode
  useEffect(() => {
    if (previewMode && previewReview) {
      setReviewFile(null);
    }
  }, [previewMode, previewReview]);

  const handleSectionChange = (section: DriveSection) => {
    setLoading(true);
    setActiveSection(section);
    setCurrentFolder(null);
    setFolderPath([]);
    setSearchQuery("");
    setSelectedItems(new Set());
    setMobileSidebarOpen(false);
  };

  const handleOpenFolder = (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    setLoading(true);
    setCurrentFolder(folder.id);
    setFolderPath(prev => [...prev, { id: folder.id, name: folder.name }]);
    setSelectedItems(new Set());
  };

  const handleNavigateToFolder = (index: number) => {
    setLoading(true);
    if (index < 0) {
      // Go to root
      setCurrentFolder(null);
      setFolderPath([]);
    } else {
      // Go to specific folder in path
      const targetFolder = folderPath[index];
      setCurrentFolder(targetFolder.id);
      setFolderPath(prev => prev.slice(0, index + 1));
    }
    setSelectedItems(new Set());
  };

  const getProjectId = () => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId");
    }
    return null;
  };

  const currentProjectId = projectId || getProjectId();
  const shareCap = isOwner ? null : folderSharePermission;
  const effectiveCanUpload =
    !previewMode && !!currentProjectId && can("drive_upload_files") && levelAllowsUpload(shareCap);
  const effectiveCanCreateFolder =
    !previewMode && !!currentProjectId && can("drive_create_folders") && levelAllowsUpload(shareCap);
  const effectiveCanManageFolders =
    !previewMode && !!currentProjectId && can("drive_manage_folders") && levelAllowsEdit(shareCap);
  const effectiveCanShareReviewLink =
    !previewMode &&
    !!currentProjectId &&
    can("drive_share_files") &&
    levelAllowsManage(shareCap);
  const effectiveCanStar =
    !previewMode && !!currentProjectId && levelAllowsEdit(shareCap);
  const effectiveCanDeleteFiles =
    !previewMode && !!currentProjectId && can("drive_delete_files") && levelAllowsDelete(shareCap);
  const { completedCount, isUploading } = useProjectUploads(currentProjectId);
  const { recentFiles, addRecent } = useDriveRecentFiles(currentProjectId);

  const handleDirectUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles?.length || !currentProjectId) return;

    const validFiles: File[] = [];
    for (const file of Array.from(selectedFiles)) {
      if (isFileTooLarge(file, MAX_FILE_SIZE_BYTES)) {
        toast({
          title: "File too large",
          description: `${file.name} exceeds the maximum size of ${formatMaxFileSize()}`,
          variant: "destructive",
        });
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      uploadContext.addUploads(validFiles, currentProjectId, currentFolder);
    }

    e.target.value = "";
  }, [currentProjectId, currentFolder, uploadContext, toast]);

  useEffect(() => {
    console.log('[Drive] Upload tracking state:', {
      projectId,
      currentProjectId,
      completedCount,
      isUploading
    });
  }, [projectId, currentProjectId, completedCount, isUploading]);

  const {
    quota,
    warningLevel,
    refresh: refreshQuota,
  } = useWorkspaceStorageQuota(currentProjectId);

  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchFiles = useCallback(async () => {
    // In preview mode, use mock data
    if (previewMode) {
      setFiles([]);
      setFolderSharePermission(null);
      setLoading(false);
      return;
    }

    const projectId = getProjectId();
    if (!projectId) {
      setFolderSharePermission(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const params = new URLSearchParams();

      if (activeSection === "trash") {
        params.set("trashed", "true");
      } else if (activeSection === "shared") {
        params.set("shared", "true");
        if (currentFolder) {
          params.set("parent_id", currentFolder);
        }
      } else if (activeSection === "kloudboard-uploads") {
        params.set("all_files", "true");
      } else if (activeSection === "starred") {
        params.set("starred", "true");
      } else if (debouncedSearch.trim()) {
        params.set("q", debouncedSearch.trim());
      } else if (currentFolder) {
        params.set("parent_id", currentFolder);
      }

      const url = `/api/projects/${projectId}/drive/files?${params.toString()}`;

      const response = await apiFetch(url);

      if (response.status === 404) {
        console.log('[Drive] Files endpoint returned 404');
        setFiles([]);
        setFolderSharePermission(null);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        console.error('[Drive] Error fetching files:', response.status, response.statusText);
        const errorText = await response.text().catch(() => 'Unknown error');
        console.error('[Drive] Error response:', errorText);
        setFiles([]);
        setFolderSharePermission(null);
        setLoading(false);
        return;
      }

      const data = await response.json();
      console.log('[Drive] Files fetched:', data.files?.length || 0, 'files');

      const mappedFiles: DriveFile[] = (data.files || []).map((file: any) => ({
        ...file,
        mimeType: file.mime_type,
        modifiedAt: new Date(file.updated_at),
        modifiedBy: "You",
        owner: "You",
        // Preserve backend "shared" flag so Shared section works
        shared: file.shared === true,
      }));

      console.log('[Drive] Mapped files:', mappedFiles.length, 'files');
      setFiles(mappedFiles);
      const validLevels: DriveFolderPermissionLevel[] = [
        "view",
        "edit",
        "upload",
        "delete",
        "manage",
      ];
      const fp = data.folderSharePermission as string | null | undefined;
      setFolderSharePermission(
        fp && validLevels.includes(fp as DriveFolderPermissionLevel)
          ? (fp as DriveFolderPermissionLevel)
          : null,
      );
    } catch (error) {
      console.error("[Drive] Error fetching files:", error);
      setFiles([]);
      setFolderSharePermission(null);
    } finally {
      setLoading(false);
    }
  }, [currentFolder, debouncedSearch, previewMode, activeSection]);

  const initialFetchSkippedRef = useRef(false);

  useEffect(() => {
    if (previewMode) {
      setFiles([]);
      setLoading(false);
      return;
    }
    const currentProjectId = getProjectId();
    setProjectId(currentProjectId);
    if (currentProjectId) {
      // Skip initial fetch if we have prefetched data for default root view
      if (!initialFetchSkippedRef.current && prefetchedDrive?.files && activeSection === "my-drive" && !currentFolder && !debouncedSearch.trim()) {
        initialFetchSkippedRef.current = true;
        setFiles(prefetchedDrive.files);
        setFolderSharePermission(prefetchedDrive.folderSharePermission);
        setLoading(false);
        return;
      }
      fetchFiles();
    }
  }, [previewMode]);

  useEffect(() => {
    // Skip the very first call if prefetched data was used
    if (!initialFetchSkippedRef.current || activeSection !== "my-drive" || currentFolder || debouncedSearch.trim()) {
      if (currentProjectId) {
        fetchFiles();
      }
    } else {
      initialFetchSkippedRef.current = false;
    }
  }, [fetchFiles, currentProjectId]);

  const lastRefetchAtCountRef = useRef(0);

  useEffect(() => {
    const uploadJustFinished =
      completedCount > 0 &&
      !isUploading &&
      currentProjectId &&
      completedCount !== lastRefetchAtCountRef.current;
    if (uploadJustFinished) {
      lastRefetchAtCountRef.current = completedCount;
      fetchFiles();
      refreshQuota();
    }
  }, [completedCount, isUploading, currentProjectId, fetchFiles, refreshQuota]);

  useEffect(() => {
    if (!createFolderModalOpen) {
      fetchFiles();
    }
  }, [createFolderModalOpen, fetchFiles]);

  useEffect(() => {
    const handleUploadComplete = (event: CustomEvent) => {
      const { projectId: uploadProjectId, parentId } = event.detail;
      const pid = getProjectId();
      if (uploadProjectId === pid && (!currentFolder || parentId === currentFolder)) {
        lastRefetchAtCountRef.current = 0;
        fetchFiles();
        refreshQuota();
      }
    };

    const handleStorageLimit = (event: CustomEvent) => {
      const { projectId: uploadProjectId } = event.detail;
      const pid = getProjectId();
      if (uploadProjectId !== pid) return;
      setStorageBlockedOpen(true);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("fileUploadCompleted", handleUploadComplete as EventListener);
      window.addEventListener("driveStorageLimitHit", handleStorageLimit as EventListener);
      return () => {
        window.removeEventListener("fileUploadCompleted", handleUploadComplete as EventListener);
        window.removeEventListener("driveStorageLimitHit", handleStorageLimit as EventListener);
      };
    }
  }, [fetchFiles, refreshQuota, currentFolder]);

  const handleSelectItem = (id: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedItems(newSelected);
  };

  const handleSelectAll = () => {
    if (selectedItems.size === files.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(files.map((f) => f.id)));
    }
  };

  const handleClearSelection = () => {
    setSelectedItems(new Set());
  };

  const handlePreviewFile = (file: DriveFile) => {
    const isKloudboardDoc = file.mime_type?.startsWith("application/kloudboard.") ||
      file.mimeType?.startsWith("application/kloudboard.");
    if (isKloudboardDoc) {
      // Open kloudboard documents in editor
      if (currentProjectId && !previewMode) {
        addRecent({ id: file.id, name: file.name, mime_type: file.mime_type || file.mimeType });
        router.push(`/projects/${currentProjectId}/drive/doc/${file.id}`);
      }
      return;
    }
    if (currentProjectId && !previewMode) {
      addRecent({ id: file.id, name: file.name, mime_type: file.mime_type || file.mimeType });
    }
    // Office binaries (.docx/.xlsx/.pptx) — open in our doc page, which renders
    // them via Microsoft's Office Online Viewer.
    const resolvedMime = resolveDriveFileMimeType(file.name, file.mime_type || file.mimeType);
    if (currentProjectId && !previewMode && isOfficeDocument(resolvedMime)) {
      router.push(`/projects/${currentProjectId}/drive/doc/${file.id}`);
      return;
    }
    if (isDriveFileReviewable(file)) {
      setReviewFile(file);
    } else {
      setPreviewFile(file);
    }
  };

  const handleOpenRecentFile = useCallback(
    async (fileId: string) => {
      const projectIdToUse = currentProjectId || getProjectId();
      if (!projectIdToUse || previewMode) return;
      try {
        const headers = await getAuthHeaders();
        const response = await fetch(
          `/api/projects/${projectIdToUse}/drive/files/${fileId}`,
          { credentials: "include", headers }
        );
        if (!response.ok) return;
        const data = await response.json();
        const file = data?.file as DriveFile | undefined;
        if (!file) return;
        const isKloudboardDoc = file.mime_type?.startsWith("application/kloudboard.") || file.mimeType?.startsWith("application/kloudboard.");
        if (isKloudboardDoc) {
          router.push(`/projects/${projectIdToUse}/drive/doc/${file.id}`);
          return;
        }
        const resolvedMime = resolveDriveFileMimeType(file.name, file.mime_type || file.mimeType);
        if (isOfficeDocument(resolvedMime)) {
          router.push(`/projects/${projectIdToUse}/drive/doc/${file.id}`);
          return;
        }
        if (isDriveFileReviewable(file)) {
          setReviewFile({ ...file, mimeType: file.mime_type || file.mimeType });
        } else {
          setPreviewFile({ ...file, mimeType: file.mime_type || file.mimeType });
        }
      } catch (err) {
        console.error("Error opening recent file:", err);
        toast({ title: "Error", description: "Could not open file", variant: "destructive" });
      }
    },
    [currentProjectId, previewMode, router, toast]
  );

  const handleStar = async (file: DriveFile) => {
    if (file.type !== "file") return;
    const projectIdToUse = currentProjectId || getProjectId();
    if (!projectIdToUse || previewMode) return;

    const starred = !file.starred;

    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, starred } : f))
    );
    toast({
      title: starred ? "Starred" : "Unstarred",
      description: starred ? `${file.name} added to starred` : `${file.name} removed from starred`,
    });

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Drive] Failed to get session for star:', error);
        }
      }

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(
        `/api/projects/${projectIdToUse}/drive/files/${file.id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers,
          body: JSON.stringify({ starred }),
        }
      );
      if (!response.ok) throw new Error("Failed to update star");
      fetchFiles();
    } catch (error) {
      console.error("Error toggling star:", error);
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, starred: file.starred } : f))
      );
      toast({
        title: "Error",
        description: "Failed to update file",
        variant: "destructive",
      });
    }
  };

  const handleTrashDrop = useCallback(async (fileId: string) => {
    const projectIdToUse = currentProjectId || getProjectId();
    if (!projectIdToUse || previewMode) return;

    const file = files.find((f) => f.id === fileId);
    if (!file || file.trashed) return;

    // Optimistic update
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, trashed: true } : f))
    );
    toast({
      title: "Moved to Trash",
      description: `${file.name} has been trashed`,
    });

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Drive] Failed to get session for trash:', error);
        }
      }

      const headers: HeadersInit = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(
        `/api/projects/${projectIdToUse}/drive/files/${fileId}`,
        {
          method: "DELETE",
          credentials: "include",
          headers,
        }
      );
      if (!response.ok) throw new Error("Failed to trash file");
      fetchFiles();
    } catch (error) {
      console.error("Error trashing file:", error);
      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, trashed: false } : f))
      );
      toast({
        title: "Error",
        description: "Failed to move file to trash",
        variant: "destructive",
      });
    }
  }, [currentProjectId, previewMode, files, toast, fetchFiles]);

  // Sort files
  const sortedFiles = [...files].sort((a, b) => {
    // Folders always come first
    if (a.type === "folder" && b.type !== "folder") return -1;
    if (a.type !== "folder" && b.type === "folder") return 1;

    let comparison = 0;
    switch (sortBy) {
      case "name":
        comparison = a.name.localeCompare(b.name);
        break;
      case "modified":
        comparison =
          new Date(b.modifiedAt || 0).getTime() - new Date(a.modifiedAt || 0).getTime();
        break;
      case "size":
        comparison = (a.size || 0) - (b.size || 0);
        break;
      case "type":
        comparison = (a.mimeType || "").localeCompare(b.mimeType || "");
        break;
    }
    return sortOrder === "asc" ? comparison : -comparison;
  });

  // Filter files based on active section
  const filteredFiles = (() => {
    switch (activeSection) {
      case 'starred':
        return sortedFiles.filter(f => f.starred && !f.trashed);

      case 'shared':
        if (currentFolder) {
          return sortedFiles.filter(f => !f.trashed);
        }
        return sortedFiles.filter(f => f.shared && !f.trashed);

      case 'trash':
        return sortedFiles.filter(f => f.trashed);

      case 'kloudboard-uploads':
        // Only show root-level files (no folders)
        return sortedFiles.filter(f => f.type === 'file' && !f.trashed && !f.parent_id);

      case 'my-drive':
      default:
        if (!currentFolder) {
          // At root: show all root-level items (folders and files)
          return sortedFiles.filter(f => !f.trashed && !f.parent_id);
        }
        // Inside a folder: show items with matching parent_id
        // In preview mode, we filter locally; in real mode, API already filters
        if (previewMode) {
          return sortedFiles.filter(f => !f.trashed && f.parent_id === currentFolder);
        }
        return sortedFiles.filter(f => !f.trashed);
    }
  })();

  return (
    <PageLayout>
      <PageNavbar
        title={
          activeSection === 'my-drive' && folderPath.length > 0 ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleNavigateToFolder(-1)}
                className="text-[13px] text-gray-500 hover:text-gray-700 transition-colors"
              >
                Drive
              </button>
              {folderPath.map((folder, index) => (
                <div key={folder.id} className="flex items-center gap-2">
                  <span className="text-gray-300">/</span>
                  {index === folderPath.length - 1 ? (
                    <span className="text-[13px] font-semibold text-gray-900">
                      {folder.name}
                    </span>
                  ) : (
                    <button
                      onClick={() => handleNavigateToFolder(index)}
                      className="text-[13px] text-gray-500 hover:text-gray-700 transition-colors"
                    >
                      {folder.name}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            "Drive"
          )
        }
        actions={
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8"
            onClick={() => setMobileSidebarOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </Button>
        }
      />

      <PageContentFullHeight>
        <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
          {/* Desktop sidebar */}
          <div className="hidden lg:block">
            <DriveSidebar
              activeSection={activeSection}
              onSectionChange={handleSectionChange}
              recentFiles={recentFiles}
              onOpenRecentFile={handleOpenRecentFile}
              onDropToTrash={effectiveCanDeleteFiles ? handleTrashDrop : undefined}
            />
          </div>

          {/* Mobile sidebar sheet */}
          <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
            <SheetContent side="left" className="p-0 w-[340px]">
              <DriveSidebar
                activeSection={activeSection}
                onSectionChange={handleSectionChange}
                recentFiles={recentFiles}
                onOpenRecentFile={(fileId) => {
                  setMobileSidebarOpen(false);
                  handleOpenRecentFile(fileId);
                }}
                onDropToTrash={effectiveCanDeleteFiles ? handleTrashDrop : undefined}
              />
            </SheetContent>
          </Sheet>

          <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {quota && !bannerDismissed && warningLevel !== "ok" && (
              <StorageLimitBanner
                quota={quota}
                warningLevel={warningLevel}
                onAddStorage={() =>
                  router.push("/settings?tab=billing")
                }
                onDismiss={() => setBannerDismissed(true)}
                className="mx-5 my-3"
              />
            )}



            {debouncedSearch && (
              <div className="flex items-center gap-2 px-5 py-2 bg-gray-50 border-b border-[#E4E7EB]">
                <Search className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-foreground">
                  {loading
                    ? "Searching..."
                    : `${files.length} result${files.length !== 1 ? "s" : ""} for "${debouncedSearch}"`}
                </span>
                <button
                  onClick={() => setSearchQuery("")}
                  className="ml-auto text-sm text-muted-foreground hover:text-foreground font-medium"
                >
                  Clear
                </button>
              </div>
            )}

            {loading && filteredFiles.length === 0 ? (
              <div className="flex-1 overflow-auto p-5">
                <DriveContentSkeleton />
              </div>
            ) : (
              <DriveContent
                projectId={currentProjectId || getProjectId() || ""}
                files={filteredFiles}
                viewMode={viewMode}
                selectedItems={selectedItems}
                onSelectItem={handleSelectItem}
                onSelectAll={handleSelectAll}
                onOpenFolder={handleOpenFolder}
                onPreviewFile={handlePreviewFile}
                onUpload={effectiveCanUpload ? handleDirectUpload : undefined}
                onCreateFolder={effectiveCanCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
                onStar={effectiveCanStar ? handleStar : undefined}
                allowShareReviewLink={effectiveCanShareReviewLink}
                allowFileDrag={effectiveCanManageFolders}
                section={activeSection}
              />
            )}
          </main>
        </div>
      </PageContentFullHeight>

      {reviewFile && (currentProjectId || previewMode) && (
        <ReviewViewer
          key={reviewFile.id}
          file={reviewFile}
          projectId={currentProjectId || "preview-project"}
          onClose={() => setReviewFile(null)}
          viewOnly={previewMode}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />

      <CreateFolderModal
        open={createFolderModalOpen}
        onOpenChange={setCreateFolderModalOpen}
        projectId={getProjectId() || undefined}
        parentId={currentFolder}
        onFolderCreated={fetchFiles}
      />

      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          open={!!previewFile}
          onOpenChange={(open: boolean) => !open && setPreviewFile(null)}
        />
      )}


      {quota && (
        <StorageBlockedModal
          open={storageBlockedOpen}
          onOpenChange={setStorageBlockedOpen}
          quota={quota}
          onAddStorage={() => {
            setStorageBlockedOpen(false);
            router.push("/settings?tab=billing");
          }}
          onManageFiles={() => {
            setStorageBlockedOpen(false);
          }}
        />
      )}
    </PageLayout>
  );
}

export default function DrivePageInner() {
  return (
    <Suspense fallback={<PageLayout><PageNavbar title="Drive" /><PageContentFullHeight><div className="flex items-center justify-center p-8">Loading...</div></PageContentFullHeight></PageLayout>}>
      <DrivePageContent />
    </Suspense>
  );
}
