import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const DISCORD_WEBHOOK_URL =
  "https://discord.com/api/webhooks/1479015380235059272/RNK83LxB-4WwTCudVbYSehYIdVzl1jqIj5ZvIE1Ym5cRPIS3gmDgURvf6uVl_Z84md6J";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      name,
      email,
      phone,
      area,
      experience,
      proofOfWork,
      contributions,
      motivation,
      availability,
      socials,
    } = body;

    // Validate required fields
    if (!name?.trim() || !email?.trim() || !phone?.trim() || !area || !experience || !motivation?.trim() || !availability?.trim()) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Save to database
    const supabase = createServiceClient();
    const { error } = await supabase.from("career_applications").insert({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      area,
      experience,
      proof_of_work: proofOfWork?.trim() || null,
      contributions: contributions?.trim() || null,
      motivation: motivation.trim(),
      availability: availability.trim(),
      socials: socials?.trim() || null,
    });

    if (error) {
      console.error("Error saving career application:", error);
      return NextResponse.json(
        { error: "Failed to save application" },
        { status: 500 }
      );
    }

    // Send to Discord (fire-and-forget)
    fetch(DISCORD_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: "New Career Application",
            color: 0x155dfc,
            fields: [
              { name: "Name", value: name.trim(), inline: true },
              { name: "Email", value: email.trim(), inline: true },
              { name: "Phone", value: phone.trim(), inline: true },
              { name: "Area", value: area, inline: true },
              { name: "Experience", value: experience, inline: true },
              { name: "Availability", value: availability.trim(), inline: true },
              { name: "Motivation", value: motivation.trim().slice(0, 1024) },
              ...(proofOfWork?.trim()
                ? [{ name: "Portfolio / Proof of Work", value: proofOfWork.trim().slice(0, 1024) }]
                : []),
              ...(contributions?.trim()
                ? [{ name: "Contributions", value: contributions.trim().slice(0, 1024) }]
                : []),
              ...(socials?.trim()
                ? [{ name: "Socials", value: socials.trim(), inline: true }]
                : []),
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    }).catch((err) => console.error("Discord webhook error:", err));

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("Error in careers apply API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
