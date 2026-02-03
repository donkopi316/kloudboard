import { createBrowserClient } from "@supabase/ssr";

let clientInstance: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  if (typeof window === "undefined") {
    return null as unknown as ReturnType<typeof createBrowserClient>;
  }

  // Return cached instance if available
  if (clientInstance) {
    return clientInstance;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables are missing");
  }

  clientInstance = createBrowserClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: false, // Disable auto-refresh to prevent connection spam
      detectSessionInUrl: false, // We're not using Supabase auth flow
      flowType: 'pkce',
    },
    global: {
      fetch: async (url: RequestInfo | URL, options: RequestInit = {}) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

        try {
          const response = await fetch(url, {
            ...options,
            signal: options.signal || controller.signal,
          });
          clearTimeout(timeoutId);
          return response;
        } catch (error: any) {
          clearTimeout(timeoutId);
          
          // Handle connection errors gracefully
          if (error.name === 'AbortError') {
            console.warn('Supabase request timeout:', url);
          } else if (error.message?.includes('ERR_CONNECTION_CLOSED') || error.code === 'ECONNRESET') {
            console.warn('Supabase connection closed:', url);
          } else {
            console.warn('Supabase fetch error:', error.message);
          }
          
          throw error;
        }
      },
    },
  });

  return clientInstance;
}

/**
 * Safely get the Supabase session without throwing errors.
 * Returns null if there's any error.
 */
export async function getSafeSession() {
  try {
    const client = createClient();
    if (!client) return null;

    const { data, error } = await client.auth.getSession();
    if (error) {
      console.warn('Error getting Supabase session:', error.message);
      return null;
    }
    return data.session;
  } catch (error) {
    console.warn('Failed to get Supabase session:', error instanceof Error ? error.message : error);
    return null;
  }
}
