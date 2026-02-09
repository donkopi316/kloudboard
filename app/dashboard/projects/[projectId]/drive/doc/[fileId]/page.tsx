"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { DocumentEditor } from "@/components/drive/document-editor";
import { ShareDocumentModal } from "@/components/drive/share-document-modal";
import { Loader2, ArrowLeft, Share2, MoreHorizontal, Cloud, Check, AlertCircle, FileDown, Trash2 } from "lucide-react";
import { DocEditorSkeleton } from "@/components/skeletons/doc-editor-skeleton";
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
import { addRecentFile } from "@/lib/drive-recent";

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
        const response = await apiFetch(
          `/api/projects/${projectId}/drive/files/${fileId}`
        );
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.message || err.error || "Failed to load document");
        }
        const { file: data } = await response.json();
        if (!data) throw new Error("File not found");
        setFile(data);
        setDocumentName(data.name.replace(/\.(doc|docx|kloudboard)$/i, ""));
        setLastSaved(new Date(data.updated_at));
        addRecentFile(projectId, {
          id: data.id,
          name: data.name,
          mime_type: data.mime_type,
        });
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
  }, [projectId, fileId, toast]);

  const saveContent = useCallback(async (content: any) => {
    if (!file) return;

    const response = await apiFetch(
      `/api/projects/${projectId}/drive/files/${fileId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ document_content: content }),
      }
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const message = err.message || err.error || "Failed to save";
      console.error("Error saving document:", message);
      toast({
        title: "Failed to save",
        description: "Your changes may not be saved. Please try again.",
        variant: "destructive",
      });
      throw new Error(message);
    }

    setLastSaved(new Date());
  }, [file, projectId, fileId, toast]);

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
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Failed to delete");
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
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${fileId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ name: newName }),
        }
      );
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Failed to rename");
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

  if (loading) {
    return <DocEditorSkeleton />;
  }

  if (!file) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-[#f8f9fa]">
        <p className="text-muted-foreground mb-4">Document not found</p>
        <Link href={`/dashboard/projects/${projectId}/drive`}>
          <Button variant="outline">Go Back</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#f8f9fa]">
      <header className="bg-white border-b px-3 py-2 flex items-center gap-2 shrink-0">
        <Link href={`/dashboard/projects/${projectId}/drive`} className="inline-flex">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 text-blue-600 hover:bg-blue-50"
            type="button"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        
        <div className="flex items-center gap-1">
          <div className="h-10 w-10 flex items-center justify-center">
            <svg viewBox="0 0 48 48" className="h-8 w-8">
              <path fill="#2196F3" d="M37,45H11c-1.657,0-3-1.343-3-3V6c0-1.657,1.343-3,3-3h19l10,10v29C40,43.657,38.657,45,37,45z"/>
              <path fill="#BBDEFB" d="M40,13H30V3L40,13z"/>
              <path fill="#1565C0" d="M30,13l10,10V13H30z"/>
              <path fill="#E3F2FD" d="M15,23h18v2H15V23z M15,27h18v2H15V27z M15,31h18v2H15V31z M15,35h10v2H15V35z"/>
            </svg>
          </div>
          
          <div className="flex flex-col">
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
                className="h-7 text-lg font-medium px-1 border-blue-500"
                autoFocus
              />
            ) : (
              <button
                onClick={() => setIsEditing(true)}
                className="text-lg font-medium text-left hover:bg-gray-100 px-1 rounded"
              >
                {documentName}
              </button>
            )}
            
            <div className="flex items-center gap-1.5 text-xs px-1 h-4">
              {saveStatus === "pending" && (
                <>
                  <div className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-amber-600">Unsaved changes</span>
                </>
              )}
              {saveStatus === "saving" && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-[#2563eb]" />
                  <span className="text-blue-600">Saving...</span>
                </>
              )}
              {saveStatus === "saved" && (
                <>
                  <Check className="h-3 w-3 text-green-600" />
                  <span className="text-green-600">Saved to Drive</span>
                </>
              )}
              {saveStatus === "error" && (
                <>
                  <AlertCircle className="h-3 w-3 text-red-500" />
                  <span className="text-red-600">Save failed</span>
                </>
              )}
              {saveStatus === "idle" && lastSaved && (
                <>
                  <Cloud className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">All changes saved</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1">
          <Button 
            variant="ghost" 
            size="sm" 
            className="gap-2"
            onClick={() => setShareModalOpen(true)}
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9">
                <MoreHorizontal className="h-5 w-5" />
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
      </header>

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

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{documentName}"?</AlertDialogTitle>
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
    </div>
  );
}
