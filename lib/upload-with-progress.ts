/**
 * PUT a File to a URL with upload progress (bytes sent).
 * The standard fetch() API does not expose upload progress; XHR does.
 */
export function putFileWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded, event.total);
      }
    };

    const detachAbort = () => {
      if (signal) signal.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      xhr.abort();
    };

    xhr.onload = () => {
      detachAbort();
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      detachAbort();
      reject(new Error("Upload failed (network error)"));
    };

    xhr.onabort = () => {
      detachAbort();
      reject(new DOMException("Aborted", "AbortError"));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.send(file);
  });
}
