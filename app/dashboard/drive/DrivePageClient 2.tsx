"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { Search } from "lucide-react";
import { DriveSidebar, DriveSection } from "@/components/drive/drive-sidebar";
import { DriveContent } from "@/components/drive/drive-content";
import { UploadModal } from "@/components/drive/upload-modal";
import { useProjectUploads } from "@/contexts/upload-context";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { DriveUploadShell } from "@/components/drive/drive-upload-shell";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";
import {
  DriveFile,
  ViewMode,
  SortBy,
  SortOrder,
} from "@/lib/types/drive.types";
import { useStorageQuota } from "@/hooks/use-storage-quota";
import { useDriveRecentFiles } from "@/hooks/use-drive-recent-files";
import { formatBytes } from "@/lib/storage";
import { getAuthHeaders } from "@/lib/api-client";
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

export interface DrivePageClientProps {
  initialProjectId?: string | null;
}

function DrivePageContent({ initialProjectId }: DrivePageClientProps) {
  const perfStartRef = useRef<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [createFolderModalOpen, setCreateFolderModalOpen] =
    useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [reviewFile, setReviewFile] = useState<DriveFile | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<string | null>(
    initialProjectId ?? null,
  );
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
    setActiveSection(section);
    setCurrentFolder(null);
    setFolderPath([]);
    setSearchQuery("");
    setSelectedItems(new Set());
  };

  const handleOpenFolder = (folder: DriveFile) => {
    if (folder.type !== "folder") return;
    setCurrentFolder(folder.id);
    setFolderPath((prev) => [...prev, { id: folder.id, name: folder.name }]);
    setSelectedItems(new Set());
  };

  const handleNavigateToFolder = (index: number) => {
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

  const getProjectId = () => {
    if (typeof window !== "undefined") {
      return (
        localStorage.getItem("selectedProjectId") || initialProjectId || null
      );
    }
    return initialProjectId ?? null;
  };

  const currentProjectId = projectId || getProjectId();
  const { completedCount, isUploading } = useProjectUploads(currentProjectId);
  const { recentFiles, addRecent } = useDriveRecentFiles(currentProjectId);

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
    useStorageQuota(currentProjectId);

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
      setLoading(false);
      return;
    }

    const projectId = getProjectId();
    if (!projectId) {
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
      console.log("[Drive] Fetching files from:", url);

      const response = await fetch(url, {
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (response.status === 404) {
        console.log("[Drive] Files endpoint returned 404");
        setFiles([]);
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
        setCachedDriveFiles(cacheKey, []);
        setLoading(false);
        return;
      }

      const data = await response.json();
      console.log("[Drive] Files fetched:", data.files?.length || 0, "files");

      const mappedFiles: DriveFile[] = (data.files || []).map(
        (file: any) => ({
          ...file,
          mimeType: file.mime_type,
          modifiedAt: new Date(file.updated_at),
          modifiedBy: "You",
          owner: "You",
          shared: false,
        }),
      );

      console.log("[Drive] Mapped files:", mappedFiles.length, "files");
      setFiles(mappedFiles);
      setCachedDriveFiles(cacheKey, mappedFiles);
    } catch (error) {
      console.error("[Drive] Error fetching files:", error);
      setFiles([]);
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
    const cached = getCachedDriveFiles(cacheKey);
    if (cached) {
      setFiles(cached);
      setLoading(false);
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
    if (typeof window !== "undefined") {
      window.addEventListener(
        "fileUploadCompleted",
        handleUploadComplete as EventListener,
      );
      return () =>
        window.removeEventListener(
          "fileUploadCompleted",
          handleUploadComplete as EventListener,
        );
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

  const isReviewableFile = (file: DriveFile) => {
    return (
      file.mimeType?.startsWith("video/") ||
      file.mimeType?.startsWith("image/") ||
      file.mime_type?.startsWith("video/") ||
      file.mime_type?.startsWith("image/")
    );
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
    const isReviewable = isReviewableFile(file);
    if (isReviewable) {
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
        const isReviewable =
          file.mime_type?.startsWith("video/") ||
          file.mime_type?.startsWith("image/") ||
          file.mimeType?.startsWith("video/") ||
          file.mimeType?.startsWith("image/");
        if (isReviewable) {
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

  return (
    <DriveUploadShell>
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
                      : `${files.length} result${
                          files.length !== 1 ? "s" : ""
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

              <DriveContent
                projectId={currentProjectId || getProjectId() || ""}
                files={filteredFiles}
                viewMode={viewMode}
                selectedItems={selectedItems}
                onSelectItem={handleSelectItem}
                onSelectAll={handleSelectAll}
                onOpenFolder={handleOpenFolder}
                onPreviewFile={handlePreviewFile}
                onUpload={() => setUploadModalOpen(true)}
                onCreateFolder={() => setCreateFolderModalOpen(true)}
                onStar={
                  !previewMode && (currentProjectId || getProjectId())
                    ? handleStar
                    : undefined
                }
                section={activeSection}
              />
            </main>
          </div>
        </PageContentFullHeight>

        {reviewFile && (currentProjectId || previewMode) && (
          <ReviewViewer
            file={reviewFile}
            projectId={currentProjectId || "preview-project"}
            onClose={() => setReviewFile(null)}
            viewOnly={previewMode}
          />
        )}

        <UploadModal
          open={uploadModalOpen}
          onOpenChange={setUploadModalOpen}
          projectId={getProjectId() || undefined}
          folders={files.filter((f) => f.type === "folder")}
          onUploadComplete={() => {
            // Defer refetch so it runs after modal close and list updates reliably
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

