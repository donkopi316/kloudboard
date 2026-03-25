 "use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef } from "react";
import nextDynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { getSafeSession } from "@/lib/supabase/client";
const DocumentEditor = nextDynamic(
  () =>
    import("@/components/drive/document-editor").then(
      (m) => m.DocumentEditor,
    ),
  { ssr: false },
);
import { ShareDocumentModal } from "@/components/drive/share-document-modal";
import { Loader2, Share2, MoreHorizontal, AlertCircle, FileDown, Trash2 } from "lucide-react";
import Image from "next/image";
import { DocEditorSkeleton } from "@/components/skeletons/doc-editor-skeleton";
import { PageLayout, PageNavbar } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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

interface DriveFile {
  id: string;
  name: string;
  document_content: any;
  project_id: string;
  mime_type: string;
  updated_at: string;
}

export default function DocumentPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();

  const projectId = params.projectId as string;
  const fileId = params.fileId as string;

  const [file, setFile] = useState<DriveFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [documentName, setDocumentName] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [savingOverlayOpen, setSavingOverlayOpen] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [saveCompleted, setSaveCompleted] = useState(false);
  const editorRef = useRef<{ getHTML: () => string } | null>(null);
  const { user: authUser } = useAuth();

  useEffect(() => {
    if (authUser?.id) {
      setCurrentUserId(authUser.id);
    }
  }, [authUser]);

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
        setDocumentName(data.name.replace(/\.(doc|docx|kloudboard)$/i, ""));
        setLastSaved(new Date(data.updated_at));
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

  const saveContent = useCallback(async (content: any) => {
    if (!file) return;

    try {
      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "PATCH",
        credentials: "include",
        headers,
        body: JSON.stringify({ document_content: content }),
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

  const handleSaveStatusChange = useCallback((status: "idle" | "pending" | "saving" | "saved" | "error") => {
    setSaveStatus(status);
  }, []);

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
      router.push(`/dashboard/projects/${projectId}/drive`);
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
      <PageLayout>
        <PageNavbar title="Document" />
        <div className="flex-1 flex flex-col items-center justify-center">
          <p className="text-muted-foreground mb-4">Document not found</p>
          <Button variant="outline" onClick={() => router.back()}>
            Go Back
          </Button>
        </div>
      </PageLayout>
    );
  }

  const saveIndicator = (
    <span className="flex items-center gap-1 shrink-0 ml-1 text-xs">
      {saveStatus === "saving" && (
        <span className="flex items-center gap-1 text-green-600/70">
          <Loader2 className="h-3 w-3 animate-spin" />
          Saving
        </span>
      )}
      {(saveStatus === "saved" || (saveStatus === "idle" && lastSaved)) && (
        <span className="text-green-600/70">Saved</span>
      )}
      {saveStatus === "error" && (
        <span className="flex items-center gap-1 text-red-500">
          <AlertCircle className="h-3 w-3" />
          Failed
        </span>
      )}
    </span>
  );

  const navTitle = (
    <span className="flex items-center gap-2">
      <button
        onClick={() => navigateWithGuard(`/dashboard/projects/${projectId}/drive`)}
        className="text-muted-foreground hover:text-foreground transition-colors"
      >
        Drive
      </button>
      <span className="text-muted-foreground/50">/</span>
      {isEditing ? (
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
          className="h-6 w-48 text-[13px] font-semibold px-1.5 py-0 border-gray-300 focus:border-gray-400"
          autoFocus
        />
      ) : (
        <button
          onClick={() => setIsEditing(true)}
          className="font-semibold text-[#1a2530] hover:bg-gray-100 px-1 -mx-1 rounded transition-colors"
        >
          {documentName}
        </button>
      )}
      {saveIndicator}
    </span>
  );

  const navActions = (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        className="gap-1.5 h-7 text-xs bg-gray-900 text-white hover:bg-gray-800"
        onClick={() => setShareModalOpen(true)}
      >
        <Share2 className="h-3 w-3" />
        Share
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7">
            <MoreHorizontal className="h-3.5 w-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={downloadAsPDF}>
            <FileDown className="h-4 w-4 mr-2" />
            Download as PDF
          </DropdownMenuItem>
          <DropdownMenuItem onClick={downloadAsWord}>
            <FileDown className="h-4 w-4 mr-2" />
            Download as Word
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setDeleteDialogOpen(true)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete document
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <PageLayout>
      <PageNavbar title={navTitle} actions={navActions} />

      <div className="flex-1 overflow-hidden">
        <DocumentEditor
          initialContent={file.document_content}
          onSave={saveContent}
          onSaveStatusChange={handleSaveStatusChange}
          documentId={fileId}
          currentUserId={currentUserId || undefined}
        />
      </div>

      <ShareDocumentModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        documentId={fileId}
        documentName={documentName}
        projectId={projectId}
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
              {saveCompleted ? "Saved" : saveStatus === "error" ? "Failed to save" : "Saving..."}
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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{documentName}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <span className="block">This action cannot be undone. This will permanently delete the document and all its comments.</span>
                <span className="block font-medium text-foreground">Type DELETE to confirm:</span>
                <Input
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                  placeholder="DELETE"
                  className="font-mono"
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirmText("")}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={deleteDocument}
              disabled={deleteConfirmText !== "DELETE" || isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
    </PageLayout>
  );
}
