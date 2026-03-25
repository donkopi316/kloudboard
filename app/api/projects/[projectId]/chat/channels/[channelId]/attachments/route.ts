import type { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/api-proxy";

/**
 * Chat attachment uploads are fully handled by the backend (`ProjectsChatController.uploadAttachment`).
 * This route is a thin proxy that forwards the multipart/form-data request
 * (including auth) to the backend so we reuse the same B2/storage config.
 */
export async function POST(request: NextRequest) {
  return proxyToBackend(request);
}
