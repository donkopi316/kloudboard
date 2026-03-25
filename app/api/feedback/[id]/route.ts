import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { id: feedbackId } = await params;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const service = createServiceClient();

    // Verify the user owns this feedback
    const { data: post, error: fetchError } = await service
      .from("feedback")
      .select("user_id")
      .eq("id", feedbackId)
      .maybeSingle();

    if (fetchError || !post) {
      return NextResponse.json({ error: "Feedback not found" }, { status: 404 });
    }

    const adminEmails = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const isAdmin = adminEmails.includes(user.email?.toLowerCase() ?? "");

    if (post.user_id !== user.id && !isAdmin) {
      return NextResponse.json({ error: "You can only delete your own feedback" }, { status: 403 });
    }

    // Delete votes first (foreign key), then the feedback
    await service
      .from("feedback_votes")
      .delete()
      .eq("feedback_id", feedbackId);

    const { error: deleteError } = await service
      .from("feedback")
      .delete()
      .eq("id", feedbackId);

    if (deleteError) {
      console.error("Error deleting feedback:", deleteError);
      return NextResponse.json({ error: "Failed to delete feedback" }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error in feedback DELETE API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
