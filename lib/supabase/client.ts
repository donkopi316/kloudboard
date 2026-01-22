import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  if (typeof window === "undefined") {
    return null as unknown as ReturnType<typeof createBrowserClient>;
  }
  console.log(
    "process.env.NEXT_PUBLIC_SUPABASE_URL------------------>",
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  console.log(
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY------------------>",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  console.log(
    "process.env.NEXT_PUBLIC_B2_APPLICATION_KEY_ID------------------>",
    process.env.NEXT_PUBLIC_B2_APPLICATION_KEY_ID,
  );
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables are missing");
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
