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
  // Proxy API requests to backend only when no Next.js route matches.
  // Using fallback ensures app/api route handlers (e.g. drive/copy-from-url, drive/folders) are hit first.
  async rewrites() {
    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      process.env.BACKEND_URL ||
      "http://localhost:5000";
    const base = backendUrl.replace(/\/$/, "").replace(/\/api$/, "");
    return {
      fallback: [
        {
          source: "/api/:path*",
          destination: `${base}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
