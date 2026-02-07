"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { Search, ChevronRight, Home } from "lucide-react";
import { DriveSidebar, DriveSection } from "@/components/drive/drive-sidebar";
import { DriveContent } from "@/components/drive/drive-content";
import { UploadModal } from "@/components/drive/upload-modal";
import { useProjectUploads } from "@/contexts/upload-context";
import { CreateFolderModal } from "@/components/drive/create-folder-modal";
import { FilePreviewModal } from "@/components/drive/file-preview-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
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
import { formatBytes, getStorageWarningLevel } from "@/lib/storage";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { StorageLimitBanner, StorageBlockedModal } from "@/components/storage";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/hooks/use-toast";

// Mock data for preview mode with parent_id relationships
const MOCK_FILES: DriveFile[] = [
  // Root level folders
  { id: "1", name: "Project Assets", type: "folder", mimeType: "folder", modifiedAt: new Date(), size: 0, parent_id: null },
  { id: "2", name: "Brand Guidelines", type: "folder", mimeType: "folder", modifiedAt: new Date(), size: 0, parent_id: null },
  // Root level files (shown in All Uploads)
  { id: "3", name: "hero-image.png", type: "file", mimeType: "image/png", modifiedAt: new Date(), size: 1024000, url: "https://picsum.photos/1920/1080", parent_id: null },
  { id: "4", name: "product-demo.mp4", type: "file", mimeType: "video/mp4", modifiedAt: new Date(), size: 52428800, parent_id: null },
  { id: "5", name: "logo.svg", type: "file", mimeType: "image/svg+xml", modifiedAt: new Date(), size: 8192, starred: true, parent_id: null },
  // Files inside "Project Assets" folder (id: 1)
  { id: "6", name: "presentation.pdf", type: "file", mimeType: "application/pdf", modifiedAt: new Date(), size: 2048000, parent_id: "1" },
  { id: "7", name: "wireframes.png", type: "file", mimeType: "image/png", modifiedAt: new Date(), size: 512000, url: "https://picsum.photos/1280/720", parent_id: "1" },
  { id: "10", name: "Design Drafts", type: "folder", mimeType: "folder", modifiedAt: new Date(), size: 0, parent_id: "1" },
  // Files inside "Brand Guidelines" folder (id: 2)
  { id: "8", name: "colors.pdf", type: "file", mimeType: "application/pdf", modifiedAt: new Date(), size: 128000, parent_id: "2" },
  { id: "9", name: "typography.pdf", type: "file", mimeType: "application/pdf", modifiedAt: new Date(), size: 256000, parent_id: "2" },
  // Trashed files
  { id: "11", name: "notes.txt", type: "file", mimeType: "text/plain", modifiedAt: new Date(), size: 1024, trashed: true, parent_id: null },
  { id: "12", name: "old-draft.docx", type: "file", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", modifiedAt: new Date(), size: 35000, trashed: true, parent_id: null },
];

const MOCK_REVIEW_FILE: DriveFile = {
  id: "preview-review",
  name: "hero-wireframe.png",
  type: "file",
  mimeType: "image/png",
  mime_type: "image/png",
  modifiedAt: new Date(),
  size: 1024000,
  url: "https://picsum.photos/1920/1080",
};

function DrivePageContent() {
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>([]);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [createFolderModalOpen, setCreateFolderModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null);
  const [reviewFile, setReviewFile] = useState<DriveFile | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [storageBlockedOpen, setStorageBlockedOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeSection, setActiveSection] = useState<DriveSection>('my-drive');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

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
      setReviewFile(MOCK_REVIEW_FILE);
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
    setFolderPath(prev => [...prev, { id: folder.id, name: folder.name }]);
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
  const { completedCount, isUploading } = useProjectUploads(currentProjectId);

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
  } = useStorageQuota(currentProjectId);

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
      setFiles(MOCK_FILES);
      setLoading(false);
      return;
    }

    const projectId = getProjectId();
    if (!projectId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const params = new URLSearchParams();

      if (activeSection === "starred") {
        params.set("starred", "true");
      } else if (debouncedSearch.trim()) {
        params.set("q", debouncedSearch.trim());
      } else if (currentFolder) {
        params.set("parent_id", currentFolder);
      }

      const url = `/api/projects/${projectId}/drive/files?${params.toString()}`;
      console.log('[Drive] Fetching files from:', url);

      const response = await fetch(url, {
        credentials: "include",
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 404) {
        console.log('[Drive] Files endpoint returned 404');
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
      console.log('[Drive] Files fetched:', data.files?.length || 0, 'files');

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

      console.log('[Drive] Mapped files:', mappedFiles.length, 'files');
      setFiles(mappedFiles);
    } catch (error) {
      console.error("[Drive] Error fetching files:", error);
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [currentFolder, debouncedSearch, previewMode, activeSection]);

  useEffect(() => {
    if (previewMode) {
      setFiles(MOCK_FILES);
      setLoading(false);
      return;
    }
    const currentProjectId = getProjectId();
    setProjectId(currentProjectId);
    if (currentProjectId) {
      fetchFiles();
    }
  }, [previewMode]);

  useEffect(() => {
    if (currentProjectId) {
      fetchFiles();
    }
  }, [fetchFiles, currentProjectId]);

  const prevCompletedCountRef = useRef(0);
  const uploadModalClosedRef = useRef(true);
  const wasUploadingRef = useRef(false);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (completedCount !== prevCompletedCountRef.current) {
      console.log(`[Drive] completedCount changed: ${prevCompletedCountRef.current} -> ${completedCount}, currentProjectId: ${currentProjectId}`);
      prevCompletedCountRef.current = completedCount;
    }
  }, [completedCount, currentProjectId]);

  useEffect(() => {
    if (completedCount > prevCompletedCountRef.current && currentProjectId) {
      console.log(`[Drive] Upload completed detected! Count: ${prevCompletedCountRef.current} -> ${completedCount}`);

      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = null;
      }

      console.log('[Drive] Immediate refresh after upload completion');
      fetchFiles();
      refreshQuota();

      const delays = [500, 1000, 2000, 3000, 5000];
      delays.forEach((delay, index) => {
        setTimeout(() => {
          console.log(`[Drive] Refresh attempt ${index + 2} after ${delay}ms`);
          fetchFiles();
          refreshQuota();
        }, delay);
      });

      let pollCount = 0;
      refreshIntervalRef.current = setInterval(() => {
        pollCount++;
        console.log(`[Drive] Polling for new files (attempt ${pollCount})`);
        fetchFiles();
        refreshQuota();

        if (pollCount >= 5) {
          if (refreshIntervalRef.current) {
            clearInterval(refreshIntervalRef.current);
            refreshIntervalRef.current = null;
          }
        }
      }, 2000);

      return () => {
        if (refreshIntervalRef.current) {
          clearInterval(refreshIntervalRef.current);
          refreshIntervalRef.current = null;
        }
      };
    } else if (completedCount > prevCompletedCountRef.current && !currentProjectId) {
      console.warn('[Drive] Upload completed but currentProjectId is null!', { completedCount, projectId });
    }
  }, [completedCount, fetchFiles, refreshQuota, currentProjectId, projectId]);

  useEffect(() => {
    if (wasUploadingRef.current && !isUploading && currentProjectId) {
      console.log('[Drive] Upload state changed: uploading -> not uploading');
      fetchFiles();
      refreshQuota();

      const timeout1 = setTimeout(() => {
        console.log('[Drive] Refresh after upload state change (1.5s)');
        fetchFiles();
        refreshQuota();
      }, 1500);

      const timeout2 = setTimeout(() => {
        console.log('[Drive] Refresh after upload state change (3s)');
        fetchFiles();
        refreshQuota();
      }, 3000);

      const timeout3 = setTimeout(() => {
        console.log('[Drive] Refresh after upload state change (5s)');
        fetchFiles();
        refreshQuota();
      }, 5000);

      wasUploadingRef.current = false;
      return () => {
        clearTimeout(timeout1);
        clearTimeout(timeout2);
        clearTimeout(timeout3);
      };
    }
    if (isUploading) {
      wasUploadingRef.current = true;
      console.log('[Drive] Upload started');
    }
  }, [isUploading, fetchFiles, refreshQuota, currentProjectId]);

  useEffect(() => {
    if (!uploadModalOpen && uploadModalClosedRef.current === false) {
      console.log('[Drive] Upload modal closed, refreshing files. currentProjectId:', currentProjectId);

      const projectIdToUse = currentProjectId || getProjectId();
      if (projectIdToUse) {
        const timeoutId = setTimeout(() => {
          console.log('[Drive] Refreshing files after modal close');
          fetchFiles();
          refreshQuota();
        }, 2000);
        uploadModalClosedRef.current = true;
        return () => clearTimeout(timeoutId);
      }
      uploadModalClosedRef.current = true;
    }
    if (uploadModalOpen) {
      uploadModalClosedRef.current = false;
    }
  }, [uploadModalOpen, fetchFiles, refreshQuota, currentProjectId]);

  useEffect(() => {
    if (!createFolderModalOpen) {
      fetchFiles();
    }
  }, [createFolderModalOpen, fetchFiles]);

  useEffect(() => {
    const handleUploadComplete = (event: CustomEvent) => {
      const { projectId: uploadProjectId, parentId } = event.detail;
      const currentProjectId = getProjectId();

      console.log('[Drive] Received fileUploadCompleted event:', {
        uploadProjectId,
        currentProjectId,
        matches: uploadProjectId === currentProjectId
      });

      if (uploadProjectId === currentProjectId) {
        if (!currentFolder || parentId === currentFolder) {
          console.log('[Drive] Refreshing files after upload completion event');
          fetchFiles();
          refreshQuota();

          setTimeout(() => {
            console.log('[Drive] Refresh after upload event (1s)');
            fetchFiles();
            refreshQuota();
          }, 1000);

          setTimeout(() => {
            console.log('[Drive] Refresh after upload event (2s)');
            fetchFiles();
            refreshQuota();
          }, 2000);

          setTimeout(() => {
            console.log('[Drive] Refresh after upload event (3s)');
            fetchFiles();
            refreshQuota();
          }, 3000);
        }
      }
    };

    window.addEventListener('fileUploadCompleted', handleUploadComplete as EventListener);

    return () => {
      window.removeEventListener('fileUploadCompleted', handleUploadComplete as EventListener);
    };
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
      file.mimeType?.startsWith("video/") || file.mimeType?.startsWith("image/") ||
      file.mime_type?.startsWith("video/") || file.mime_type?.startsWith("image/")
    );
  };

  const handlePreviewFile = (file: DriveFile) => {
    const isKloudboardDoc = file.mime_type?.startsWith("application/kloudboard.") ||
      file.mimeType?.startsWith("application/kloudboard.");
    if (isKloudboardDoc) {
      // Open kloudboard documents in editor
      return;
    }
    const isReviewable = isReviewableFile(file);
    if (isReviewable) {
      setReviewFile(file);
    } else {
      setPreviewFile(file);
    }
  };

  const handleStar = async (file: DriveFile) => {
    if (file.type !== "file") return;
    const projectIdToUse = currentProjectId || getProjectId();
    if (!projectIdToUse || previewMode) return;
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

      const starred = !file.starred;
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
      toast({
        title: starred ? "Starred" : "Unstarred",
        description: starred ? `${file.name} added to starred` : `${file.name} removed from starred`,
      });
      fetchFiles();
    } catch (error) {
      console.error("Error toggling star:", error);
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
        return sortedFiles.filter(f => f.shared && !f.trashed);

      case 'trash':
        return sortedFiles.filter(f => f.trashed);

      case 'kloudboard-uploads':
        // Only show root-level files (no folders)
        return sortedFiles.filter(f => f.type === 'file' && !f.trashed && !f.parent_id);

      case 'my-drive':
      default:
        if (!currentFolder) {
          // At root: only show root-level folders (parent_id is null)
          return sortedFiles.filter(f => f.type === 'folder' && !f.trashed && !f.parent_id);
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
          <div className="flex items-center gap-4">
            <span>Drive</span>
            <div className="flex items-center gap-2">
              <div className="w-28">
                <Progress
                  value={quota ? Math.min(100, quota.percentUsed) : 0}
                  className={cn(
                    "h-1.5 bg-gray-200",
                    warningLevel === "blocked" && "[&>div]:bg-red-500",
                    warningLevel === "critical" && "[&>div]:bg-amber-500",
                    warningLevel === "warning" && "[&>div]:bg-yellow-500",
                    warningLevel === "ok" && "[&>div]:bg-gray-400"
                  )}
                />
              </div>
              <span className="text-xs font-normal text-muted-foreground">
                {quota ? `${formatBytes(quota.used)} / ${formatBytes(quota.limit)}` : "..."}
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
          </div>
        }
      />

      <PageContentFullHeight>
        <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
          <DriveSidebar
            activeSection={activeSection}
            onSectionChange={handleSectionChange}
            onUpload={() => setUploadModalOpen(true)}
            onCreateFolder={() => setCreateFolderModalOpen(true)}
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

            {/* Breadcrumb navigation */}
            {activeSection === 'my-drive' && folderPath.length > 0 && (
              <div className="flex items-center gap-1 px-5 py-3 border-b border-gray-200 bg-white">
                <button
                  onClick={() => handleNavigateToFolder(-1)}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Home className="h-4 w-4" />
                  <span>My Storage</span>
                </button>
                {folderPath.map((folder, index) => (
                  <div key={folder.id} className="flex items-center gap-1">
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    <button
                      onClick={() => handleNavigateToFolder(index)}
                      className={cn(
                        "text-sm transition-colors",
                        index === folderPath.length - 1
                          ? "text-foreground font-medium"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {folder.name}
                    </button>
                  </div>
                ))}
              </div>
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

            <DriveContent
              files={filteredFiles}
              viewMode={viewMode}
              selectedItems={selectedItems}
              onSelectItem={handleSelectItem}
              onSelectAll={handleSelectAll}
              onOpenFolder={handleOpenFolder}
              onPreviewFile={handlePreviewFile}
              onUpload={() => setUploadModalOpen(true)}
              onCreateFolder={() => setCreateFolderModalOpen(true)}
              onStar={!previewMode && (currentProjectId || getProjectId()) ? handleStar : undefined}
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
        parentId={currentFolder}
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
  );
}

export default function DrivePage() {
  return (
    <Suspense fallback={<PageLayout><PageNavbar title="Drive" /><PageContentFullHeight><div className="flex items-center justify-center p-8">Loading...</div></PageContentFullHeight></PageLayout>}>
      <DrivePageContent />
    </Suspense>
  );
}
