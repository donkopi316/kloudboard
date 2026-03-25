import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { Agent, fetch as undiciFetch } from "undici";

const SUPABASE_CONNECT_TIMEOUT_MS = 5_000;
const SUPABASE_MAX_RETRIES = 2;

const supabaseServerAgent = new Agent({
  connectTimeout: SUPABASE_CONNECT_TIMEOUT_MS,
});

async function fetchWithTimeoutAndRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  let attempt = 0;
  let lastError: unknown;

  while (attempt <= SUPABASE_MAX_RETRIES) {
    try {
      // Wrap undici fetch with a per-request timeout using the shared agent.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), SUPABASE_CONNECT_TIMEOUT_MS);

      const response = (await undiciFetch(input as string | URL, {
        ...init,
        signal: controller.signal,
        dispatcher: supabaseServerAgent,
      } as any)) as unknown as Response;

      clearTimeout(timeout);
      return response;
    } catch (error) {
      lastError = error;
      attempt += 1;
      if (attempt > SUPABASE_MAX_RETRIES) {
        break;
      }
      const backoffMs = 200 * attempt * attempt;
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Supabase fetch failed after retries");
}

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: fetchWithTimeoutAndRetry,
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
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey || serviceRoleKey.trim() === "") {
    console.warn(
      "[supabase] SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) is not set. Falling back to anon key for service client – some APIs may be restricted by RLS.",
    );

    return createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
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