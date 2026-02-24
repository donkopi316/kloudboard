const TOKEN_COOKIE_NAME = "kloud_at";

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(
      new RegExp("(?:^|;\\s*)" + TOKEN_COOKIE_NAME + "=([^;]*)")
    );
    const value = match ? decodeURIComponent(match[1]) : null;
    return value || null;
  } catch {
    return null;
  }
}

function setTokenCookie(token: string): void {
  if (typeof document === "undefined") return;
  try {
    const maxAge = 400 * 24 * 60 * 60; // ~400 days
    document.cookie =
      TOKEN_COOKIE_NAME +
      "=" +
      encodeURIComponent(token) +
      "; path=/; max-age=" +
      maxAge +
      "; samesite=lax";
  } catch { }
}

function clearTokenCookie(): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie =
      TOKEN_COOKIE_NAME + "=; path=/; max-age=0; samesite=lax";
  } catch { }
}

const getAccessToken = (): string | null => {
  const storage = getStorage();
  if (storage) {
    try {
      const t = storage.getItem("accessToken");
      if (t) return t;
    } catch { }
  }
  return getTokenFromCookie();
};

const setAccessToken = (token: string): void => {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem("accessToken", token);
    } catch { }
  }
  setTokenCookie(token);
};

const clearAccessToken = (): void => {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem("accessToken");
    } catch { }
  }
  clearTokenCookie();
};

const removeAccessToken = clearAccessToken;

/**
 * Decode JWT payload and return the subject (user id) without verifying signature.
 * Used only to compare "same user" for session sync; auth is validated by the backend.
 */
function getUserIdFromToken(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    if (typeof atob === "undefined") return null;
    const decoded = atob(base64);
    const parsed = JSON.parse(decoded) as { sub?: string };
    return typeof parsed.sub === "string" ? parsed.sub : null;
  } catch {
    return null;
  }
}

export { getAccessToken, setAccessToken, clearAccessToken, removeAccessToken, getUserIdFromToken };