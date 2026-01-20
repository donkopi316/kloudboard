import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { SharedDocumentViewer } from "./shared-document-viewer";
import { useAuth } from "@/contexts/auth-context";
interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function SharedDocumentPage({ params }: PageProps) {
  const { token } = await params;
  const supabase = await createClient();

  const { data: document, error } = await supabase
    .from("drive_files")
    .select(`
      id,
      name,
      document_content,
      share_mode,
      share_token,
      project_id,
      updated_at
    `)
    .eq("share_token", token)
    .single();

  if (error || !document) {
    notFound();
  }

  if (document.share_mode === "private") {
    notFound();
  }

  const user = useAuth();

  if (document.share_mode === "project") {
    if (!user) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50" style={{ paddingBottom: '10vh' }}>
          <div className="text-center">
            <h1 className="text-xl font-semibold mb-2">Sign in required</h1>
            <p className="text-muted-foreground mb-4">This document is only visible to project members.</p>
            <a 
              href={`/auth/login?redirect=/share/doc/${token}`}
              className="text-blue-600 hover:underline"
            >
              Sign in to continue
            </a>
          </div>
        </div>
      );
    }

    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", document.project_id)
      .eq("user_id", user.user.id)
      .single();

    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", document.project_id)
      .single();

    if (!membership && project?.user_id !== user.user.id) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50" style={{ paddingBottom: '10vh' }}>
          <div className="text-center">
            <h1 className="text-xl font-semibold mb-2">Access denied</h1>
            <p className="text-muted-foreground">You don't have access to this document.</p>
          </div>
        </div>
      );
    }
  }

  if (document.share_mode === "specific") {
    if (!user) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50" style={{ paddingBottom: '10vh' }}>
          <div className="text-center">
            <h1 className="text-xl font-semibold mb-2">Sign in required</h1>
            <p className="text-muted-foreground mb-4">This document is shared with specific people.</p>
            <a 
              href={`/auth/login?redirect=/share/doc/${token}`}
              className="text-blue-600 hover:underline"
            >
              Sign in to continue
            </a>
          </div>
        </div>
      );
    }

    const { data: share } = await supabase
      .from("document_shares")
      .select("id, can_edit, can_comment")
      .eq("document_id", document.id)
      .eq("user_id", user.user.id)
      .single();

    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", document.project_id)
      .eq("user_id", user.user.id)
      .single();

    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", document.project_id)
      .single();

    if (!share && !membership && project?.user_id !== user.user.id) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50" style={{ paddingBottom: '10vh' }}>
          <div className="text-center">
            <h1 className="text-xl font-semibold mb-2">Access denied</h1>
            <p className="text-muted-foreground">You don't have access to this document.</p>
          </div>
        </div>
      );
    }
  }

  if (user && document.share_mode === "specific") {
    await supabase
      .from("document_shares")
      .update({ last_accessed_at: new Date().toISOString() })
      .eq("document_id", document.id)
      .eq("user_id", user.user.id);
  }

  const documentName = document.name.replace(/\.(doc|docx|kloudboard)$/i, "");

  return (
    <SharedDocumentViewer
      documentName={documentName}
      content={document.document_content}
      updatedAt={document.updated_at}
    />
  );
}
