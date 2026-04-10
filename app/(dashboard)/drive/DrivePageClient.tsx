"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { Search } from "lucide-react";
import { DriveSidebar, DriveSection } from "@/components/drive/drive-sidebar";
import { DriveContent } from "@/components/drive/drive-content";
import { useProjectUploads, useUploadContext } from "@/contexts/upload-context";
import { MAX_FILE_SIZE_BYTES, isFileTooLarge, formatMaxFileSize } from "@/lib/file-upload";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
import { FolderPermissionsDialog } from "@/components/drive/folder-permissions-dialog";
import { RenameModal } from "@/components/drive/rename-modal";
import { MoveFileModal } from "@/components/drive/move-file-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { DriveUploadShell } from "@/components/drive/drive-upload-shell";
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
import { useWorkspaceStorageQuota } from "@/hooks/use-workspace-storage-quota";
import { useDriveRecentFiles } from "@/hooks/use-drive-recent-files";
import { formatBytes } from "@/lib/storage";
import { getAuthHeaders, apiFetch } from "@/lib/api-client";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { StorageLimitBanner, StorageBlockedModal } from "@/components/storage";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import {
  getDriveCacheKey,
  getCachedDriveFiles,
  setCachedDriveFiles,
} from "@/lib/drive/cache";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { DriveContentSkeleton } from "@/components/skeletons/drive-skeleton";
import { isDriveFileReviewable } from "@/lib/utils/file-types";

export interface DrivePageClientProps {
  initialProjectId?: string | null;
}

function DrivePageContent({ initialProjectId }: DrivePageClientProps) {
  const perfStartRef = useRef<number | null>(null);
  const [viewMode, setViewMode] = usePersistedDriveViewMode();
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [createFolderModalOpen, setCreateFolderModalOpen] =
    useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [reviewFile, setReviewFile] = useState<DriveFile | null>(null);
  const [shareFolder, setShareFolder] = useState<DriveFile | null>(null);
  const [renameFile, setRenameFile] = useState<DriveFile | null>(null);
  const [moveFile, setMoveFile] = useState<DriveFile | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [folderSharePermission, setFolderSharePermission] =
    useState<DriveFolderPermissionLevel | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<string | null>(
    initialProjectId ?? null,
  );
  function getProjectId() {
    if (typeof window !== "undefined") {
      return (
        localStorage.getItem("selectedProjectId") || initialProjectId || null
      );
    }
    return initialProjectId ?? null;
  }
  const currentProjectId = projectId || getProjectId();
  const [storageBlockedOpen, setStorageBlockedOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeSection, setActiveSection] =
    useState<DriveSection>("my-drive");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // Preview mode support: ?preview=true&section=starred&review=true
  const previewMode = searchParams.get("preview") === "true";
  const previewSection = searchParams.get("section") as DriveSection | null;
  const previewReview = searchParams.get("review") === "true";

  // Dev-only performance logging for Drive page
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    perfStartRef.current = performance.now();
    // eslint-disable-next-line no-console
    console.log("[Perf] DrivePageContent mount");
  }, []);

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
  };

  const handleOpenFolder = (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    setLoading(true);
    setCurrentFolder(folder.id);
    setFolderPath((prev) => [...prev, { id: folder.id, name: folder.name }]);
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
      setFolderPath((prev) => prev.slice(0, index + 1));
    }
    setSelectedItems(new Set());
  };

  const handleUnshare = async (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    const pid = currentProjectId || getProjectId();
    if (!pid) return;
    try {
      const permRes = await apiFetch(
        `/api/projects/${pid}/drive/folders/${folder.id}/permissions`
      );
      if (!permRes.ok) throw new Error("Failed to load permissions");
      const { permissions = [] } = await permRes.json();
      for (const p of permissions) {
        const params = new URLSearchParams();
        params.set("permissionId", p.id);
        await apiFetch(
          `/api/projects/${pid}/drive/folders/${folder.id}/permissions?${params}`,
          { method: "DELETE" }
        );
      }
      setFiles((prev) =>
        prev.map((f) => (f.id === folder.id ? { ...f, shared: false } : f))
      );
      fetchFiles();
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

  const fetchFileWithUrl = useCallback(
    async (pid: string, fileId: string): Promise<DriveFile | null> => {
      const res = await apiFetch(
        `/api/projects/${pid}/drive/files/${fileId}?url=1`
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.file ? { ...data.file, modifiedAt: data.file.updated_at ? new Date(data.file.updated_at) : undefined } : null;
    },
    []
  );

  const handleDownload = useCallback(
    async (file: DriveFile) => {
      const pid = currentProjectId || getProjectId();
      if (!pid) return;
      let url = file.url;
      if (!url && file.type !== "folder") {
        const withUrl = await fetchFileWithUrl(pid, file.id);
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
    },
    [currentProjectId, fetchFileWithUrl, toast]
  );

  const handleDelete = useCallback(
    async (fileIds: string[]) => {
      const pid = currentProjectId || getProjectId();
      if (!pid) return;
      const ids = new Set(fileIds);
      setFiles((prev) => prev.filter((f) => !ids.has(f.id)));
      setSelectedItems(new Set());
      try {
        await Promise.all(
          fileIds.map((id) =>
            apiFetch(`/api/projects/${pid}/drive/files/${id}`, {
              method: "DELETE",
            })
          )
        );
        toast({
          title: "Deleted",
          description: `${fileIds.length} item(s) deleted`,
        });
      } catch (error) {
        console.error("Error deleting files:", error);
        fetchFiles();
        toast({
          title: "Error",
          description: "Failed to delete files",
          variant: "destructive",
        });
      }
    },
    [currentProjectId, toast]
  );

  const handleRename = useCallback(
    async (fileId: string, newName: string) => {
      const pid = currentProjectId || getProjectId();
      if (!pid) return;
      const previousName = files.find((f) => f.id === fileId)?.name ?? newName;
      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, name: newName } : f))
      );
      setRenameFile(null);
      toast({ title: "Renamed", description: `File renamed to ${newName}` });
      try {
        const res = await apiFetch(
          `/api/projects/${pid}/drive/files/${fileId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ name: newName }),
          }
        );
        if (!res.ok) throw new Error("Failed to rename");
      } catch (error) {
        console.error("Error renaming file:", error);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileId ? { ...f, name: previousName } : f
          )
        );
        toast({
          title: "Error",
          description: "Failed to rename file",
          variant: "destructive",
        });
      }
    },
    [currentProjectId, files, toast]
  );

  const handleMove = useCallback(
    async (fileId: string, destinationFolderId: string | null) => {
      const pid = currentProjectId || getProjectId();
      if (!pid) return;
      try {
        const res = await apiFetch(
          `/api/projects/${pid}/drive/files/${fileId}`,
          {
            method: "PATCH",
            body: JSON.stringify({ parent_id: destinationFolderId }),
          }
        );
        if (!res.ok) throw new Error("Failed to move file");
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
    },
    [currentProjectId, toast]
  );
  const { completedCount, isUploading } = useProjectUploads(currentProjectId);
  const uploadContext = useUploadContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { recentFiles, addRecent } = useDriveRecentFiles(currentProjectId);
  const { can, isOwner } = useProjectPermissionsContext();
  const canShareFiles = !!currentProjectId && can("drive_share_files");
  const canUpload = !!currentProjectId && can("drive_upload_files");
  const canCreateFolder = !!currentProjectId && can("drive_create_folders");
  const canDeleteFiles = !!currentProjectId && can("drive_delete_files");
  const canDownloadFiles = !!currentProjectId && can("drive_download_files");
  const canManageFolders = !!currentProjectId && can("drive_manage_folders");
  const shareCap = isOwner ? null : folderSharePermission;
  const effectiveCanUpload = canUpload && levelAllowsUpload(shareCap);
  const effectiveCanCreateFolder = canCreateFolder && levelAllowsUpload(shareCap);
  const effectiveCanManageFolders = canManageFolders && levelAllowsEdit(shareCap);
  const effectiveCanDuplicate = canManageFolders && levelAllowsUpload(shareCap);
  const effectiveCanDeleteFiles = canDeleteFiles && levelAllowsDelete(shareCap);
  const effectiveCanShareFolder = canShareFiles && levelAllowsManage(shareCap);
  const effectiveCanShareReviewLink = canShareFiles && levelAllowsManage(shareCap);
  const effectiveCanStar = levelAllowsEdit(shareCap);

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
    console.log("[Drive] Upload tracking state:", {
      projectId,
      currentProjectId,
      completedCount,
      isUploading,
    });
  }, [projectId, currentProjectId, completedCount, isUploading]);

  // Log time until first file list load completes (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    if (!loading && perfStartRef.current != null) {
      const durationMs = performance.now() - perfStartRef.current;
      // eslint-disable-next-line no-console
      console.log(
        "[Perf] DrivePageContent first files ready:",
        `${Math.round(durationMs)}ms`,
      );
      perfStartRef.current = null;
    }
  }, [loading]);

  const { quota, warningLevel, refresh: refreshQuota } =
    useWorkspaceStorageQuota(currentProjectId);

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

    const cacheKey = getDriveCacheKey({
      projectId,
      section: activeSection,
      folderId: currentFolder,
      search: debouncedSearch.trim() || "",
    });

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
        console.log("[Drive] Files endpoint returned 404");
        setFiles([]);
        setFolderSharePermission(null);
        setCachedDriveFiles(cacheKey, []);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        console.error(
          "[Drive] Error fetching files:",
          response.status,
          response.statusText,
        );
        const errorText = await response.text().catch(() => "Unknown error");
        console.error("[Drive] Error response:", errorText);
        setFiles([]);
        setFolderSharePermission(null);
        setCachedDriveFiles(cacheKey, []);
        setLoading(false);
        return;
      }

      const data = await response.json();
      console.log("[Drive] Raw API payload:", data);
      console.log("[Drive] Raw API files:", data.files);
      console.log(
        "[Drive] Files fetched (raw):",
        data.files?.length ?? 0,
        "files",
      );

      const mappedFiles: DriveFile[] = (data.files || []).map(
        (file: any) => ({
          ...file,
          mimeType: file.mime_type,
          modifiedAt: new Date(file.updated_at),
          modifiedBy: "You",
          owner: "You",
          shared: file.shared === true,
        }),
      );

      console.log(
        "[Drive] Mapped files:",
        mappedFiles.length,
        "files",
      );
      console.table(
        mappedFiles.map((f) => ({
          id: f.id,
          name: f.name,
          type: f.type,
          size: f.size,
          mimeType: f.mimeType,
          parent_id: f.parent_id,
          starred: f.starred,
          shared: f.shared,
          trashed: f.trashed,
        })),
      );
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
      if (
        mappedFiles.length > 0 ||
        activeSection !== "shared" ||
        !currentFolder
      ) {
        setCachedDriveFiles(cacheKey, mappedFiles);
      }
    } catch (error) {
      console.error("[Drive] Error fetching files:", error);
      setFiles([]);
      setFolderSharePermission(null);
    } finally {
      setLoading(false);
    }
  }, [currentFolder, debouncedSearch, previewMode, activeSection]);

  useEffect(() => {
    if (previewMode) {
      setFiles([]);
      setLoading(false);
      return;
    }
    const currentProjectId = getProjectId();
    setProjectId(currentProjectId);
    if (!currentProjectId) {
      setLoading(false);
      return;
    }

    const cacheKey = getDriveCacheKey({
      projectId: currentProjectId,
      section: activeSection,
      folderId: currentFolder,
      search: debouncedSearch.trim() || "",
    });
    const skipCacheHydrate =
      activeSection === "shared" && currentFolder != null;
    const cached = skipCacheHydrate ? null : getCachedDriveFiles(cacheKey);
    if (cached) {
      setFiles(cached);
      // Only clear loading when we have cached content; if cache is empty, keep loading
      // so we show skeleton until fetchFiles() completes (avoids empty-state flash).
      if (cached.length > 0) {
        setLoading(false);
      }
    }

    fetchFiles();
  }, [previewMode, fetchFiles, activeSection, currentFolder, debouncedSearch]);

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
  }, [
    completedCount,
    isUploading,
    currentProjectId,
    fetchFiles,
    refreshQuota,
  ]);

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
      window.addEventListener(
        "fileUploadCompleted",
        handleUploadComplete as EventListener,
      );
      window.addEventListener(
        "driveStorageLimitHit",
        handleStorageLimit as EventListener,
      );
      return () => {
        window.removeEventListener(
          "fileUploadCompleted",
          handleUploadComplete as EventListener,
        );
        window.removeEventListener(
          "driveStorageLimitHit",
          handleStorageLimit as EventListener,
        );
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
    const isKloudboardDoc =
      file.mime_type?.startsWith("application/kloudboard.") ||
      file.mimeType?.startsWith("application/kloudboard.");
    if (isKloudboardDoc) {
      // Open kloudboard documents in editor
      if (currentProjectId && !previewMode) {
        addRecent({
          id: file.id,
          name: file.name,
          mime_type: file.mime_type || file.mimeType,
        });
        router.push(
          `/dashboard/projects/${currentProjectId}/drive/doc/${file.id}`,
        );
      }
      return;
    }
    if (currentProjectId && !previewMode) {
      addRecent({
        id: file.id,
        name: file.name,
        mime_type: file.mime_type || file.mimeType,
      });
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
          { credentials: "include", headers },
        );
        if (!response.ok) return;
        const data = await response.json();
        const file = data?.file as DriveFile | undefined;
        if (!file) return;
        const isKloudboardDoc =
          file.mime_type?.startsWith("application/kloudboard.") ||
          file.mimeType?.startsWith("application/kloudboard.");
        if (isKloudboardDoc) {
          router.push(
            `/dashboard/projects/${projectIdToUse}/drive/doc/${file.id}`,
          );
          return;
        }
        if (isDriveFileReviewable(file)) {
          setReviewFile({
            ...file,
            mimeType: file.mime_type || file.mimeType,
          });
        } else {
          setPreviewFile({
            ...file,
            mimeType: file.mime_type || file.mimeType,
          });
        }
      } catch (err) {
        console.error("Error opening recent file:", err);
        toast({
          title: "Error",
          description: "Could not open file",
          variant: "destructive",
        });
      }
    },
    [currentProjectId, previewMode, router, toast],
  );

  const handleStar = async (file: DriveFile) => {
    if (file.type !== "file") return;
    const projectIdToUse = currentProjectId || getProjectId();
    if (!projectIdToUse || previewMode) return;

    const starred = !file.starred;

    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, starred } : f)),
    );
    toast({
      title: starred ? "Starred" : "Unstarred",
      description: starred
        ? `${file.name} added to starred`
        : `${file.name} removed from starred`,
    });

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const {
            data: { session },
            error,
          } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn("[Drive] Failed to get session for star:", error);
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
        },
      );
      if (!response.ok) throw new Error("Failed to update star");
      fetchFiles();
    } catch (error) {
      console.error("Error toggling star:", error);
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, starred: file.starred } : f)),
      );
      toast({
        title: "Error",
        description: "Failed to update file",
        variant: "destructive",
      });
    }
  };

  const handleDuplicate = async (file: DriveFile) => {
    const projectIdToUse = currentProjectId || getProjectId();
    if (!projectIdToUse || previewMode) return;
    try {
      const response = await apiFetch(
        `/api/projects/${projectIdToUse}/drive/files/${file.id}/duplicate`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("Failed to duplicate");
      const data = await response.json();
      toast({ title: "Duplicated", description: `Created "Copy of ${file.name}"` });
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
          new Date(b.modifiedAt || 0).getTime() -
          new Date(a.modifiedAt || 0).getTime();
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
      case "starred":
        return sortedFiles.filter((f) => f.starred && !f.trashed);

      case "shared":
        if (currentFolder) {
          return sortedFiles.filter((f) => !f.trashed);
        }
        return sortedFiles.filter((f) => f.shared && !f.trashed);

      case "trash":
        return sortedFiles.filter((f) => f.trashed);

      case "kloudboard-uploads":
        // Only show root-level files (no folders)
        return sortedFiles.filter(
          (f) => f.type === "file" && !f.trashed && !f.parent_id,
        );

      case "my-drive":
      default:
        if (!currentFolder) {
          // At root: show all root-level items (folders and files)
          return sortedFiles.filter((f) => !f.trashed && !f.parent_id);
        }
        // Inside a folder: show items with matching parent_id
        // In preview mode, we filter locally; in real mode, API already filters
        if (previewMode) {
          return sortedFiles.filter(
            (f) => !f.trashed && f.parent_id === currentFolder,
          );
        }
        return sortedFiles.filter((f) => !f.trashed);
    }
  })();

  console.log("[Drive] Filtered/rendered files:", filteredFiles);
  console.table(
    filteredFiles.map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      mimeType: f.mimeType,
      parent_id: f.parent_id,
      section: activeSection,
    })),
  );

  return (
    <DriveUploadShell onStorageLimitHit={() => setStorageBlockedOpen(true)}>
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              {activeSection === "my-drive" && folderPath.length > 0 ? (
                <>
                  <button
                    onClick={() => handleNavigateToFolder(-1)}
                    className="text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    Drive
                  </button>
                  {folderPath.map((folder, index) => (
                    <span
                      key={folder.id}
                      className="flex items-center gap-1"
                    >
                      <span className="text-gray-300 mx-0.5">/</span>
                      {index === folderPath.length - 1 ? (
                        <span>{folder.name}</span>
                      ) : (
                        <button
                          onClick={() => handleNavigateToFolder(index)}
                          className="text-gray-400 hover:text-gray-600 transition-colors"
                        >
                          {folder.name}
                        </button>
                      )}
                    </span>
                  ))}
                </>
              ) : (
                <span>Drive</span>
              )}
            </div>
          }
          actions={
            <div className="flex items-center gap-2">
              <div className="w-28">
                <Progress
                  value={quota ? Math.min(100, quota.percentUsed) : 0}
                  className={cn(
                    "h-1.5 bg-gray-200",
                    warningLevel === "blocked" && "[&>div]:bg-red-500",
                    warningLevel === "critical" && "[&>div]:bg-amber-500",
                    warningLevel === "warning" && "[&>div]:bg-yellow-500",
                    warningLevel === "ok" && "[&>div]:bg-gray-400",
                  )}
                />
              </div>
              <span className="text-xs font-normal text-muted-foreground whitespace-nowrap">
                {quota
                  ? `${formatBytes(quota.used)} / ${formatBytes(quota.limit)}`
                  : "..."}
              </span>
              {warningLevel === "blocked" && (
                <button
                  onClick={() => setStorageBlockedOpen(true)}
                  className="text-xs text-red-600 font-medium hover:underline"
                >
                  Full
                </button>
              )}
            </div>
          }
        />

        <PageContentFullHeight>
          <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
            <DriveSidebar
              activeSection={activeSection}
              onSectionChange={handleSectionChange}
              recentFiles={recentFiles}
              onOpenRecentFile={handleOpenRecentFile}
            />

            <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {quota && !bannerDismissed && warningLevel !== "ok" && (
                <StorageLimitBanner
                  quota={quota}
                  warningLevel={warningLevel}
                  onAddStorage={() =>
                    router.push("/dashboard/settings?tab=billing")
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
                      : `${files.length} result${files.length !== 1 ? "s" : ""
                      } for "${debouncedSearch}"`}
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
                  onDownload={canDownloadFiles ? handleDownload : undefined}
                  onRename={effectiveCanManageFolders ? (file) => setRenameFile(file) : undefined}
                  onDelete={effectiveCanDeleteFiles ? (file) => handleDelete([file.id]) : undefined}
                  onMove={effectiveCanManageFolders ? (file) => setMoveFile(file) : undefined}
                  onStar={
                    !previewMode && (currentProjectId || getProjectId()) && effectiveCanStar
                      ? handleStar
                      : undefined
                  }
                  onShare={effectiveCanShareFolder ? (file) => setShareFolder(file) : undefined}
                  onUnshare={effectiveCanShareFolder ? handleUnshare : undefined}
                  onDuplicate={effectiveCanDuplicate ? handleDuplicate : undefined}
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

        {shareFolder && currentProjectId && (
          <FolderPermissionsDialog
            open={!!shareFolder}
            onOpenChange={(open) => {
              if (!open) {
                setShareFolder(null);
                fetchFiles();
              }
            }}
            projectId={currentProjectId}
            folderId={shareFolder.id}
            folderName={shareFolder.name}
            onPermissionAdded={() => fetchFiles()}
          />
        )}

        {renameFile && (
          <RenameModal
            open={!!renameFile}
            onOpenChange={(open) => !open && setRenameFile(null)}
            file={renameFile}
            onRename={handleRename}
          />
        )}

        {moveFile && currentProjectId && (
          <MoveFileModal
            open={!!moveFile}
            onOpenChange={(open) => !open && setMoveFile(null)}
            file={moveFile}
            projectId={currentProjectId}
            onMove={handleMove}
          />
        )}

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
              router.push("/dashboard/settings?tab=billing");
            }}
            onManageFiles={() => {
              setStorageBlockedOpen(false);
            }}
          />
        )}
      </PageLayout>
    </DriveUploadShell>
  );
}

export default function DrivePageClient(props: DrivePageClientProps) {
  return (
    <Suspense
      fallback={
        <PageLayout>
          <PageNavbar title="Drive" />
          <PageContentFullHeight>
            <div className="flex items-center justify-center p-8">
              Loading...
            </div>
          </PageContentFullHeight>
        </PageLayout>
      }
    >
      <DrivePageContent initialProjectId={props.initialProjectId} />
    </Suspense>
  );
}

