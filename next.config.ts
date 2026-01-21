import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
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
        pathname: "/file/**",
      },
      {
        protocol: "https",
        hostname: "f003.backblazeb2.com",
        port: "",
        pathname: "/file/**",
      },
    ],
  },
  // Proxy API requests to backend
  // Note: Next.js API routes in app/api are handled FIRST by Next.js.
  // This rewrite only applies if no Next.js route handler matches.
  // Routes in app/api/projects/[projectId]/* are handled by Next.js, not proxied.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://localhost:5000/api/:path*",
      },
    ];
  },
};

export default nextConfig;
