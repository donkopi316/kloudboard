import { createClient, createServiceClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { B2_BUCKETS, getSignedDownloadUrl } from "@/lib/b2/client";
import { SharedReviewClient } from "./shared-review-client";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function SharedReviewPage({ params }: PageProps) {
  const { token } = await params;
  const serviceClient = createServiceClient();

  // Look up the file by share token
  const { data: file, error } = await serviceClient
    .from("drive_files")
    .select(`
      id,
      name,
      type,
      mime_type,
      storage_path,
      share_mode,
      share_token,
      project_id,
      updated_at
    `)
    .eq("share_token", token)
    .single();

  if (error || !file) {
    notFound();
  }

  // Get project name
  const { data: project } = await serviceClient
    .from("projects")
    .select("id, name, user_id")
    .eq("id", file.project_id)
    .single();

  const projectName = project?.name || "Unknown Project";

  // Check if the current user is authenticated and if they're a member
  let isMember = false;
  let canComment = true; // default for members/owners
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    const isOwner = project?.user_id === user.id;
    if (isOwner) {
      isMember = true;
    } else {
      const { data: membership } = await serviceClient
        .from("project_members")
        .select("id, role_tier")
        .eq("project_id", file.project_id)
        .eq("user_id", user.id)
        .maybeSingle();
      isMember = !!membership;
    }

    // Look up the user's review_share record to determine their role
    if (!isOwner) {
      const { data: reviewShare } = await serviceClient
        .from("review_shares")
        .select("can_comment")
        .eq("file_id", file.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (reviewShare) {
        canComment = reviewShare.can_comment;
      }
      // If no review_share record but user is a member, they keep default canComment=true
    }
  }

  // For "project" share mode, non-members who are authenticated still go through
  // guest accept flow — they'll join as guests. Only block if share mode is "private"
  // and user is not a member (private = invite-only, no guest self-join).

  // Generate a signed URL for the file asset
  let fileUrl: string | null = null;
  if (file.storage_path) {
    try {
      const key = String(file.storage_path).replace(/^\/+/, "").trim();
      if (key && !key.includes("..")) {
        fileUrl = await getSignedDownloadUrl(B2_BUCKETS.DRIVE_FILES, key, 3600);
      }
    } catch (err) {
      console.warn("[SharedReview] Signed URL failed:", err);
    }
  }

  return (
    <SharedReviewClient
      file={{
        id: file.id,
        name: file.name,
        type: file.type || "file",
        mime_type: file.mime_type,
        url: fileUrl,
      }}
      projectId={file.project_id}
      projectName={projectName}
      shareMode={file.share_mode}
      shareToken={token}
      isMember={isMember}
      canComment={canComment}
    />
  );
}
