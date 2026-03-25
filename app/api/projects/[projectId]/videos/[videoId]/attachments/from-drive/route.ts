import { proxyToBackend } from "@/lib/api-proxy";

/**
 * Proxy Board card attachment finalization to the backend.
 *
 * Without this, Next.js may match a different local route and return `405`
 * for `POST /from-drive`. This file guarantees the request is forwarded to
 * Nest's `VideosController.createAttachmentFromDrive`.
 */
export async function POST(request: Request) {
  return proxyToBackend(request as any);
}

export async function OPTIONS(request: Request) {
  return proxyToBackend(request as any);
}

