import axios from "axios";
import {
  getAccessToken,
  setAccessToken,
  removeAccessToken,
  getUserIdFromToken,
} from "./utils/token";
import { createClient } from "@/lib/supabase/client";

type SessionCache = {
  token: string | null;
  expiresAt: number | null;
  lastCheckedAt: number | null;
};

const sessionCache: SessionCache = {
  token: null,
  expiresAt: null,
  lastCheckedAt: null,
};

const pendingRequests = new Map<string, boolean>();

// Mutex: only one token refresh at a time to prevent concurrent refreshSession()
// calls from burning the refresh token.
let refreshPromise: Promise<string | null> | null = null;

const generateRequestKey = (config: any) => {
  return `${config.method}-${config.url}-${JSON.stringify(config.data || {})}`;
};

const updateSessionCacheFromSession = (session: {
  access_token?: string;
  expires_at?: number | null;
} | null) => {
  if (!session?.access_token) {
    return;
  }

  sessionCache.token = session.access_token;
  sessionCache.expiresAt =
    typeof session.expires_at === "number" ? session.expires_at : null;
  sessionCache.lastCheckedAt = Date.now();
};

const updateSessionCacheFromToken = (token: string | null) => {
  sessionCache.token = token;
  sessionCache.lastCheckedAt = Date.now();
  if (!token) {
    sessionCache.expiresAt = null;
  }
};

const clearSessionCache = () => {
  sessionCache.token = null;
  sessionCache.expiresAt = null;
  sessionCache.lastCheckedAt = null;
};

const getFreshCachedToken = () => {
  if (!sessionCache.token) {
    return null;
  }

  if (!sessionCache.expiresAt) {
    return sessionCache.token;
  }

  const nowSeconds = Date.now() / 1000;
  const remaining = sessionCache.expiresAt - nowSeconds;

  if (remaining > 120) {
    return sessionCache.token;
  }

  return null;
};

export const ensureAuthToken = async () => {
  const cachedToken = getFreshCachedToken();
  if (cachedToken) {
    if (!getAccessToken() && cachedToken) {
      setAccessToken(cachedToken);
    }
    return cachedToken;
  }

  // Dedup: if a refresh is already in-flight, wait for it instead of firing a
  // second concurrent refreshSession() call (which would burn the refresh token).
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async (): Promise<string | null> => {
    // Cache miss or near-expiry: always reconcile with Supabase. Do not return a
    // localStorage-only JWT after refresh/navigation — it is often expired and
    // causes 401 "Invalid or expired token" on the Nest API.
    try {
      const supabase = createClient();
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();

      if (session?.access_token && !error) {
        const exp = session.expires_at;
        const now = Date.now() / 1000;
        const freshEnough = typeof exp !== "number" || exp - now > 60;
        if (freshEnough) {
          setAccessToken(session.access_token);
          updateSessionCacheFromSession(session);
          return session.access_token;
        }
      }

      const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
      if (refreshed?.session?.access_token && !refreshErr) {
        setAccessToken(refreshed.session.access_token);
        updateSessionCacheFromSession(refreshed.session);
        return refreshed.session.access_token;
      }

      // Refresh failed (e.g. 400 on grant_type=refresh_token). Do not reuse a stale
      // localStorage JWT — Nest returns 401 "Invalid or expired token" for dead tokens.
      removeAccessToken();
      clearSessionCache();
      return null;
    } catch (error) {
      console.warn(
        "[Axios] Failed to get/refresh Supabase session when ensuring auth token:",
        error,
      );
      removeAccessToken();
      clearSessionCache();
      return null;
    }
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
};

export const clearPendingRequests = () => {
  pendingRequests.clear();
};

// Use relative paths so requests go through the Next.js rewrite proxy (same origin, no CORS).
// Only fall back to the full backend URL for server-side or when explicitly needed.
const backendBaseUrl =
  typeof window !== "undefined" ? "/api" : process.env.NEXT_PUBLIC_BACKEND_URL;

export const normalCall = axios.create({
  baseURL: backendBaseUrl || process.env.NEXT_PUBLIC_BASE_URL,
  timeout: 600000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const authCall = axios.create({
  baseURL: backendBaseUrl,
  timeout: 600000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const attachmentCall = axios.create({
  baseURL: process.env.NEXT_PUBLIC_BASE_URL,
  timeout: 600000,
  headers: {
    "Content-Type": "multipart/form-data",
  },
});

export const tokenCall = axios.create({
  baseURL: backendBaseUrl,
  timeout: 600000,
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
  },
});

attachmentCall.interceptors.request.use(
  async (req) => {
    const token = getAccessToken();
    if (token) {
      req.headers.Authorization = `Bearer ${token}`;
      return req;
    }
    return req;
  },
  (error) => {
    return Promise.reject(error);
  },
);

authCall.interceptors.request.use(
  async (req) => {
    if (!backendBaseUrl) {
      return Promise.reject(
        new Error("NEXT_PUBLIC_BACKEND_URL is required for auth requests"),
      );
    }

    req.baseURL = backendBaseUrl;

    const requestKey = generateRequestKey(req);
    if (pendingRequests.has(requestKey)) {
      return Promise.reject(new axios.CanceledError("Duplicate request"));
    }
    pendingRequests.set(requestKey, true);

    return req;
  },
  (error) => {
    return Promise.reject(error);
  },
);

authCall.interceptors.response.use(
  (response) => {
    const requestKey = generateRequestKey(response.config);
    pendingRequests.delete(requestKey);
    return response;
  },
  (error) => {
    if (error.config) {
      const requestKey = generateRequestKey(error.config);
      pendingRequests.delete(requestKey);
    }
    return Promise.reject(error);
  },
);

tokenCall.interceptors.request.use(
  async (req) => {
    if (!backendBaseUrl) {
      return Promise.reject(
        new Error("NEXT_PUBLIC_BACKEND_URL is required for auth requests"),
      );
    }

    let token: string | null = await ensureAuthToken();

    if (token) {
      req.headers.Authorization = `Bearer ${token}`;
    }

    if (
      req.method &&
      ["post", "put", "patch", "delete"].includes(req.method.toLowerCase())
    ) {
      const url = (req.url || "").split("?")[0];
      const skipDedup =
        url.includes("/users/profile-onboarding") ||
        url.includes("/onboarding/answers");
      if (!skipDedup) {
        const requestKey = generateRequestKey(req);
        if (pendingRequests.has(requestKey)) {
          return Promise.reject(new axios.CanceledError("Duplicate request"));
        }
        pendingRequests.set(requestKey, true);
      }
    }

    return req;
  },
  (error) => {
    return Promise.reject(error);
  },
);

tokenCall.interceptors.response.use(
  (response) => {
    const requestKey = generateRequestKey(response.config);
    pendingRequests.delete(requestKey);
    return response;
  },
  async (error) => {
    if (error.config) {
      const requestKey = generateRequestKey(error.config);
      pendingRequests.delete(requestKey);
    }

    const isGetMe = error.config?.url?.includes("/auth/get-me");
    const isUnauthorizedOrBadRequest =
      error.response?.status === 401 || error.response?.status === 400;

    if (isGetMe && isUnauthorizedOrBadRequest && !error.config._retry) {
      try {
        const currentToken = getAccessToken();
        const currentUserId = currentToken ? getUserIdFromToken(currentToken) : null;
        const supabase = createClient();
        const { data, error: refreshError } =
          await supabase.auth.refreshSession();
        if (!refreshError && data?.session?.access_token) {
          const newUserId = getUserIdFromToken(data.session.access_token);
          if (!currentUserId || currentUserId === newUserId) {
            setAccessToken(data.session.access_token);
            updateSessionCacheFromSession(data.session);
            error.config._retry = true;
            error.config.headers.Authorization = `Bearer ${data.session.access_token}`;
            return tokenCall.request(error.config);
          }
        }
      } catch (refreshErr) {
        console.warn("[Axios tokenCall] Session refresh failed:", refreshErr);
      }
    }

    // For other authorized requests (e.g. /projects), try to recover from a stale token by
    // syncing with the current Supabase session and retrying once.
    if (!isGetMe && isUnauthorizedOrBadRequest && !error.config?._retry) {
      try {
        const currentToken = getAccessToken();
        const currentUserId = currentToken ? getUserIdFromToken(currentToken) : null;
        const supabase = createClient();
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (session?.access_token && !sessionError) {
          const sessionUserId = getUserIdFromToken(session.access_token);
          const sameUser = !currentUserId || currentUserId === sessionUserId;
          if (sameUser && error.config) {
            setAccessToken(session.access_token);
            updateSessionCacheFromSession(session);
            error.config._retry = true;
            error.config.headers.Authorization = `Bearer ${session.access_token}`;
            return tokenCall.request(error.config);
          }
        }
      } catch (sessionErr) {
        console.warn("[Axios tokenCall] Failed to resync token from session:", sessionErr);
      }
    }

    if (isUnauthorizedOrBadRequest) {
      removeAccessToken();
      clearSessionCache();
    }
    return Promise.reject(error);
  },
);

normalCall.interceptors.request.use(
  async (req) => {
    const url = req.url || "";
    const isAuthEndpoint =
      url.includes("/auth/signin") || url.includes("/auth/signup");
    if (isAuthEndpoint) {
      if (!backendBaseUrl) {
        return Promise.reject(
          new Error("NEXT_PUBLIC_BACKEND_URL is required for auth requests"),
        );
      }
      req.baseURL = backendBaseUrl;
      if (req.headers) {
        delete req.headers.Authorization;
        delete req.headers.authorization;
      }
      const requestKey = generateRequestKey(req);
      if (pendingRequests.has(requestKey)) {
        return Promise.reject(new axios.CanceledError("Duplicate request"));
      }
      pendingRequests.set(requestKey, true);
      return req;
    }

    let token: string | null = null;

    token = await ensureAuthToken();

    if (token) {
      req.headers.Authorization = `Bearer ${token}`;
    } else {
      console.warn("[Axios] No token available for request:", req.url);
    }

    return req;
  },
  (error) => {
    console.error("error in request interceptor", error);
    return Promise.reject(error);
  },
);

normalCall.interceptors.response.use(
  (response) => {
    if (response.config.url?.includes("/auth/")) {
      const requestKey = generateRequestKey(response.config);
      pendingRequests.delete(requestKey);
    }
    return Promise.resolve(response);
  },
  async (error) => {
    if (error.config?.url?.includes("/auth/")) {
      const requestKey = generateRequestKey(error.config);
      pendingRequests.delete(requestKey);
    }

    if (error.response?.status === 401) {
      try {
        const currentToken = getAccessToken();
        const currentUserId = currentToken ? getUserIdFromToken(currentToken) : null;
        const supabase = createClient();
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (session?.access_token && !sessionError) {
          const sessionUserId = getUserIdFromToken(session.access_token);
          const sameUser = !currentUserId || currentUserId === sessionUserId;
          if (sameUser) {
            setAccessToken(session.access_token);
          }
          if (
            sameUser &&
            error.config &&
            error.config.method?.toLowerCase() === "get" &&
            !error.config._retry
          ) {
            error.config._retry = true;
            error.config.headers.Authorization = `Bearer ${session.access_token}`;
            return normalCall.request(error.config);
          }
        } else {
          removeAccessToken();
          // Do not redirect here — let auth context handle it so session restore can complete first
        }
      } catch (refreshError) {
        console.error("[Axios] Failed to refresh token:", refreshError);
        removeAccessToken();
        // Do not redirect here — let auth context handle it
      }
    }

    return Promise.reject(error);
  },
);