import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function testTrigger() {
  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  
  const testEmail = `test-${Date.now()}@example.com`;
  
  console.log('🧪 Testing beta acceptance trigger...\n');
  
  // Step 1: Insert a test user with notified = false
  console.log(`1. Inserting test user: ${testEmail}`);
  const { error: insertError } = await supabase
    .from('beta_signups')
    .insert({
      email: testEmail,
      notified: false,
      website: 'https://test.com',
      team_size: 'solo',
      reason: 'Testing trigger'
    });
  
  if (insertError) {
    console.error('❌ Insert failed:', insertError);
    return;
  }
  console.log('✅ Test user inserted\n');
  
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Step 2: Update notified to true
  console.log('2. Updating notified to TRUE...');
  const { error: updateError } = await supabase
    .from('beta_signups')
    .update({ notified: true })
    .eq('email', testEmail);
  
  if (updateError) {
    console.error('❌ Update failed:', updateError);
    return;
  }
  console.log('✅ Updated to notified = TRUE\n');
  
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Step 3: Check if it was queued
  console.log('3. Checking beta_acceptance_queue...');
  const { data: queueData, error: queueError } = await supabase
    .from('beta_acceptance_queue')
    .select('*')
    .eq('email', testEmail);
  
  if (queueError) {
    console.error('❌ Queue check failed:', queueError);
    return;
  }
  
  if (queueData && queueData.length > 0) {
    console.log('✅ Email was queued! Trigger is working!');
    console.log('Queue entry:', queueData[0]);
  } else {
    console.log('❌ Email was NOT queued. Trigger may not be working.');
  }
  
  console.log('\n4. Cleaning up test data...');
  await supabase.from('beta_signups').delete().eq('email', testEmail);
  await supabase.from('beta_acceptance_queue').delete().eq('email', testEmail);
  console.log('✅ Cleanup complete');
}

testTrigger().catch(console.error);
