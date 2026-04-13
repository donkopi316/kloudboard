import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const AUTH_CALLBACK_RETRIES = 3;
const AUTH_CALLBACK_RETRY_DELAY_MS = 2000;

function isRetryableAuthError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const cause = error instanceof Error ? (error as any).cause : null;
  const code = cause?.code ?? (error as any)?.code;
  return (
    msg === "fetch failed" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
    msg.includes("timeout") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT")
  );
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? "/dashboard";
  const origin = requestUrl.origin;

  if (code) {
    const supabase = await createClient();
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= AUTH_CALLBACK_RETRIES; attempt++) {
      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);

        if (!error && data.session) {
          const forwardedHost = request.headers.get("x-forwarded-host");
          const isLocalEnv = process.env.NODE_ENV === "development";
          const hostHeader = request.headers.get("host");

          // Redirect through session-sync so the client can update token storage
          // (OAuth callback runs server-side and cannot write to localStorage)
          const sessionSyncPath = `/auth/session-sync?next=${encodeURIComponent(next)}`;

          let redirectUrl: string;
          if (forwardedHost && !isLocalEnv) {
            redirectUrl = `https://${forwardedHost}${sessionSyncPath}`;
          } else if (isLocalEnv && hostHeader) {
            // In dev, use the Host header to preserve the subdomain (e.g. app.localhost:3000)
            const protocol = requestUrl.protocol; // http:
            redirectUrl = `${protocol}//${hostHeader}${sessionSyncPath}`;
          } else {
            redirectUrl = `${origin}${sessionSyncPath}`;
          }

          return NextResponse.redirect(redirectUrl);
        }

        if (error) {
          lastError = error;
          if (!isRetryableAuthError(error)) {
            console.error("Auth callback error:", error.message);
            break;
          }
        }
      } catch (err) {
        lastError = err;
        if (!isRetryableAuthError(err)) {
          console.error("Auth callback error:", err instanceof Error ? err.message : err);
          break;
        }
        if (attempt < AUTH_CALLBACK_RETRIES) {
          await new Promise((r) => setTimeout(r, AUTH_CALLBACK_RETRY_DELAY_MS));
        }
      }
    }

    if (lastError) {
      console.error("Auth callback error:", lastError instanceof Error ? lastError.message : lastError);
    }
  }

  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
