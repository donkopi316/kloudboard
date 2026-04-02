const VIDEO_MIME = /^video\//i;

/** Time (seconds) to seek for a representative non-black poster frame. */
export function posterTimeSeconds(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(0.1, Math.max(0, duration * 0.01));
}

/**
 * Extracts a single JPEG frame from a local video file by seeking to a small
 * non-zero timestamp (avoids black intros at t=0).
 */
export function captureVideoPosterJpeg(file: File): Promise<Blob> {
  if (!VIDEO_MIME.test(file.type || "")) {
    return Promise.reject(new Error("Not a video file"));
  }
  if (typeof document === "undefined") {
    return Promise.reject(new Error("No DOM"));
  }

  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    let settled = false;
    let drawStarted = false;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
    };

    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Video poster timeout"));
    }, 45_000);

    const fail = (e?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();
      reject(e instanceof Error ? e : new Error("Video poster failed"));
    };

    function drawAndResolve() {
      if (settled || drawStarted) return;
      drawStarted = true;
      try {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (!w || !h) {
          fail(new Error("No video dimensions"));
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          fail(new Error("No canvas context"));
          return;
        }
        ctx.drawImage(video, 0, 0);
        canvas.toBlob(
          (blob) => {
            if (settled) return;
            if (blob) {
              settled = true;
              clearTimeout(timeout);
              cleanup();
              resolve(blob);
            } else {
              fail(new Error("toBlob failed"));
            }
          },
          "image/jpeg",
          0.82,
        );
      } catch (e) {
        fail(e);
      }
    }

    video.onerror = () => fail(new Error("Video load error"));

    video.onloadedmetadata = () => {
      const dur = video.duration;
      if (!Number.isFinite(dur) || dur <= 0) {
        fail(new Error("Invalid duration"));
        return;
      }
      const target = posterTimeSeconds(dur);
      if (Math.abs(video.currentTime - target) < 0.02) {
        drawAndResolve();
        return;
      }
      video.currentTime = target;
    };

    video.onseeked = () => {
      drawAndResolve();
    };
  });
}
