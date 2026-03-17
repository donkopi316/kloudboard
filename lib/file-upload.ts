export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100MB (match API)

export function isFileTooLarge(file: File, maxBytes: number = MAX_FILE_SIZE_BYTES): boolean {
  return file.size > maxBytes;
}

