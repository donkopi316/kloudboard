import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { Agent, fetch as undiciFetch } from "undici";

const SUPABASE_CONNECT_TIMEOUT_MS = 30_000;
const supabaseServerAgent = new Agent({
  connectTimeout: SUPABASE_CONNECT_TIMEOUT_MS,
});

async function fetchWithLongConnectTimeout(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  return undiciFetch(input as string | URL, {
    ...init,
    dispatcher: supabaseServerAgent,
  } as any) as unknown as Promise<Response>;
}

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: fetchWithLongConnectTimeout,
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{ name: string; value: string; options?: any }>,
        ) {
          try {
            cookiesToSet.forEach(
              ({
                name,
                value,
                options,
              }: {
                name: string;
                value: string;
                options?: any;
              }) => cookieStore.set(name, value, options),
            );
          } catch { }
        },
      },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
}

export function createServiceClient() {
  // Check both environment variable names (with and without NEXT_PUBLIC_)
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey || serviceRoleKey.trim() === "") {
    throw new Error(
      "Service role key is required. Set SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) in .env.local. Get it from Supabase Dashboard → Settings → API → service_role key.",
    );
  }

  // Validate that it looks like a service role key (starts with 'eyJ' for JWT)
  if (!serviceRoleKey.startsWith('eyJ')) {
    console.warn("Service role key may be invalid - should start with 'eyJ' (JWT token)");
  }

  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey.trim(),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
