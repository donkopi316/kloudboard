/**
 * Browser-side multipart upload with parallel chunk transfers and progress.
 *
 * Files >= MULTIPART_THRESHOLD are split into parts and uploaded concurrently
 * (up to MAX_CONCURRENT connections) to pre-signed B2/S3 part URLs. This
 * yields much higher throughput than a single PUT because multiple TCP
 * connections bypass per-connection congestion-window limits.
 */

export const MULTIPART_THRESHOLD = 50 * 1024 * 1024; // 50 MB

const MAX_CONCURRENT = 6;

export interface PartDescriptor {
  partNumber: number;
  uploadUrl: string;
}

export function getPartSize(fileSize: number): number {
  const MIN_PART_SIZE = 10 * 1024 * 1024; // 10 MB
  const TARGET_PART_COUNT = 100;
  return Math.max(MIN_PART_SIZE, Math.ceil(fileSize / TARGET_PART_COUNT));
}

/**
 * Upload all parts of a file in parallel and resolve when every part succeeds.
 * The server uses ListParts to collect ETags at completion time, so the client
 * does not need to capture them.
 */
export function multipartUploadWithProgress(
  parts: PartDescriptor[],
  file: File,
  partSize: number,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const total = file.size;
    const partProgress: number[] = new Array(parts.length).fill(0);
    let completedCount = 0;
    let rejected = false;
    let nextIdx = 0;
    const activeXhrs: XMLHttpRequest[] = [];

    const onAbort = () => {
      rejected = true;
      for (const xhr of activeXhrs) xhr.abort();
      activeXhrs.length = 0;
      reject(new DOMException("Aborted", "AbortError"));
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    const cleanup = () => {
      if (signal) signal.removeEventListener("abort", onAbort);
    };

    function reportProgress() {
      const loaded = partProgress.reduce((sum, p) => sum + p, 0);
      onProgress(Math.min(loaded, total), total);
    }

    function removeXhr(xhr: XMLHttpRequest) {
      const idx = activeXhrs.indexOf(xhr);
      if (idx !== -1) activeXhrs.splice(idx, 1);
    }

    function startNext() {
      if (rejected || nextIdx >= parts.length) return;

      const idx = nextIdx++;
      const part = parts[idx];
      const start = idx * partSize;
      const end = Math.min(start + partSize, file.size);
      const blob = file.slice(start, end);

      const xhr = new XMLHttpRequest();
      activeXhrs.push(xhr);
      xhr.open("PUT", part.uploadUrl);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          partProgress[idx] = event.loaded;
          reportProgress();
        }
      };

      xhr.onload = () => {
        removeXhr(xhr);
        if (rejected) return;

        if (xhr.status >= 200 && xhr.status < 300) {
          partProgress[idx] = end - start;
          reportProgress();
          completedCount++;

          if (completedCount === parts.length) {
            cleanup();
            resolve();
          } else {
            startNext();
          }
        } else {
          rejected = true;
          cleanup();
          for (const x of activeXhrs) x.abort();
          activeXhrs.length = 0;
          reject(new Error(`Part ${part.partNumber} failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => {
        removeXhr(xhr);
        if (rejected) return;
        rejected = true;
        cleanup();
        for (const x of activeXhrs) x.abort();
        activeXhrs.length = 0;
        reject(
          new Error(`Part ${part.partNumber} failed (network error)`),
        );
      };

      xhr.onabort = () => {
        removeXhr(xhr);
      };

      xhr.send(blob);
    }

    const initialBatch = Math.min(MAX_CONCURRENT, parts.length);
    for (let i = 0; i < initialBatch; i++) {
      startNext();
    }
  });
}
