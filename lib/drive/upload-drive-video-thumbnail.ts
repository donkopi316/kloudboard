import { apiFetch } from "@/lib/api-client";
import { captureVideoPosterJpeg } from "./capture-video-poster";

const VIDEO_MIME = /^video\//i;

/**
 * Generates a JPEG poster from the local file and POSTs it to the Nest drive
 * thumbnail endpoint (same B2 key + metadata as backend).
 */
export async function uploadDriveVideoThumbnailFromFile(
  projectId: string,
  driveFileId: string,
  file: File,
): Promise<boolean> {
  if (!VIDEO_MIME.test(file.type || "")) {
    return false;
  }
  let jpeg: Blob;
  try {
    jpeg = await captureVideoPosterJpeg(file);
  } catch (e) {
    console.warn("[drive] video poster capture failed:", e);
    return false;
  }

  const formData = new FormData();
  formData.append("thumbnail", jpeg, "poster.jpg");

  try {
    const res = await apiFetch(
      `/api/projects/${projectId}/drive/files/${driveFileId}/thumbnail`,
      { method: "POST", body: formData },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn("[drive] thumbnail upload failed:", res.status, text);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[drive] thumbnail upload error:", e);
    return false;
  }
}

export function dispatchDriveVideoThumbnailReady(
  projectId: string,
  fileId: string,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("driveVideoThumbnailReady", {
      detail: { projectId, fileId },
    }),
  );
}
