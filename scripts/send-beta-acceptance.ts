/**
 * Manual script to send beta acceptance email
 *
 * Usage:
 * npx tsx scripts/send-beta-acceptance.ts user@example.com
 *
 * Or to accept a user and send email:
 * npx tsx scripts/send-beta-acceptance.ts user@example.com --accept
 */

import { createClient } from "@supabase/supabase-js";
import { sendBetaAcceptanceEmail } from "../lib/email";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing required environment variables");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
  const email = process.argv[2];
  const shouldAccept = process.argv.includes("--accept");

  if (!email) {
    console.error(
      "Usage: npx tsx scripts/send-beta-acceptance.ts user@example.com [--accept]",
    );
    process.exit(1);
  }

  console.log(`Processing beta acceptance for: ${email}`);

  // Check if we've already sent an acceptance email
  const { data: alreadySent } = await supabase
    .from("beta_acceptance_sent")
    .select("email, sent_at")
    .eq("email", email)
    .maybeSingle();

  if (alreadySent) {
    console.log(
      `⊘ Acceptance email already sent to ${email} on ${new Date(alreadySent.sent_at).toLocaleString()}`,
    );
    console.log("Skipping to prevent duplicate email.");
    process.exit(0);
  }

  // If --accept flag is provided, update the database first
  if (shouldAccept) {
    console.log("Updating notified status to true...");
    const { error: updateError } = await supabase
      .from("beta_signups")
      .update({ notified: true })
      .eq("email", email);

    if (updateError) {
      console.error("Error updating beta signup:", updateError);
      process.exit(1);
    }
    console.log("✓ Updated notified status");
  }

  // Send the acceptance email
  console.log("Sending acceptance email...");
  const result = await sendBetaAcceptanceEmail(email);

  if (result.success) {
    // Track that we sent this email
    const { error: trackError } = await supabase
      .from("beta_acceptance_sent")
      .insert({ email });

    if (trackError) {
      console.warn("⚠ Email sent but failed to track:", trackError.message);
    }

    console.log("✓ Acceptance email sent successfully!");
  } else {
    console.error("✗ Failed to send acceptance email:", result.error);
    process.exit(1);
  }
}

main();
