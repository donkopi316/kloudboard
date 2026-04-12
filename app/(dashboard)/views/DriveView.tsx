"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DriveToolbar } from "@/components/drive/drive-toolbar";
import {
  DriveSidebar,
  type DriveSection,
} from "@/components/drive/drive-sidebar";
import { DriveContent } from "@/components/drive/drive-content";
import { UploadModal } from "@/components/drive/upload-modal";
import { useProjectUploads } from "@/contexts/upload-context";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import { DriveFile, SortBy, SortOrder } from "@/lib/types/drive.types";
import { usePersistedDriveViewMode } from "@/hooks/use-drive-view-mode";
import { useWorkspaceStorageQuota } from "@/hooks/use-workspace-storage-quota";
import { useDriveRecentFiles } from "@/hooks/use-drive-recent-files";
import { formatBytes, getStorageWarningLevel } from "@/lib/storage";
import { getAuthHeaders } from "@/lib/api-client";
import { Progress } from "@/components/ui/progress";
import { HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";
import { StorageLimitBanner, StorageBlockedModal } from "@/components/storage";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { DriveUploadShell } from "@/components/drive/drive-upload-shell";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { isDriveFileReviewable } from "@/lib/utils/file-types";

export default function DrivePage() {
  const [viewMode, setViewMode] = usePersistedDriveViewMode();
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [createFolderModalOpen, setCreateFolderModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId");
    }
    return null;
  });
  const [storageBlockedOpen, setStorageBlockedOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeSection, setActiveSection] = useState<DriveSection>("my-drive");
  const router = useRouter();
  const { toast } = useToast();

  const getProjectId = () => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId");
    }
    return null;
  };

  const currentProjectId = projectId || getProjectId();
  const { completedCount, isUploading } = useProjectUploads(currentProjectId);
  const { recentFiles, addRecent } = useDriveRecentFiles(currentProjectId);
  const { can } = useProjectPermissionsContext();
  const canUpload = !!currentProjectId && can("drive_upload_files");
  const canCreateFolder = !!currentProjectId && can("drive_create_folders");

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
    const projectId = getProjectId();
    if (!projectId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const params = new URLSearchParams();

      if (activeSection === "trash") {
        params.set("trashed", "true");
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

      const response = await apiFetch(url, {
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (response.status === 404) {
        setFiles([]);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        console.error('[Drive] Error fetching files:', response.status, response.statusText);
        const errorText = await response.text().catch(() => 'Unknown error');
        console.error('[Drive] Error response:', errorText);
        setFiles([]);
        setLoading(false);
        return;
      }

      const data = await response.json();

      const mappedFiles: DriveFile[] = (data.files || []).map(
        (file: any) => ({
          ...file,
          mimeType: file.mime_type,
          modifiedAt: new Date(file.updated_at),
          modifiedBy: "You",
          owner: "You",
          shared: false,
        })
      );

      setFiles(mappedFiles);
    } catch (error) {
      console.error("[Drive] Error fetching files:", error);
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [currentFolder, debouncedSearch, activeSection]);

  useEffect(() => {
    const currentProjectId = getProjectId();
    setProjectId(currentProjectId);
    if (currentProjectId) {
      fetchFiles();
    }
  }, []);

  useEffect(() => {
    if (currentProjectId) {
      fetchFiles();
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
    if (typeof window !== "undefined") {
      window.addEventListener("fileUploadCompleted", handleUploadComplete as EventListener);
      return () =>
        window.removeEventListener("fileUploadCompleted", handleUploadComplete as EventListener);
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
    if (currentProjectId) {
      addRecent({ id: file.id, name: file.name, mime_type: file.mime_type || file.mimeType });
    }
    const isKloudboardDoc = file.mime_type?.startsWith("application/kloudboard.") || file.mimeType?.startsWith("application/kloudboard.");
    if (isKloudboardDoc && currentProjectId) {
      router.push(`/projects/${currentProjectId}/drive/doc/${file.id}`);
      return;
    }
    if (currentProjectId && isDriveFileReviewable(file)) {
      router.push(`/projects/${currentProjectId}/drive/review/${file.id}`);
      return;
    }
    setPreviewFile(file);
  };

  const handleOpenRecentFile = useCallback(
    async (fileId: string) => {
      const projectIdToUse = currentProjectId || getProjectId();
      if (!projectIdToUse) return;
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
        if (isDriveFileReviewable(file)) {
          router.push(`/projects/${projectIdToUse}/drive/review/${file.id}`);
          return;
        }
        setPreviewFile({ ...file, mimeType: file.mime_type || file.mimeType });
      } catch (err) {
        console.error("Error opening recent file:", err);
        toast({ title: "Error", description: "Could not open file", variant: "destructive" });
      }
    },
    [currentProjectId, router, toast]
  );

  const handleStar = async (file: DriveFile) => {
    if (file.type !== "file") return;
    const projectId = getProjectId();
    if (!projectId) return;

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
        `/api/projects/${projectId}/drive/files/${file.id}`,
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

  return (
    <DriveUploadShell>
      <PageLayout>
        <PageNavbar
        title="Drive"
        actions={
          <div className="relative w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search all files..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full pl-10 pr-10 bg-white border-gray-200"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        }
      />

      <PageContentFullHeight>
        <div className="flex h-full overflow-hidden bg-gray-50/50 border-t border-gray-200">
          <DriveSidebar
            activeSection={activeSection}
            onSectionChange={setActiveSection}
            recentFiles={recentFiles}
            onOpenRecentFile={handleOpenRecentFile}
          />

          <main className="flex flex-1 flex-col overflow-hidden bg-white">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 bg-white">
              <span className="text-sm font-semibold text-gray-900">Drive</span>

              <div className="flex-1 max-w-[180px]">
                <Progress
                  value={quota ? Math.min(100, quota.percentUsed) : 0}
                  className={cn(
                    "h-1.5 bg-gray-200",
                    warningLevel === "blocked" && "[&>div]:bg-red-500",
                    warningLevel === "critical" && "[&>div]:bg-amber-500",
                    warningLevel === "warning" && "[&>div]:bg-yellow-500",
                    warningLevel === "ok" && "[&>div]:bg-blue-500"
                  )}
                />
              </div>

              <span className="text-xs font-medium text-gray-600">
                {quota
                  ? `${formatBytes(quota.used)} / ${formatBytes(quota.limit)}`
                  : "Loading..."}
              </span>

              {warningLevel === "blocked" && (
                <button
                  onClick={() => setStorageBlockedOpen(true)}
                  className="text-xs text-red-600 font-medium hover:underline ml-auto"
                >
                  Storage full — Add more
                </button>
              )}
            </div>

            {quota && !bannerDismissed && warningLevel !== "ok" && (
              <StorageLimitBanner
                quota={quota}
                warningLevel={warningLevel}
                onAddStorage={() =>
                  router.push("/settings?tab=billing")
                }
                onDismiss={() => setBannerDismissed(true)}
                className="mx-4 mt-3"
              />
            )}

            {debouncedSearch && (
              <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border-b border-blue-100">
                <Search className="h-4 w-4 text-blue-600" />
                <span className="text-sm text-blue-800">
                  {loading
                    ? "Searching..."
                    : `${files.length} result${files.length !== 1 ? "s" : ""
                    } for "${debouncedSearch}"`}
                </span>
                <button
                  onClick={() => setSearchQuery("")}
                  className="ml-auto text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  Clear search
                </button>
              </div>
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
              onUpload={canUpload ? () => setUploadModalOpen(true) : undefined}
              onCreateFolder={canCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
            />

            <DriveContent
              projectId={currentProjectId || getProjectId() || ""}
              files={files}
              viewMode={viewMode}
              selectedItems={selectedItems}
              onSelectItem={handleSelectItem}
              onSelectAll={handleSelectAll}
              onOpenFolder={(folder) => setCurrentFolder(folder.id)}
              onPreviewFile={handlePreviewFile}
              onUpload={canUpload ? () => setUploadModalOpen(true) : undefined}
              onCreateFolder={canCreateFolder ? () => setCreateFolderModalOpen(true) : undefined}
              onStar={handleStar}
            />
          </main>
        </div>
      </PageContentFullHeight>

      <UploadModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        projectId={getProjectId() || undefined}
        folders={files.filter((f) => f.type === "folder")}
        onUploadComplete={() => {
          requestAnimationFrame(() => {
            fetchFiles();
            refreshQuota();
          });
        }}
        onStorageLimitHit={() => setStorageBlockedOpen(true)}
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
    </DriveUploadShell>
  );
}
