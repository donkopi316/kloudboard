import { createClient } from "@/lib/supabase/server";
import { sendInvitationEmail } from "@/lib/email";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { to, projectName, role, inviteLink } = await request.json();

    if (!to || !projectName || !inviteLink) {
      return NextResponse.json(
        { error: "Missing required fields: to, projectName, inviteLink" },
        { status: 400 }
      );
    }

    const result = await sendInvitationEmail({
      to,
      projectName,
      inviterEmail: user.email || "A team member",
      role: role || "member",
      inviteLink,
    });

    if (!result.success) {
      console.error("Failed to send branded invite email:", result.error);
      return NextResponse.json(
        { error: "Failed to send email" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error in send-invite API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
