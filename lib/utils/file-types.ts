export type FileCategory = "video" | "image" | "pdf" | "audio" | "text" | "document" | "unknown";

const TEXT_TYPES = ["text/plain", "text/csv", "text/markdown"];
const OFFICE_TYPES = [
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];

export function getFileCategory(mimeType?: string): FileCategory {
  if (!mimeType) return "unknown";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType.startsWith("audio/")) return "audio";
  if (TEXT_TYPES.includes(mimeType)) return "text";
  if (OFFICE_TYPES.includes(mimeType)) return "document";
  return "unknown";
}

/** Returns true for file types that support the review viewer (annotations, comments overlay). */
export function isReviewable(mimeType?: string): boolean {
  if (!mimeType) return false;
  const cat = getFileCategory(mimeType);
  // Text and office docs don't use the review viewer
  return cat !== "unknown" && cat !== "text" && cat !== "document";
}

export function getReviewLabel(mimeType?: string): string {
  const labels: Record<FileCategory, string> = {
    video: "Video Review",
    image: "Image Review",
    pdf: "PDF Review",
    audio: "Audio Review",
    text: "Text Review",
    document: "Document Review",
    unknown: "File Review",
  };
  return labels[getFileCategory(mimeType)];
}

/** Image and video support spatial annotations (drawing tools). */
export function hasAnnotationSupport(mimeType?: string): boolean {
  const cat = getFileCategory(mimeType);
  return cat === "image" || cat === "video";
}

/** Video and audio support timeline timestamps. */
export function hasTimestampSupport(mimeType?: string): boolean {
  const cat = getFileCategory(mimeType);
  return cat === "video" || cat === "audio";
}

/** Image and video support spatial pin/region markers. */
export function hasSpatialSupport(mimeType?: string): boolean {
  const cat = getFileCategory(mimeType);
  return cat === "image" || cat === "video";
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return "—";
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}
