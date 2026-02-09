import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{ name: string; value: string; options?: any }>,
        ) {
          cookiesToSet.forEach(
            ({
              name,
              value,
              options,
            }: {
              name: string;
              value: string;
              options?: any;
            }) => request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(
            ({
              name,
              value,
              options,
            }: {
              name: string;
              value: string;
              options?: any;
            }) => supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  let user = null;
  const isRetryableNetworkError = (err: unknown) => {
    const e = err as { message?: string; cause?: { code?: string } };
    return (
      e?.message?.includes("fetch failed") ||
      e?.cause?.code === "EAI_AGAIN" ||
      e?.cause?.code === "ENOTFOUND"
    );
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      user = authUser;
      break;
    } catch (error) {
      if (attempt < 2 && isRetryableNetworkError(error)) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      } else {
        console.error("[Middleware] Error getting user:", error);
        break;
      }
    }
  }

  const publicRoutes = [
    "/",
    "/login",
    "/auth",
    "/pricing",
    "/beta",
    "/invite",
    "/api",
  ];
  const isPublicRoute = publicRoutes.some((route) =>
    request.nextUrl.pathname.startsWith(route),
  );

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
