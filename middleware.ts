import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { createClient } from '@/lib/supabase/server'
// Routes that require authentication (freemium - no subscription required)
const PROTECTED_ROUTES = [
  '/dashboard',
  '/project',
  '/scripts',
];

// Routes that are always accessible
const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/pricing',
  '/beta', // Beta landing page
  '/api',
  '/auth', // Auth callback routes
  '/invite', // Allow invitation acceptance without subscription
];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  
  // Handle Stripe webhook trailing slash redirect (308 fix)
  if (path === '/api/webhooks/stripe/') {
    // Rewrite to route without trailing slash
    const url = request.nextUrl.clone();
    url.pathname = '/api/webhooks/stripe';
    return NextResponse.rewrite(url);
  }
  
  // Skip middleware entirely for webhook routes
  if (path.startsWith('/api/webhooks')) {
    return NextResponse.next();
  }
  
  // Skip middleware for drive file uploads (large body parsing issue)
  if (path.includes('/drive/files')) {
    return NextResponse.next();
  }
  
  // First, update the session
  const response = await updateSession(request);
  
  // Check if route is public
  if (PUBLIC_ROUTES.some(route => path.startsWith(route))) {
    return response;
  }
  
  // Check if route requires authentication (no subscription required)
  const requiresAuth = PROTECTED_ROUTES.some(route => path.startsWith(route));
  
  if (requiresAuth) {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        // Not authenticated, redirect to login
        return NextResponse.redirect(new URL('/login', request.url));
      }
      
      // User is authenticated, allow access (no subscription check)
    } catch (error) {
      // Handle fetch failures in edge runtime gracefully
      // If we can't verify authentication, redirect to login
      console.error('[Middleware] Error checking authentication:', error);
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }
  
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
