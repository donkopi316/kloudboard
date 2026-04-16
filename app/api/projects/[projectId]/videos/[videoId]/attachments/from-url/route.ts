import { proxyToBackend } from "@/lib/api-proxy";

/**
 * Proxy Add-to-Board attachment creation to the backend.
 *
 * Without this, Next.js matches `attachments/[attachmentId]` with
 * `attachmentId === "from-url"`, which only implements DELETE → POST returns 405.
 */
export async function POST(request: Request) {
  return proxyToBackend(request as any);
}

export async function OPTIONS(request: Request) {
  return proxyToBackend(request as any);
}
