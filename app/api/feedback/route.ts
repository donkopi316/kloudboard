import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
// import { authUser } from "@/lib/auth-user";
import { useAuth } from "@/contexts/auth-context";
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    
    const user = useAuth();
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { message, pageUrl } = body;

    if (!message || message.trim().length === 0) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") || "";

    const { data, error } = await supabase
      .from("feedback")
      .insert({
        user_id: user.user.id,
        message: message.trim(),
        page_url: pageUrl || "",
        user_agent: userAgent,
      })
      .select()
      .single();

    if (error) {
      console.error("Error saving feedback:", error);
      return NextResponse.json(
        { error: "Failed to save feedback" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, data },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error in feedback API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
