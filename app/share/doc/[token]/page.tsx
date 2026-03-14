import { createServiceClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function SharedDocumentPage({ params }: PageProps) {
  const { token } = await params;
  const serviceClient = createServiceClient();

  // Look up the file by share token to get projectId and fileId
  const { data: document, error } = await serviceClient
    .from("drive_files")
    .select("id, project_id")
    .eq("share_token", token)
    .single();

  if (error || !document) {
    notFound();
  }

  // Redirect to the actual document page
  redirect(`/projects/${document.project_id}/drive/doc/${document.id}`);
}
