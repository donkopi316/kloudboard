import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY!;

async function testTrigger() {
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const testEmail = `test-${Date.now()}@example.com`;


  // Step 1: Insert a test user with notified = false
  const { error: insertError } = await supabase.from("beta_signups").insert({
    email: testEmail,
    notified: false,
    website: "https://test.com",
    team_size: "solo",
    reason: "Testing trigger",
  });

  if (insertError) {
    return;
  }
  //des: add logging
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Step 2: Update notified to true
  const { error: updateError } = await supabase
    .from("beta_signups")
    .update({ notified: true })
    .eq("email", testEmail);

  if (updateError) {
    console.error("❌ Update failed:", updateError);
    return;
  }

  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Step 3: Check if it was queued
  const { data: queueData, error: queueError } = await supabase
    .from("beta_acceptance_queue")
    .select("*")
    .eq("email", testEmail);

  if (queueError) {
    console.error("❌ Queue check failed:", queueError);
    return;
  }

  await supabase.from("beta_signups").delete().eq("email", testEmail);
  await supabase.from("beta_acceptance_queue").delete().eq("email", testEmail);
}

testTrigger().catch(console.error);
