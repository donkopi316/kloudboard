import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
    },
    turbopackFileSystemCacheForDev: false,
  },
  // Force Turbopack to use the CJS bundle for recharts (its ESM barrel export
  // is not parsed correctly by Turbopack, resulting in "module has no exports").
  turbopack: {
    resolveAlias: {
      recharts: "recharts/lib/index.js",
    },
    turbopackFileSystemCacheForDev: false,
  },
  // Force Turbopack to use the CJS bundle for recharts (its ESM barrel export
  // is not parsed correctly by Turbopack, resulting in "module has no exports").
  turbopack: {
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
        hostname: "f003.backblazeb2.com",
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
      process.env.BACKEND_URL ||
      "http://localhost:5000";
    const base = backendUrl.replace(/\/$/, "").replace(/\/api$/, "");
    return {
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
