/**
 * Decode a data URL to a Blob with an explicit MIME type (avoids fetch(dataUrl) quirks in Safari/Firefox).
 */
export function dataUrlToBlob(dataUrl: string, mimeType = "image/png"): Blob {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) {
    throw new Error("Invalid data URL");
  }
  const header = dataUrl.slice(0, comma);
  const data = dataUrl.slice(comma + 1);
  const isBase64 = /;base64/i.test(header);
  if (isBase64) {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(data)], { type: mimeType });
}

/**
 * Decode PNG data URL, draw to canvas, and re-encode as PNG. Improves compatibility with
 * desktop apps (e.g. OneNote) that ignore raw Blobs from the async clipboard API.
 */
export function dataUrlToPlainPngBlob(dataUrl: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w === 0 || h === 0) {
        reject(new Error("Invalid image dimensions"));
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No canvas context"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error("canvas.toBlob failed"));
        },
        "image/png",
        1,
      );
    };
    img.onerror = () => reject(new Error("Failed to load image for clipboard"));
    img.src = dataUrl;
  });
}

export function htmlClipboardBlobForPngDataUrl(dataUrl: string): Blob {
  const safeSrc = dataUrl.replace(/"/g, "&quot;");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><img src="${safeSrc}" alt="Analytics" /></body></html>`;
  return new Blob([html], { type: "text/html" });
}

/**
 * Copy a PNG data URL to the system clipboard (await after capture is done).
 * Prefer `clipboardWritePngBlobPromise` from a click handler when capture is async.
 */
export async function writePngDataUrlToClipboard(dataUrl: string): Promise<void> {
  const blob = dataUrlToBlob(dataUrl, "image/png");
  if (blob.size === 0) {
    throw new Error("Empty image data");
  }
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Clipboard API not available");
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      "image/png": blob,
    }),
  ]);
}

/** Call from the same synchronous turn as a user gesture; `blobPromise` may resolve later. */
export function clipboardWritePngBlobPromise(blobPromise: Promise<Blob>): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    return Promise.reject(new Error("Clipboard API not available"));
  }
  return navigator.clipboard.write([
    new ClipboardItem({
      "image/png": blobPromise,
    }),
  ]);
}

/**
 * Same gesture timing as `clipboardWritePngBlobPromise`, but also writes `text/html` with an
 * embedded data-URL image. Desktop OneNote and some Office apps paste the HTML path reliably
 * even when they ignore `image/png` alone from Chromium.
 */
export function clipboardWritePngAndHtmlPromise(
  pngBlobPromise: Promise<Blob>,
  htmlBlobPromise: Promise<Blob>,
): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    return Promise.reject(new Error("Clipboard API not available"));
  }
  try {
    return navigator.clipboard.write([
      new ClipboardItem({
        "image/png": pngBlobPromise,
        "text/html": htmlBlobPromise,
      }),
    ]);
  } catch {
    return navigator.clipboard.write([
      new ClipboardItem({
        "image/png": pngBlobPromise,
      }),
    ]);
  }
}
