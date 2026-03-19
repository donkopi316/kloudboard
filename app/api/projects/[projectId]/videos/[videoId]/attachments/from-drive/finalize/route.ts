import { proxyToBackend } from "@/lib/api-proxy";
import type { NextRequest } from "next/server";

/**
 * Proxy board-card attachment finalization to Nest.
 *
 * The extra `/finalize` segment is intentional to avoid colliding with
 * Next's dynamic `attachments/[attachmentId]` route.
 */
export async function POST(request: NextRequest) {
  return proxyToBackend(request);
}

export async function OPTIONS(request: NextRequest) {
  return proxyToBackend(request);
}

