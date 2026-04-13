"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { HardDrive, Search, FolderInput, Upload as UploadIcon } from "lucide-react";
import { DriveContentSkeleton } from "@/components/skeletons/drive-skeleton";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DriveContent } from "@/components/drive/drive-content";
import { DriveToolbar } from "@/components/drive/drive-toolbar";
import { DriveSidebar, DriveSection } from "@/components/drive/drive-sidebar";
import { MoveFileModal } from "@/components/drive/move-file-modal";
import { useProjectUploads, useUploadContext } from "@/contexts/upload-context";
import { MAX_FILE_SIZE_BYTES, isFileTooLarge, formatMaxFileSize } from "@/lib/file-upload";
import { DriveUploadShell } from "@/components/drive/drive-upload-shell";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { CreateDocumentModal } from "@/components/drive/create-document-modal";
import { RenameModal } from "@/components/drive/rename-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
// ReviewViewer now at dedicated route: /projects/[projectId]/drive/review/[fileId]
import { isDriveFileReviewable, isOfficeDocument, resolveDriveFileMimeType } from "@/lib/utils/file-types";
import { FolderPermissionsDialog } from "@/components/drive/folder-permissions-dialog";
import { StorageDetailsPopover } from "@/components/drive/storage-details-popover";
import { StorageLimitBanner, StorageBlockedModal } from "@/components/storage";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button as UIButton } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useWorkspaceStorageQuota } from "@/hooks/use-workspace-storage-quota";
import { useDriveRecent } from "@/hooks/use-drive-recent";
import { formatBytes } from "@/lib/storage";
import { DriveFile, SortBy, SortOrder } from "@/lib/types/drive.types";
import { usePersistedDriveViewMode } from "@/hooks/use-drive-view-mode";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { PageAccessDenied } from "@/components/page-access-denied";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import {
  getDriveCacheKey,
  getCachedDriveFiles,
  setCachedDriveFiles,
  clearProjectDriveCache,
} from "@/lib/drive/cache";
import { getCachedDoc, setCachedDoc } from "@/lib/drive/doc-cache";
import { useDriveFiles } from "@/hooks/use-drive-files";
import {
  levelAllowsDelete,
  levelAllowsEdit,
  levelAllowsManage,
  levelAllowsUpload,
  type DriveFolderPermissionLevel,
} from "@/lib/drive-folder-access";
export default function ProjectDrivePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;

  // Navigate to the new project's drive when the user switches projects
  useEffect(() => {
    const handler = (e: Event) => {
      const newId = (e as CustomEvent<string>).detail;
      if (newId && newId !== projectId) {
        router.push(`/projects/${newId}/drive`);
      }
    };
    window.addEventListener("projectChange", handler);
    return () => window.removeEventListener("projectChange", handler);
  }, [projectId, router]);

  // Key on projectId so switching projects fully remounts with fresh state
  return <ProjectDrivePageInner key={projectId} />;
}

function ProjectDrivePageInner() {
  const perfStartRef = useRef<number | null>(null);

  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = params.projectId as string;
  const { toast } = useToast();
  const { can, tier, loading: permissionsLoading, isOwner } = useProjectPermissionsContext();
  const isGuest = tier === "guest";
  const canAccessDrive =
    can("page_drive") && (can("drive_view_files") || can("drive_upload_files"));
  const canViewFiles = can("drive_view_files");
  const canUpload = can("drive_upload_files");
  const canCreateFolder = can("drive_create_folders");
  const canDeleteFiles = can("drive_delete_files");
  const canShareFiles = can("drive_share_files");
  const canManageFolders = can("drive_manage_folders");
  const canDownloadFiles = can("drive_download_files");

  const [viewMode, setViewMode] = usePersistedDriveViewMode();
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [activeSection, setActiveSection] = useState<DriveSection>('my-drive');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>(
    []
  );
  const [createFolderModalOpen, setCreateFolderModalOpen] = useState(false);
  const [createDocumentOpen, setCreateDocumentOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  // Review now lives at /projects/[projectId]/drive/review/[fileId]
  const [renameFile, setRenameFile] = useState<DriveFile | null>(null);
  const [shareFolder, setShareFolder] = useState<DriveFile | null>(null);
  const [moveFile, setMoveFile] = useState<DriveFile | null>(null);
  // Seed from React Query cache (prefetched in layout) to avoid skeleton flash
  const { data: prefetchedDrive } = useDriveFiles(projectId);
  const [files, setFiles] = useState<DriveFile[]>(() => {
    // Try React Query prefetch first, then in-memory drive cache
    if (prefetchedDrive?.files && prefetchedDrive.files.length > 0) {
      return prefetchedDrive.files;
    }
    const cacheKey = getDriveCacheKey({ projectId, section: "my-drive", folderId: null, search: "" });
    return getCachedDriveFiles(cacheKey) ?? [];
  });
  const [folderSharePermission, setFolderSharePermission] =
    useState<DriveFolderPermissionLevel | null>(() => prefetchedDrive?.folderSharePermission ?? null);
  const shareCap = isOwner ? null : folderSharePermission;
  const effectiveCanUpload = canUpload && levelAllowsUpload(shareCap);
  const effectiveCanCreateFolder = canCreateFolder && levelAllowsUpload(shareCap);
  const effectiveCanManageFolders = canManageFolders && levelAllowsEdit(shareCap);
  const effectiveCanDuplicate = canManageFolders && levelAllowsUpload(shareCap);
  const effectiveCanDeleteFiles = canDeleteFiles && levelAllowsDelete(shareCap);
  const effectiveCanShareFolder = canShareFiles && levelAllowsManage(shareCap);
  const effectiveCanShareReviewLink = canShareFiles && levelAllowsManage(shareCap);
  const effectiveCanStar = levelAllowsEdit(shareCap);
  const [loading, setLoading] = useState(() => {
    if (prefetchedDrive?.files && prefetchedDrive.files.length > 0) return false;
    const cacheKey = getDriveCacheKey({ projectId, section: "my-drive", folderId: null, search: "" });
    return getCachedDriveFiles(cacheKey) === null;
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storageBlockedOpen, setStorageBlockedOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dragOverBreadcrumb, setDragOverBreadcrumb] = useState<number | null>(null);
  const breadcrumbDragLeaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [emptyTrashDialogOpen, setEmptyTrashDialogOpen] = useState(false);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);
  const [permanentDeleteDialogOpen, setPermanentDeleteDialogOpen] = useState(false);
  const [pendingPermanentDeleteIds, setPendingPermanentDeleteIds] = useState<string[]>([]);
  const router = useRouter();

  const { isUploading, completedCount } = useProjectUploads(projectId);
  const uploadContext = useUploadContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const reviewInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragCounterRef = useRef(0);
  const lastSelectedIdRef = useRef<string | null>(null);

  const filterValidFiles = useCallback(
    (rawFiles: FileList | File[]) => {
      const valid: File[] = [];
      for (const file of Array.from(rawFiles)) {
        if (isFileTooLarge(file, MAX_FILE_SIZE_BYTES)) {
          toast({
            title: "File too large",
            description: `${file.name} exceeds the maximum size of ${formatMaxFileSize()}`,
            variant: "destructive",
          });
          continue;
        }
        valid.push(file);
      }
      return valid;
    },
    [toast],
  );

  const handleDirectUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleUploadFolder = useCallback(() => {
    folderInputRef.current?.click();
  }, []);

  const handleUploadForReview = useCallback(() => {
    reviewInputRef.current?.click();
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles?.length) return;
    const validFiles = filterValidFiles(selectedFiles);
    if (validFiles.length > 0) {
      uploadContext.addUploads(validFiles, projectId, currentFolder);
    }
    e.target.value = "";
  }, [projectId, currentFolder, uploadContext, filterValidFiles]);

  const handleFolderInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles?.length) return;
    const validFiles = filterValidFiles(selectedFiles);
    if (validFiles.length > 0) {
      uploadContext.addUploads(validFiles, projectId, currentFolder);
    }
    e.target.value = "";
  }, [projectId, currentFolder, uploadContext, filterValidFiles]);

  const handleReviewInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles?.length) return;
    const validFiles = filterValidFiles(selectedFiles);
    if (validFiles.length > 0) {
      uploadContext.addUploads(validFiles, projectId, currentFolder, { forReview: true });
    }
    e.target.value = "";
  }, [projectId, currentFolder, uploadContext, filterValidFiles]);

  // Drag-and-drop file upload onto the canvas. Only react to OS file drags,
  // not internal row-drag moves which carry text/plain payloads.
  const dragHasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types ?? []).includes("Files");

  const handleCanvasDragEnter = useCallback((e: React.DragEvent) => {
    if (!effectiveCanUpload || !dragHasFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingFiles(true);
  }, [effectiveCanUpload]);

  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleCanvasDragLeave = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setIsDraggingFiles(false);
  }, []);

  const handleCanvasDrop = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingFiles(false);
    if (!effectiveCanUpload) return;
    const validFiles = filterValidFiles(e.dataTransfer.files);
    if (validFiles.length > 0) {
      uploadContext.addUploads(validFiles, projectId, currentFolder);
    }
  }, [projectId, currentFolder, uploadContext, filterValidFiles, effectiveCanUpload]);

  const prevCompletedCountRef = useRef(0);
  const prevIsUploadingRef = useRef(false);
  const prevProjectIdRef = useRef<string | null>(null);
  const prefetchConsumedRef = useRef(false);
  const prevFolderRef = useRef<string | null>(null);
  const prevActiveSectionRef = useRef<DriveSection | null>(null);
  const uploadEventRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canViewFilesRef = useRef(canViewFiles);
  const list403Ref = useRef(false);
  canViewFilesRef.current = canViewFiles;

  const {
    quota,
    teamCounts,
    warningLevel,
    refresh: refreshQuota,
  } = useWorkspaceStorageQuota(projectId);
  const { recentFiles, addToRecent } = useDriveRecent(projectId);

  // Dev-only performance logging for project Drive page
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    perfStartRef.current = performance.now();
    // eslint-disable-next-line no-console
    console.log("[Perf] ProjectDrivePage mount");
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Log time until initial drive list finishes loading (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    if (!loading && perfStartRef.current != null) {
      const durationMs = performance.now() - perfStartRef.current;
      // eslint-disable-next-line no-console
      console.log(
        "[Perf] ProjectDrivePage first files ready:",
        `${Math.round(durationMs)}ms`,
      );
      perfStartRef.current = null;
    }
  }, [loading]);

  useEffect(() => {
    list403Ref.current = false;
  }, [projectId]);

  const fetchFiles = useCallback(async (showFullPageLoading = true) => {
    if (!canViewFilesRef.current || list403Ref.current) {
      setLoading(false);
      setFiles([]);
      setFolderSharePermission(null);
      setLoadError("You do not have permission to view drive files.");
      return;
    }
    const cacheKey = getDriveCacheKey({
      projectId,
      section: activeSection,
      folderId: currentFolder,
      search: "",
    });

    try {
      if (showFullPageLoading) {
        setLoading(true);
      }
      setLoadError(null);

      const params = new URLSearchParams();
      if (activeSection === "trash") {
        params.set("trashed", "true");
      } else if (activeSection === "shared") {
        params.set("shared", "true");
        if (currentFolder) {
          params.set("parent_id", currentFolder);
        }
      } else if (activeSection === "starred") {
        params.set("starred", "true");
      } else if (activeSection === "kloudboard-uploads") {
        params.set("all_files", "true");
      } else {
        if (currentFolder) {
          params.set("parent_id", currentFolder);
        }
      }

      const url = `/api/projects/${projectId}/drive/files?${params.toString()}`;

      if (!canViewFilesRef.current || list403Ref.current) {
        setLoading(false);
        setFiles([]);
        setLoadError("You do not have permission to view drive files.");
        return;
      }

      const response = await apiFetch(url);

      if (response.status === 404) {
        setFiles([]);
        setFolderSharePermission(null);
        setLoading(false);
        setCachedDriveFiles(cacheKey, []);
        return;
      }

      if (response.status === 403) {
        list403Ref.current = true;
        setFiles([]);
        setFolderSharePermission(null);
        setLoading(false);
        const data = await response.json().catch(() => ({}));
        const msg = data?.error ?? "You do not have permission to view drive files.";
        setLoadError(msg);
        setCachedDriveFiles(cacheKey, []);
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('[Drive] Fetch files error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorData
        });
        const msg = errorData?.error || errorData?.details || "Failed to fetch files";
        setLoadError(msg);
        setLoading(false);
        setFolderSharePermission(null);
        setCachedDriveFiles(cacheKey, []);
        return;
      }

      const data = await response.json();
      const filesList = data.files || [];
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

      console.log('[Drive] Files fetched successfully:', {
        count: filesList.length,
        files: filesList.map((f: DriveFile) => ({ id: f.id, name: f.name }))
      });

      setFiles(filesList);
      if (
        filesList.length > 0 ||
        activeSection !== "shared" ||
        !currentFolder
      ) {
        setCachedDriveFiles(cacheKey, filesList);
      }

      if (filesList.length > 0) {
        console.log('[Drive] Files list updated, total files:', filesList.length);
      }
    } catch (error) {
      console.error("Error fetching files:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to load files";
      setLoadError(errorMessage);
      setFolderSharePermission(null);
      if (errorMessage !== "Failed to fetch files") {
        toast({
          title: "Error",
          description: errorMessage,
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, currentFolder, activeSection, toast, canViewFiles]);

  useEffect(() => {
    if (permissionsLoading) return;
    if (list403Ref.current || !canViewFiles) {
      setLoading(false);
      setFiles([]);
      setLoadError("You do not have permission to view drive files.");
      return;
    }
    const isProjectOrFolderChange =
      prevProjectIdRef.current !== projectId ||
      prevFolderRef.current !== currentFolder;
    const sectionChanged = prevActiveSectionRef.current !== activeSection;
    const showFullPageLoading =
      isProjectOrFolderChange || sectionChanged;

    prevProjectIdRef.current = projectId;
    prevFolderRef.current = currentFolder;
    prevActiveSectionRef.current = activeSection;

    setLoadError(null);
    const cacheKey = getDriveCacheKey({
      projectId,
      section: activeSection,
      folderId: currentFolder,
      search: "",
    });
    // Avoid hydrating stale empty lists for nested Shared folders (listing moved to Next API).
    const skipCacheHydrate =
      activeSection === "shared" && currentFolder != null;
    const cached = skipCacheHydrate ? null : getCachedDriveFiles(cacheKey);
    const hasCachedData = cached !== null;
    if (hasCachedData) {
      setFiles(cached);
      setLoading(false);
    }
    // Skip initial fetch if React Query prefetch already seeded the root file list
    if (
      prefetchedDrive?.files &&
      prefetchedDrive.files.length > 0 &&
      activeSection === "my-drive" &&
      !currentFolder &&
      !debouncedSearch.trim() &&
      !prefetchConsumedRef.current
    ) {
      prefetchConsumedRef.current = true;
      setFiles(prefetchedDrive.files);
      setFolderSharePermission(prefetchedDrive.folderSharePermission);
      setLoading(false);
      return;
    }
    // If we already have cached data, fetch in background without showing skeleton
    fetchFiles(hasCachedData ? false : showFullPageLoading);
  }, [permissionsLoading, canViewFiles, fetchFiles, projectId, currentFolder, activeSection]);

  // Prefetch document contents so opening a doc is instant
  const prefetchedDocIdsRef = useRef(new Set<string>());
  useEffect(() => {
    if (!files.length || !projectId) return;
    const docs = files.filter(
      (f) => f.type === "doc" && !prefetchedDocIdsRef.current.has(f.id) && !getCachedDoc(f.id),
    );
    if (docs.length === 0) return;
    for (const doc of docs) {
      prefetchedDocIdsRef.current.add(doc.id);
      apiFetch(`/api/projects/${projectId}/drive/files/${doc.id}`)
        .then((res) => {
          if (!res.ok) return;
          return res.json();
        })
        .then((data) => {
          if (data?.file) setCachedDoc(doc.id, data.file);
        })
        .catch(() => {});
    }
  }, [files, projectId]);

  useEffect(() => {
    const fileId = searchParams.get("file");
    const openReview = searchParams.get("review") === "true";

    if (fileId && openReview) {
      const fetchAndOpenFile = async () => {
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
              console.warn('[Drive] Failed to get session for file fetch:', error);
            }
          }

          const headers: HeadersInit = {
            'Content-Type': 'application/json',
          };
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }

          const response = await fetch(
            `/api/projects/${projectId}/drive/files/${fileId}`,
            {
              credentials: "include",
              headers,
            }
          );
          if (response.ok) {
            const data = await response.json();
            if (data.file) {
              router.replace(`/projects/${projectId}/drive/review/${data.file.id}`);
            }
          }
        } catch (error) {
          console.error("Error fetching file for review:", error);
        }
      };
      fetchAndOpenFile();
    }
  }, [searchParams, projectId, router]);

  const handleSelectItem = (id: string, shiftKey?: boolean) => {
    // Shift-click: select the contiguous range from the last-clicked item to this one
    // (using the currently visible/filtered ordering).
    if (shiftKey && lastSelectedIdRef.current && lastSelectedIdRef.current !== id) {
      const ids = filteredFiles.map((f) => f.id);
      const fromIdx = ids.indexOf(lastSelectedIdRef.current);
      const toIdx = ids.indexOf(id);
      if (fromIdx >= 0 && toIdx >= 0) {
        const [start, end] = fromIdx < toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
        const range = ids.slice(start, end + 1);
        const newSelected = new Set(selectedItems);
        for (const rangeId of range) newSelected.add(rangeId);
        setSelectedItems(newSelected);
        lastSelectedIdRef.current = id;
        return;
      }
    }

    const newSelected = new Set(selectedItems);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedItems(newSelected);
    lastSelectedIdRef.current = id;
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
    lastSelectedIdRef.current = null;
  };

  // Escape clears file selection. Skip when the user is typing in an input,
  // when a modal is open, or when the doc viewer/etc. is in focus.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (selectedItems.size === 0) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }
      // Don't fight any open Radix dialog/dropdown — they handle Escape themselves.
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      setSelectedItems(new Set());
      lastSelectedIdRef.current = null;
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedItems.size]);

  const handleOpenFolder = (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    const existingIndex = folderPath.findIndex((f) => f.id === folder.id);
    if (existingIndex >= 0) {
      const newPath = folderPath.slice(0, existingIndex + 1);
      setFolderPath(newPath);
    } else {
      setFolderPath([...folderPath, { id: folder.id, name: folder.name }]);
    }
    setCurrentFolder(folder.id);
    setSelectedItems(new Set());
  };

  const handleNavigateToFolder = (index: number) => {
    if (index === -1) {
      setFolderPath([]);
      setCurrentFolder(null);
    } else {
      const newPath = folderPath.slice(0, index + 1);
      setFolderPath(newPath);
      setCurrentFolder(newPath[newPath.length - 1]?.id || null);
    }
    setSelectedItems(new Set());
  };

  const handlePreviewFile = async (file: DriveFile) => {
    if (file.type === "file" || file.type === "doc") {
      addToRecent({
        id: file.id,
        name: file.name,
        mime_type: file.mime_type ?? file.mimeType,
      });
    }
    const isKloudboardDoc = file.mime_type?.startsWith(
      "application/kloudboard."
    );
    if (isKloudboardDoc) {
      router.push(`/projects/${projectId}/drive/doc/${file.id}`);
      return;
    }

    // Office binaries (.docx/.xlsx/.pptx etc.) — open in our doc page, which
    // detects Office mimes and renders Microsoft's Office Online Viewer.
    const resolvedMime = resolveDriveFileMimeType(file.name, file.mime_type || file.mimeType);
    if (isOfficeDocument(resolvedMime)) {
      router.push(`/projects/${projectId}/drive/doc/${file.id}`);
      return;
    }

    if (isDriveFileReviewable(file)) {
      router.push(`/projects/${projectId}/drive/review/${file.id}`);
      return;
    } else {
      // Non-reviewable files: need URL to open (list no longer includes URLs)
      let url = file.url;
      if (!url && file.type !== "folder") {
        const withUrl = await fetchFileWithUrl(file.id);
        url = withUrl?.url;
      }
      if (url) window.open(url, "_blank");
    }
  };

  const handleOpenRecentFile = useCallback(
    async (fileId: string) => {
      const url = `/api/projects/${projectId}/drive/files/${fileId}?url=1`;
      let token: string | null = null;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const { getAccessToken } = await import("@/lib/utils/token");
        const supabase = createClient();
        const { data: { session }, error } = await supabase.auth.getSession();
        if (session?.access_token && !error) token = session.access_token;
        if (!token) token = getAccessToken();
      } catch {
        // ignore
      }
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      try {
        const res = await fetch(url, { credentials: "include", headers });
        if (!res.ok) {
          toast({ title: "Could not open file", variant: "destructive" });
          return;
        }
        const data = await res.json();
        const file = data.file as DriveFile;
        if (!file) return;
        const isKloudboardDoc = file.mime_type?.startsWith("application/kloudboard.");
        if (isKloudboardDoc) {
          router.push(`/projects/${projectId}/drive/doc/${file.id}`);
          return;
        }
        if (isDriveFileReviewable(file)) {
          router.push(`/projects/${projectId}/drive/review/${file.id}`);
          return;
        }
        else setPreviewFile(file);
      } catch {
        toast({ title: "Could not open file", variant: "destructive" });
      }
    },
    [projectId, router, toast]
  );

  useEffect(() => {
    if (completedCount > prevCompletedCountRef.current && prevCompletedCountRef.current > 0) {
      console.log('[Drive] Upload completed, refreshing files...', {
        prev: prevCompletedCountRef.current,
        current: completedCount
      });

      fetchFiles();
      refreshQuota();
    }
    prevCompletedCountRef.current = completedCount;
  }, [completedCount, fetchFiles, refreshQuota]);

  useEffect(() => {
    if (prevIsUploadingRef.current && !isUploading && completedCount > 0) {
      console.log('[Drive] Upload finished (isUploading changed), refreshing...');

      fetchFiles();
      refreshQuota();
    }
    prevIsUploadingRef.current = isUploading;
  }, [isUploading, completedCount, fetchFiles, refreshQuota]);

  useEffect(() => {
    const handleUploadComplete = (event: CustomEvent) => {
      const { projectId: uploadProjectId, parentId, forReview, fileId } = event.detail;

      if (uploadProjectId !== projectId) return;

      // "Review asset" upload — auto-open the annotation viewer for the new file.
      if (forReview && fileId) {
        router.push(`/projects/${projectId}/drive/review/${fileId}`);
        return;
      }

      if (currentFolder && parentId !== currentFolder) {
        console.log('[Drive] Upload completed in different folder, skipping refresh');
        return;
      }

      console.log('[Drive] Upload completion event, scheduling single refresh');
      if (uploadEventRefreshTimeoutRef.current) {
        clearTimeout(uploadEventRefreshTimeoutRef.current);
      }
      uploadEventRefreshTimeoutRef.current = setTimeout(() => {
        uploadEventRefreshTimeoutRef.current = null;
        fetchFiles();
        refreshQuota();
      }, 300);
    };

    const handleStorageLimit = (event: CustomEvent) => {
      const { projectId: uploadProjectId } = event.detail;
      if (uploadProjectId !== projectId) return;
      setStorageBlockedOpen(true);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('fileUploadCompleted', handleUploadComplete as EventListener);
      window.addEventListener('driveStorageLimitHit', handleStorageLimit as EventListener);

      return () => {
        window.removeEventListener('fileUploadCompleted', handleUploadComplete as EventListener);
        window.removeEventListener('driveStorageLimitHit', handleStorageLimit as EventListener);
        if (uploadEventRefreshTimeoutRef.current) {
          clearTimeout(uploadEventRefreshTimeoutRef.current);
        }
      };
    }
  }, [projectId, currentFolder, fetchFiles, refreshQuota, router]);

  const handleFolderCreated = (folder?: any) => {
    setCreateFolderModalOpen(false);
    if (folder) {
      setFiles((prev) => [folder, ...prev]);
    } else {
      fetchFiles();
    }
  };

  const fetchFileWithUrl = useCallback(
    async (fileId: string): Promise<DriveFile | null> => {
      const url = `/api/projects/${projectId}/drive/files/${fileId}?url=1`;
      let token: string | null = null;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const { getAccessToken } = await import("@/lib/utils/token");
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) token = session.access_token;
        if (!token) token = getAccessToken();
      } catch {
        // ignore
      }
      const headers: HeadersInit = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(url, { credentials: "include", headers });
      if (!res.ok) return null;
      const data = await res.json();
      return data.file as DriveFile;
    },
    [projectId]
  );

  const handleDownload = async (file: DriveFile) => {
    let url = file.url;
    if (!url && file.type !== "folder") {
      const withUrl = await fetchFileWithUrl(file.id);
      url = withUrl?.url;
    }
    if (!url) {
      toast({
        title: "Error",
        description: "File URL not available",
        variant: "destructive",
      });
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    toast({ title: "Download started", description: file.name });
  };

  const handleDelete = async (fileIds: string[], permanent = false) => {
    const ids = new Set(fileIds);
    // Optimistic update: remove from UI immediately
    const updatedFiles = files.filter((f) => !ids.has(f.id));
    setFiles(updatedFiles);
    setSelectedItems(new Set());
    // Update current section cache with optimistic state, clear others
    const currentCacheKey = getDriveCacheKey({ projectId, section: activeSection, folderId: currentFolder, search: "" });
    setCachedDriveFiles(currentCacheKey, updatedFiles);
    clearProjectDriveCache(projectId);
    setCachedDriveFiles(currentCacheKey, updatedFiles);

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
          console.warn('[Drive] Failed to get session for delete:', error);
        }
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const suffix = permanent ? "?permanent=true" : "";
      await Promise.all(
        fileIds.map((id) =>
          fetch(`/api/projects/${projectId}/drive/files/${id}${suffix}`, {
            method: "DELETE",
            credentials: "include",
            headers,
          })
        )
      );
      toast({
        title: permanent ? "Permanently deleted" : "Deleted",
        description: `${fileIds.length} item(s) ${permanent ? "permanently " : ""}deleted`,
      });
    } catch (error) {
      console.error("Error deleting files:", error);
      fetchFiles(false); // Revert on failure
      toast({
        title: "Error",
        description: "Failed to delete files",
        variant: "destructive",
      });
    }
  };

  const handleTrashDrop = useCallback(async (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;

    // Optimistic: mark trashed so it disappears from non-trash views
    const updatedFiles = files.map((f) => (f.id === fileId ? { ...f, trashed: true } : f));
    setFiles(updatedFiles);
    setSelectedItems((prev) => {
      const next = new Set(prev);
      next.delete(fileId);
      return next;
    });
    // Update current section cache with optimistic state, clear others
    const currentCacheKey = getDriveCacheKey({ projectId, section: activeSection, folderId: currentFolder, search: "" });
    clearProjectDriveCache(projectId);
    setCachedDriveFiles(currentCacheKey, updatedFiles);

    toast({ title: "Moved to Trash", description: file.name });

    try {
      await apiFetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "DELETE",
      });
    } catch (error) {
      console.error("Error trashing file:", error);
      // Revert on failure
      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, trashed: false } : f))
      );
      toast({
        title: "Error",
        description: "Failed to move to trash",
        variant: "destructive",
      });
    }
  }, [files, projectId, toast]);

  const handleRename = async (fileId: string, newName: string) => {
    const previousName = files.find((f) => f.id === fileId)?.name ?? newName;
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, name: newName } : f))
    );
    setRenameFile(null);
    toast({ title: "Renamed", description: `File renamed to ${newName}` });
    apiFetch(
      `/api/projects/${projectId}/drive/files/${fileId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ name: newName }),
      }
    )
      .then((response) => {
        if (!response.ok) throw new Error("Failed to rename");
      })
      .catch((error) => {
        console.error("Error renaming file:", error);
        setFiles((prev) =>
          prev.map((f) => (f.id === fileId ? { ...f, name: previousName } : f))
        );
        toast({
          title: "Error",
          description: "Failed to rename file",
          variant: "destructive",
        });
      });
  };

  const handleStar = async (file: DriveFile) => {
    const starred = !file.starred;
    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, starred } : f))
    );
    toast({
      title: starred ? "Favorite" : "Removed from favorites",
      description: starred ? `${file.name} added to favorites` : `${file.name} removed from favorites`,
    });
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = null;
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (session?.access_token && !error) {
          token = session.access_token;
        }
      } catch (error) {
        console.warn('[Drive] Failed to get session for star:', error);
      }
      if (!token) {
        token = getAccessToken();
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers,
          body: JSON.stringify({ starred }),
        }
      );
      if (!response.ok) throw new Error("Failed to update star");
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

  const handleUnshare = async (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    try {
      const permRes = await apiFetch(
        `/api/projects/${projectId}/drive/folders/${folder.id}/permissions`
      );
      if (!permRes.ok) throw new Error("Failed to load permissions");
      const { permissions = [] } = await permRes.json();
      for (const p of permissions) {
        const params = new URLSearchParams();
        params.set("permissionId", p.id);
        await apiFetch(
          `/api/projects/${projectId}/drive/folders/${folder.id}/permissions?${params}`,
          { method: "DELETE" }
        );
      }
      setFiles((prev) =>
        prev.map((f) => (f.id === folder.id ? { ...f, shared: false } : f))
      );
      fetchFiles(false);
      toast({ title: "Folder unshared" });
    } catch (error) {
      console.error("Error unsharing folder:", error);
      toast({
        title: "Error",
        description: "Failed to unshare folder",
        variant: "destructive",
      });
    }
  };

  const handleDownloadSelected = () => {
    const selectedFiles = files.filter(
      (f) => selectedItems.has(f.id) && f.type === "file"
    );
    selectedFiles.forEach((file) => handleDownload(file));
  };

  const handleDeleteSelected = () => {
    if (activeSection === "shared") {
      const toUnshare = filteredFiles.filter(
        (f) => selectedItems.has(f.id) && f.type === "folder"
      );
      const fileIds = filteredFiles.filter(
        (f) => selectedItems.has(f.id) && f.type !== "folder"
      ).map((f) => f.id);
      toUnshare.forEach((folder) => handleUnshare(folder));
      if (fileIds.length > 0) {
        toast({
          title: "Files in Shared",
          description:
            "To remove files from Shared, unshare the folder they're in or move them to a non-shared folder.",
        });
      }
      setSelectedItems(new Set());
      return;
    }
    if (activeSection === "trash") {
      setPendingPermanentDeleteIds(Array.from(selectedItems));
      setPermanentDeleteDialogOpen(true);
      return;
    }
    handleDelete(Array.from(selectedItems));
  };

  const handleConfirmPermanentDelete = () => {
    setPermanentDeleteDialogOpen(false);
    handleDelete(pendingPermanentDeleteIds, true);
    setPendingPermanentDeleteIds([]);
  };

  const handleRestoreSelected = async () => {
    const ids = Array.from(selectedItems);
    if (ids.length === 0) return;
    // Optimistic: remove from trash view
    const previousFiles = files;
    const updatedFiles = files.filter((f) => !selectedItems.has(f.id));
    setFiles(updatedFiles);
    setSelectedItems(new Set());
    // Update current section cache, clear others
    const currentCacheKey = getDriveCacheKey({ projectId, section: activeSection, folderId: currentFolder, search: "" });
    clearProjectDriveCache(projectId);
    setCachedDriveFiles(currentCacheKey, updatedFiles);
    try {
      await Promise.all(
        ids.map((id) =>
          apiFetch(`/api/projects/${projectId}/drive/files/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ trashed: false }),
          }).then((res) => {
            if (!res.ok) throw new Error("Failed to restore");
          })
        )
      );
      toast({
        title: "Restored",
        description: `${ids.length} item(s) restored from trash`,
      });
    } catch (error) {
      console.error("Error restoring files:", error);
      setFiles(previousFiles);
      toast({
        title: "Error",
        description: "Failed to restore files",
        variant: "destructive",
      });
    }
  };

  const handleDropMove = async (fileId: string, folderId: string) => {
    // Don't move a file into the folder it's already in
    if (folderId === currentFolder && activeSection !== "trash") return;
    // Optimistic: remove file from current view immediately
    const previousFiles = files;
    const updatedFiles = files.filter((f) => f.id !== fileId);
    setFiles(updatedFiles);
    // If in trash, also untrash the file and clear caches
    const body: Record<string, unknown> = { parent_id: folderId };
    if (activeSection === "trash") {
      body.trashed = false;
      const cacheKey = getDriveCacheKey({ projectId, section: activeSection, folderId: currentFolder, search: "" });
      clearProjectDriveCache(projectId);
      setCachedDriveFiles(cacheKey, updatedFiles);
    }
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      );
      if (!response.ok) throw new Error("Failed to move file");
      const movedFile = previousFiles.find((f) => f.id === fileId);
      toast({ title: "Moved", description: `${movedFile?.name ?? "File"} moved successfully` });
    } catch (error) {
      console.error("Error moving file:", error);
      setFiles(previousFiles); // Revert on failure
      toast({
        title: "Error",
        description: "Failed to move file",
        variant: "destructive",
      });
    }
  };

  const handleDropToRoot = async (fileId: string) => {
    // In trash: restore the file instead of moving
    if (activeSection === "trash") {
      const file = files.find((f) => f.id === fileId);
      const previousFiles = files;
      const updatedFiles = files.filter((f) => f.id !== fileId);
      setFiles(updatedFiles);
      const cacheKey = getDriveCacheKey({ projectId, section: activeSection, folderId: currentFolder, search: "" });
      clearProjectDriveCache(projectId);
      setCachedDriveFiles(cacheKey, updatedFiles);
      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/drive/files/${fileId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ trashed: false, parent_id: null }),
          },
        );
        if (!response.ok) throw new Error("Failed to restore file");
        toast({ title: "Restored", description: `${file?.name ?? "File"} restored from trash` });
      } catch {
        setFiles(previousFiles);
        toast({ title: "Error", description: "Failed to restore file", variant: "destructive" });
      }
      return;
    }
    // If already at root level, no-op
    if (!currentFolder) {
      const file = files.find((f) => f.id === fileId);
      toast({ title: "Already here", description: `${file?.name ?? "File"} is already at root level` });
      return;
    }
    // Optimistic: remove from current folder view
    const previousFiles = files;
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ parent_id: null }),
        }
      );
      if (!response.ok) throw new Error("Failed to move file");
      const movedFile = previousFiles.find((f) => f.id === fileId);
      toast({ title: "Moved", description: `${movedFile?.name ?? "File"} moved to root` });
    } catch (error) {
      console.error("Error moving file:", error);
      setFiles(previousFiles); // Revert on failure
      toast({
        title: "Error",
        description: "Failed to move file",
        variant: "destructive",
      });
    }
  };

  const handleBreadcrumbDrop = async (fileId: string, folderIndex: number) => {
    // folderIndex -1 = root, otherwise index into folderPath
    const destinationId = folderIndex === -1 ? null : folderPath[folderIndex]?.id ?? null;
    // Don't move to current folder
    if (destinationId === currentFolder) return;
    // Optimistic: remove from current view
    const previousFiles = files;
    const movedFile = files.find((f) => f.id === fileId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ parent_id: destinationId }),
        }
      );
      if (!response.ok) throw new Error("Failed to move file");
      const destName = folderIndex === -1 ? "My Storage" : folderPath[folderIndex]?.name ?? "folder";
      toast({ title: "Moved", description: `${movedFile?.name ?? "File"} moved to ${destName}` });
    } catch (error) {
      console.error("Error moving file:", error);
      setFiles(previousFiles);
      toast({ title: "Error", description: "Failed to move file", variant: "destructive" });
    }
  };

  const handleMove = async (fileId: string, destinationFolderId: string | null) => {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ parent_id: destinationFolderId }),
        }
      );
      if (!response.ok) throw new Error("Failed to move file");
      toast({ title: "Moved", description: "File moved successfully" });
      setMoveFile(null);
      fetchFiles();
    } catch (error) {
      console.error("Error moving file:", error);
      toast({
        title: "Error",
        description: "Failed to move file",
        variant: "destructive",
      });
    }
  };

  const handleDuplicate = async (file: DriveFile) => {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${file.id}/duplicate`,
        { method: "POST" }
      );
      if (!response.ok) throw new Error("Failed to duplicate");
      const data = await response.json();
      toast({ title: "Duplicated", description: `Created "Copy of ${file.name}"` });
      // Add the duplicate to the current view
      if (data.file) {
        setFiles((prev) => [...prev, data.file]);
      }
    } catch (error) {
      console.error("Error duplicating file:", error);
      toast({
        title: "Error",
        description: "Failed to duplicate file",
        variant: "destructive",
      });
    }
  };

  const handleSectionChange = (section: DriveSection) => {
    if (section !== activeSection) {
      const cacheKey = getDriveCacheKey({
        projectId,
        section,
        folderId: null,
        search: "",
      });
      const cached = getCachedDriveFiles(cacheKey);
      if (cached !== null) {
        setFiles(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
    }
    setActiveSection(section);
    setCurrentFolder(null);
    setFolderPath([]);
    setSearchQuery("");
    setSelectedItems(new Set());
    setMobileSidebarOpen(false);
  };

  const handleEmptyTrash = async () => {
    if (isEmptyingTrash) return;
    setIsEmptyingTrash(true);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/trash`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const message =
          data?.error || data?.message || "Failed to empty trash";
        throw new Error(message);
      }
      setFiles((prev) => prev.filter((f) => !f.trashed));
      setSelectedItems(new Set());
      setEmptyTrashDialogOpen(false);
      toast({
        title: "Trash emptied",
        description: "All items in Trash have been permanently deleted.",
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to empty trash";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsEmptyingTrash(false);
    }
  };

  const sortedFiles = [...files].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "folder" ? -1 : 1;
    }

    let comparison = 0;
    switch (sortBy) {
      case "name":
        comparison = a.name.localeCompare(b.name);
        break;
      case "modified":
        comparison =
          new Date(a.updated_at || 0).getTime() - new Date(b.updated_at || 0).getTime();
        break;
      case "size":
        comparison = (a.size || 0) - (b.size || 0);
        break;
      case "type":
        comparison = (a.mime_type || "").localeCompare(b.mime_type || "");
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
          return sortedFiles.filter((f) => !f.trashed);
        }
        return sortedFiles.filter((f) => f.shared && !f.trashed);

      case 'trash':
        return sortedFiles.filter(f => f.trashed);

      case 'kloudboard-uploads':
        // Show all non-folder items in Kloudboard Uploads (files + docs)
        return sortedFiles.filter(f => f.type !== 'folder' && !f.trashed);

      case 'my-drive':
      default:
        // At root and inside folders: show all non-trashed items (folders, docs, files)
        return sortedFiles.filter(f => !f.trashed);
    }
  })().filter(f => {
    if (!debouncedSearch.trim()) return true;
    return f.name.toLowerCase().includes(debouncedSearch.trim().toLowerCase());
  });

  const noDriveAccess = Boolean(!permissionsLoading && !canAccessDrive);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        event.shiftKey &&
        event.key === "Delete" &&
        activeSection === "trash" &&
        filteredFiles.length > 0
      ) {
        event.preventDefault();
        setEmptyTrashDialogOpen(true);
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", handler);
      return () => window.removeEventListener("keydown", handler);
    }
  }, [activeSection, filteredFiles.length]);

  useEffect(() => {
    if (!noDriveAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      projectId,
    );
    if (target) {
      router.replace(target);
    }
  }, [noDriveAccess, can, projectId, router]);

  if (noDriveAccess) {
    return null;
  }

  return (
    <DriveUploadShell onStorageLimitHit={() => setStorageBlockedOpen(true)}>
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              {(activeSection === 'my-drive' || activeSection === 'shared') &&
              folderPath.length > 0 ? (
                <>
                  <button
                    onClick={() => handleNavigateToFolder(-1)}
                    className={cn(
                      "px-2 py-1 rounded-md transition-all duration-75",
                      dragOverBreadcrumb === -1
                        ? "text-primary bg-primary/[0.1] ring-1 ring-primary/30"
                        : "text-gray-400 hover:text-gray-600"
                    )}
                    onDragOver={(e) => {
                      if (!effectiveCanManageFolders) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (breadcrumbDragLeaveTimeout.current) {
                        clearTimeout(breadcrumbDragLeaveTimeout.current);
                        breadcrumbDragLeaveTimeout.current = null;
                      }
                      setDragOverBreadcrumb(-1);
                    }}
                    onDragLeave={() => {
                      breadcrumbDragLeaveTimeout.current = setTimeout(() => setDragOverBreadcrumb(null), 50);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverBreadcrumb(null);
                      const fileId = e.dataTransfer.getData("text/plain");
                      if (fileId && effectiveCanManageFolders) handleBreadcrumbDrop(fileId, -1);
                    }}
                  >
                    {dragOverBreadcrumb === -1 ? (
                      <span className="flex items-center gap-1">
                        <FolderInput className="h-3.5 w-3.5 animate-pulse" />
                        Drop here
                      </span>
                    ) : (
                      activeSection === "shared" ? "Shared" : "Drive"
                    )}
                  </button>
                  {folderPath.map((folder, index) => (
                    <span key={folder.id} className="flex items-center gap-1">
                      <span className="text-gray-300 mx-0.5">/</span>
                      {index === folderPath.length - 1 ? (
                        <span>{folder.name}</span>
                      ) : (
                        <button
                          onClick={() => handleNavigateToFolder(index)}
                          className={cn(
                            "px-2 py-1 rounded-md transition-all duration-75",
                            dragOverBreadcrumb === index
                              ? "text-primary bg-primary/[0.1] ring-1 ring-primary/30"
                              : "text-gray-400 hover:text-gray-600"
                          )}
                          onDragOver={(e) => {
                            if (!effectiveCanManageFolders) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            if (breadcrumbDragLeaveTimeout.current) {
                              clearTimeout(breadcrumbDragLeaveTimeout.current);
                              breadcrumbDragLeaveTimeout.current = null;
                            }
                            setDragOverBreadcrumb(index);
                          }}
                          onDragLeave={() => {
                            breadcrumbDragLeaveTimeout.current = setTimeout(() => setDragOverBreadcrumb(null), 50);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverBreadcrumb(null);
                            const fileId = e.dataTransfer.getData("text/plain");
                            if (fileId && effectiveCanManageFolders) handleBreadcrumbDrop(fileId, index);
                          }}
                        >
                          {dragOverBreadcrumb === index ? (
                            <span className="flex items-center gap-1">
                              <FolderInput className="h-3.5 w-3.5 animate-pulse" />
                              Drop here
                            </span>
                          ) : (
                            folder.name
                          )}
                        </button>
                      )}
                    </span>
                  ))}
                </>
              ) : (
                <span>
                  {activeSection === "shared" ? "Shared" : "Drive"}
                </span>
              )}
            </div>
          }
          actions={
            !isGuest && quota ? (
              <StorageDetailsPopover
                quota={quota}
                teamCounts={teamCounts}
                warningLevel={warningLevel}
                onUpgrade={() =>
                  toast({ title: "Coming soon", description: "Storage upgrades will be available in a future update." })
                }
              >
                <div className="flex items-center gap-2 cursor-pointer">
                  <div className="w-28">
                    <Progress
                      value={Math.min(100, quota.percentUsed)}
                      className={cn(
                        "h-1.5 bg-gray-200",
                        warningLevel === "blocked" && "[&>div]:bg-red-500",
                        warningLevel === "critical" && "[&>div]:bg-amber-500",
                        warningLevel === "warning" && "[&>div]:bg-yellow-500",
                        warningLevel === "ok" && "[&>div]:bg-gray-400"
                      )}
                    />
                  </div>
                  <span className="text-xs font-normal text-muted-foreground whitespace-nowrap">
                    {formatBytes(quota.used)} / {formatBytes(quota.limit)}
                  </span>
                </div>
              </StorageDetailsPopover>
            ) : undefined
          }
        />

        <PageContentFullHeight>
          <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
            {/* Desktop sidebar */}
            <div className="hidden md:block">
              <DriveSidebar
                activeSection={activeSection}
                onSectionChange={handleSectionChange}
                onUpload={effectiveCanUpload ? handleDirectUpload : undefined}
                onCreateFolder={effectiveCanCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
                recentFiles={recentFiles}
                onOpenRecentFile={handleOpenRecentFile}
                onDropToRoot={effectiveCanManageFolders ? handleDropToRoot : undefined}
                onDropToTrash={effectiveCanDeleteFiles ? handleTrashDrop : undefined}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            </div>
            {/* Mobile sidebar overlay */}
            {mobileSidebarOpen && (
              <div className="fixed inset-0 z-50 md:hidden">
                <div className="absolute inset-0 bg-black/20" onClick={() => setMobileSidebarOpen(false)} />
                <div className="relative h-full w-[300px] bg-[#fbfbfb]">
                  <DriveSidebar
                    activeSection={activeSection}
                    onSectionChange={handleSectionChange}
                    onUpload={effectiveCanUpload ? handleDirectUpload : undefined}
                    onCreateFolder={effectiveCanCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
                    recentFiles={recentFiles}
                    onOpenRecentFile={handleOpenRecentFile}
                    onDropToRoot={effectiveCanManageFolders ? handleDropToRoot : undefined}
                    onDropToTrash={effectiveCanDeleteFiles ? handleTrashDrop : undefined}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                  />
                </div>
              </div>
            )}
            <main
              className="relative flex-1 min-w-0 flex flex-col overflow-hidden"
              onDragEnter={handleCanvasDragEnter}
              onDragOver={handleCanvasDragOver}
              onDragLeave={handleCanvasDragLeave}
              onDrop={handleCanvasDrop}
            >
              {!isGuest && quota && !bannerDismissed && warningLevel !== "ok" && (
                <StorageLimitBanner
                  quota={quota}
                  warningLevel={warningLevel}
                  onAddStorage={() =>
                    toast({ title: "Coming soon", description: "Storage upgrades will be available in a future update." })
                  }
                  onDismiss={() => setBannerDismissed(true)}
                  className="mx-5 my-3"
                />
              )}

              <DriveToolbar
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                sortBy={sortBy}
                onSortByChange={setSortBy}
                sortOrder={sortOrder}
                onSortOrderChange={setSortOrder}
                selectedCount={selectedItems.size}
                onClearSelection={handleClearSelection}
                onUpload={effectiveCanUpload ? handleDirectUpload : undefined}
                onUploadFolder={effectiveCanUpload ? handleUploadFolder : undefined}
                onUploadForReview={effectiveCanUpload ? handleUploadForReview : undefined}
                onCreateFolder={effectiveCanCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
                onCreateDocument={effectiveCanCreateFolder ? () => setCreateDocumentOpen(true) : undefined}
                onDownloadSelected={handleDownloadSelected}
                onRestoreSelected={
                  activeSection === "trash" ? handleRestoreSelected : undefined
                }
                onDeleteSelected={
                  activeSection === "shared"
                    ? effectiveCanShareFolder || effectiveCanDeleteFiles
                      ? handleDeleteSelected
                      : undefined
                    : effectiveCanDeleteFiles
                      ? handleDeleteSelected
                      : undefined
                }
                folderPath={folderPath}
                onNavigateToFolder={handleNavigateToFolder}
                showDownloadSelected={canDownloadFiles && activeSection !== "trash"}
                section={activeSection}
                onEmptyTrash={
                  activeSection === "trash"
                    ? () => setEmptyTrashDialogOpen(true)
                    : undefined
                }
                isEmptyingTrash={isEmptyingTrash}
                onToggleMobileSidebar={() => setMobileSidebarOpen(prev => !prev)}
              />


              {loading ? (
                <DriveContentSkeleton viewMode={viewMode} />
              ) : loadError ? (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="text-center">
                    <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
                      <HardDrive className="h-10 w-10 text-red-400" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold text-red-600">
                      {loadError.includes("permission") ? "Access restricted" : "Failed to load files"}
                    </h3>
                    <p className="mb-6 text-sm text-muted-foreground">
                      {loadError}
                    </p>
                    {!loadError.includes("permission") && (
                      <Button onClick={() => fetchFiles()} variant="outline">
                        Try again
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <DriveContent
                  projectId={projectId}
                  files={filteredFiles}
                  viewMode={viewMode}
                  selectedItems={selectedItems}
                  onSelectItem={handleSelectItem}
                  onSelectAll={handleSelectAll}
                  onOpenFolder={handleOpenFolder}
                  onPreviewFile={handlePreviewFile}
                  onReviewFile={(file) => router.push(`/projects/${projectId}/drive/review/${file.id}`)}
                  onUpload={effectiveCanUpload ? handleDirectUpload : undefined}
                  onUploadFolder={effectiveCanUpload ? handleUploadFolder : undefined}
                  onUploadForReview={effectiveCanUpload ? handleUploadForReview : undefined}
                  onCreateFolder={effectiveCanCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
                  onCreateDocument={effectiveCanCreateFolder ? () => setCreateDocumentOpen(true) : undefined}
                  onDownload={canDownloadFiles ? handleDownload : undefined}
                  onRename={effectiveCanManageFolders ? (file) => setRenameFile(file) : undefined}
                  onDelete={
                    activeSection === "shared"
                      ? effectiveCanShareFolder || effectiveCanDeleteFiles
                        ? (file) => {
                          if (file.type === "folder") {
                            if (effectiveCanShareFolder) handleUnshare(file);
                          } else if (effectiveCanDeleteFiles) {
                            toast({
                              title: "Remove file from Shared",
                              description:
                                "To remove a file from Shared, unshare its folder or move the file to a non-shared folder.",
                            });
                          }
                        }
                        : undefined
                      : effectiveCanDeleteFiles
                        ? (file) => handleDelete([file.id])
                        : undefined
                  }
                  onShare={effectiveCanShareFolder ? (file) => setShareFolder(file) : undefined}
                  onUnshare={effectiveCanShareFolder ? handleUnshare : undefined}
                  onMove={effectiveCanManageFolders ? (file) => setMoveFile(file) : undefined}
                  onDuplicate={effectiveCanDuplicate ? handleDuplicate : undefined}
                  onStar={effectiveCanStar ? handleStar : undefined}
                  onDropMove={effectiveCanManageFolders ? handleDropMove : undefined}
                  allowShareReviewLink={effectiveCanShareReviewLink}
                  allowFileDrag={effectiveCanManageFolders}
                  section={activeSection}
                />
              )}

              {isDraggingFiles && effectiveCanUpload && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-blue-50/90 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-blue-400 bg-white px-10 py-8 shadow-lg">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
                      <UploadIcon className="h-6 w-6 text-blue-600" />
                    </div>
                    <div className="text-center">
                      <div className="text-base font-semibold text-gray-900">
                        Drop files to upload
                      </div>
                      <div className="mt-0.5 text-sm text-gray-500">
                        Files will be added to {currentFolder ? "this folder" : "your drive"}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </main>
          </div>
        </PageContentFullHeight>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileInputChange}
        />

        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-expect-error webkitdirectory is non-standard
          webkitdirectory=""
          directory=""
          className="hidden"
          onChange={handleFolderInputChange}
        />

        <input
          ref={reviewInputRef}
          type="file"
          className="hidden"
          onChange={handleReviewInputChange}
        />

        <CreateFolderModal
          open={createFolderModalOpen}
          onOpenChange={setCreateFolderModalOpen}
          projectId={projectId}
          parentId={currentFolder}
          onFolderCreated={handleFolderCreated}
        />

        <CreateDocumentModal
          open={createDocumentOpen}
          onOpenChange={setCreateDocumentOpen}
          projectId={projectId}
          parentId={currentFolder}
          onDocumentCreated={(doc) => {
            setCreateDocumentOpen(false);
            if (doc) {
              setFiles((prev) => [doc, ...prev]);
            } else {
              fetchFiles();
            }
          }}
        />

        {previewFile && (
          <FilePreviewModal
            file={previewFile}
            open={!!previewFile}
            onOpenChange={(open: boolean) => !open && setPreviewFile(null)}
            onDelete={
              activeSection === "shared"
                ? effectiveCanDeleteFiles
                  ? () => {
                    toast({
                      title: "Remove file from Shared",
                      description:
                        "To remove a file from Shared, unshare its folder or move the file to a non-shared folder.",
                    });
                  }
                  : undefined
                : effectiveCanDeleteFiles
                  ? (file) => handleDelete([file.id])
                  : undefined
            }
          />
        )}

        {/* ReviewViewer now lives at /projects/[projectId]/drive/review/[fileId] */}

        <RenameModal
          file={renameFile}
          open={!!renameFile}
          onOpenChange={(open) => !open && setRenameFile(null)}
          onRename={handleRename}
        />

        {!isGuest && quota && (
          <StorageBlockedModal
            open={storageBlockedOpen}
            onOpenChange={setStorageBlockedOpen}
            quota={quota}
            onAddStorage={() => {
              setStorageBlockedOpen(false);
              toast({ title: "Coming soon", description: "Storage upgrades will be available in a future update." });
            }}
            onManageFiles={() => setStorageBlockedOpen(false)}
          />
        )}

        {shareFolder && (
          <FolderPermissionsDialog
            open={!!shareFolder}
            onOpenChange={(open) => {
              if (!open) {
                setShareFolder(null);
                fetchFiles(false);
              }
            }}
            projectId={projectId}
            folderId={shareFolder.id}
            folderName={shareFolder.name}
            onPermissionAdded={() => fetchFiles(false)}
          />
        )}

        <MoveFileModal
          open={!!moveFile}
          onOpenChange={(open) => !open && setMoveFile(null)}
          file={moveFile}
          projectId={projectId}
          onMove={handleMove}
        />

        <Dialog open={emptyTrashDialogOpen} onOpenChange={setEmptyTrashDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Empty Trash?</DialogTitle>
              <DialogDescription>
                This will permanently delete all items in Trash for this project. This action
                cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <UIButton
                type="button"
                variant="outline"
                onClick={() => setEmptyTrashDialogOpen(false)}
                disabled={isEmptyingTrash}
              >
                Cancel
              </UIButton>
              <UIButton
                type="button"
                variant="default"
                className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
                onClick={handleEmptyTrash}
                disabled={isEmptyingTrash}
              >
                {isEmptyingTrash ? "Emptying…" : "Empty Trash"}
              </UIButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={permanentDeleteDialogOpen} onOpenChange={(open) => {
          setPermanentDeleteDialogOpen(open);
          if (!open) setPendingPermanentDeleteIds([]);
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete permanently?</DialogTitle>
              <DialogDescription>
                {pendingPermanentDeleteIds.length === 1
                  ? "This item will be permanently deleted. This action cannot be undone."
                  : `These ${pendingPermanentDeleteIds.length} items will be permanently deleted. This action cannot be undone.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <UIButton
                type="button"
                variant="outline"
                onClick={() => {
                  setPermanentDeleteDialogOpen(false);
                  setPendingPermanentDeleteIds([]);
                }}
              >
                Cancel
              </UIButton>
              <UIButton
                type="button"
                variant="default"
                className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
                onClick={handleConfirmPermanentDelete}
              >
                Delete permanently
              </UIButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageLayout>
    </DriveUploadShell>
  );
}
