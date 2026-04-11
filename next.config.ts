import type { NextConfig } from "next";
import path from "path";

// Pin Turbopack root when building from this app directory (avoids wrong root when parent dirs have lockfiles).
const turbopackRoot = path.resolve(process.cwd());

const nextConfig: NextConfig = {
  reactStrictMode: false,
  productionBrowserSourceMaps: false,
  // Runs early in the routing pipeline so / on the app host redirects even if middleware
  // sees an internal Host (some CloudFront / origin setups).
  async redirects() {
    return [
      {
        source: "/",
        destination: "/dashboard",
        permanent: true,
        has: [{ type: "host", value: "app.kloudboard.com" }],
      },
      // Absorbed routes → new tab locations
      { source: "/tasks", destination: "/board?tab=tasks", permanent: false },
      { source: "/analytics", destination: "/dashboard?tab=analytics", permanent: false },
      { source: "/memory", destination: "/kloudie?tab=memory", permanent: false },
    ];
  },
  // Do not use standalone for Amplify: artifact is `.next` only; standalone duplicates node_modules and is deleted postbuild anyway.
  // Keeping default output avoids generating ~100MB+ duplicate tree during CI.
  experimental: {
    serverActions: {
      bodySizeLimit: "500mb",
    },
    turbopackFileSystemCacheForDev: false,
    // Smaller client/server traces: barrel packages pull full trees otherwise
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "date-fns",
      "framer-motion",
      "react-icons",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-accordion",
      "@radix-ui/react-popover",
      "@radix-ui/react-tooltip",
    ],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  // Force Turbopack to use the CJS bundle for recharts (its ESM barrel export
  // is not parsed correctly by Turbopack, resulting in "module has no exports").
  turbopack: {
    root: turbopackRoot,
    resolveAlias: {
      recharts: "recharts/lib/index.js",
    },
  },
  // Prevent trailing slash redirects that break Stripe webhooks
  skipTrailingSlashRedirect: true,
  // Configure allowed image domains
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "yzaobuirnzzvxyeelutf.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "s3.eu-central-003.backblazeb2.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.backblazeb2.com",
        port: "",
        pathname: "/file/**",
      },
    ],
  },
  // Proxy API requests to backend. Exclude paths that have Next.js API route handlers
  // (member-permissions, stages, permissions) so they are handled by this app.
  async rewrites() {
    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      "http://localhost:5000";
    const base = backendUrl.replace(/\/$/, "").replace(/\/api$/, "");
    const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST || "";
    const posthogAssetHost = posthogHost.replace("i.posthog.com", "assets.i.posthog.com");
    return {
      beforeFiles: [
        {
          source: "/ingest/static/:path*",
          destination: `${posthogAssetHost}/static/:path*`,
        },
        {
          source: "/ingest/:path*",
          destination: `${posthogHost}/:path*`,
        },
      ],
      fallback: [
        {
          // Exclude: member-permissions, stages, and permissions (list + by-role PATCH)
          source:
            "/api/:path((?!projects\\/[^/]+\\/member-permissions(?:$|\\/))(?!projects\\/[^/]+\\/stages$)(?!projects\\/[^/]+\\/permissions(?:$|\\/)).*)",
          destination: `${base}/api/:path`,
        },
      ],
    };
  },
};

export default nextConfig;
