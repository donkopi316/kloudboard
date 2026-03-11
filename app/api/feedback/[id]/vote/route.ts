import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

// Toggle vote on a feedback post
export async function POST(
  request: NextRequest,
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

    // Use service client to bypass RLS for vote operations
    const service = createServiceClient();

    // Check if user already voted
    const { data: existingVote, error: checkError } = await service
      .from("feedback_votes")
      .select("id")
      .eq("feedback_id", feedbackId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (checkError) {
      console.error("Error checking vote:", checkError);
      return NextResponse.json({ error: "Failed to check vote" }, { status: 500 });
    }

    let voted: boolean;

    if (existingVote) {
      const { error: deleteError } = await service
        .from("feedback_votes")
        .delete()
        .eq("feedback_id", feedbackId)
        .eq("user_id", user.id);

      if (deleteError) {
        console.error("Error deleting vote:", deleteError);
        return NextResponse.json({ error: "Failed to remove vote" }, { status: 500 });
      }
      voted = false;
    } else {
      const { error: insertError } = await service
        .from("feedback_votes")
        .insert({ feedback_id: feedbackId, user_id: user.id });

      if (insertError) {
        console.error("Error inserting vote:", insertError);
        return NextResponse.json({ error: "Failed to add vote" }, { status: 500 });
      }
      voted = true;
    }

    // Recount from source of truth
    const { count, error: countError } = await service
      .from("feedback_votes")
      .select("*", { count: "exact", head: true })
      .eq("feedback_id", feedbackId);

    if (countError) {
      console.error("Error counting votes:", countError);
    }

    const newCount = count ?? 0;
    await service
      .from("feedback")
      .update({ vote_count: newCount })
      .eq("id", feedbackId);

    return NextResponse.json({ voted, vote_count: newCount });
  } catch (error) {
    console.error("Error in vote API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
