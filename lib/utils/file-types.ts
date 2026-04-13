export type FileCategory = "video" | "image" | "pdf" | "audio" | "text" | "document" | "unknown";

const TEXT_TYPES = ["text/plain", "text/csv", "text/markdown"];
const OFFICE_TYPES = [
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
];

/** True for Office binaries that can be embedded via Microsoft's Office Online Viewer. */
export function isOfficeDocument(mimeType?: string): boolean {
  if (!mimeType) return false;
  return OFFICE_TYPES.includes(mimeType);
}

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
  // Office binaries stay on download / external flow; everything else reviewable opens in-app (incl. text).
  return cat !== "unknown" && cat !== "document";
}

/**
 * Prefer a concrete MIME from the API; if missing or generic, infer from filename so .txt / .md / .csv
 * still open in the review viewer instead of a raw `/content` tab.
 */
export function resolveDriveFileMimeType(
  fileName: string | undefined | null,
  mimeType?: string | null,
): string | undefined {
  const m = (mimeType ?? "").trim();
  if (m && m !== "application/octet-stream") return m;
  const inferred = inferMimeTypeFromFileName(fileName || undefined);
  if (inferred) return inferred;
  return m || undefined;
}

export function isDriveFileReviewable(file: {
  name?: string;
  mime_type?: string;
  mimeType?: string;
}): boolean {
  return isReviewable(
    resolveDriveFileMimeType(file.name, file.mime_type || file.mimeType),
  );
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

/** When the server sends a missing or generic MIME, infer from the filename so the review viewer picks the right player. */
export function inferMimeTypeFromFileName(fileName: string | undefined | null): string | undefined {
  if (!fileName || typeof fileName !== "string") return undefined;
  const match = fileName.match(/\.([a-zA-Z0-9]+)$/);
  const ext = match ? match[1].toLowerCase() : "";
  if (!ext) return undefined;
  const map: Record<string, string> = {
    mov: "video/quicktime",
    mp4: "video/mp4",
    webm: "video/webm",
    m4v: "video/x-m4v",
    avi: "video/x-msvideo",
    mkv: "video/x-matroska",
    flv: "video/x-flv",
    wmv: "video/x-ms-wmv",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    bmp: "image/bmp",
    svg: "image/svg+xml",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    flac: "audio/flac",
    aac: "audio/aac",
    pdf: "application/pdf",
    txt: "text/plain",
    csv: "text/csv",
    md: "text/markdown",
    markdown: "text/markdown",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  return map[ext];
}
