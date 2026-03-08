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

/** Returns true for any non-folder file — all files can be reviewed (commented on). */
export function isReviewable(mimeType?: string): boolean {
  return !!mimeType && getFileCategory(mimeType) !== "unknown";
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
