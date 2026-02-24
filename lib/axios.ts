import axios from "axios";
import {
  getAccessToken,
  setAccessToken,
  removeAccessToken,
  getUserIdFromToken,
} from "./utils/token";
import { createClient } from "@/lib/supabase/client";

const pendingRequests = new Map<string, boolean>();

const generateRequestKey = (config: any) => {
  return `${config.method}-${config.url}-${JSON.stringify(config.data || {})}`;
};

export const clearPendingRequests = () => {
  pendingRequests.clear();
};

const backendBaseUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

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

    let token: string | null = getAccessToken();

    // Sync with Supabase session so we use a valid/refreshed token (avoids logout on refresh after expiry)
    if (!token) {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (session?.access_token && !error) {
          token = session.access_token;
          setAccessToken(token);
        }
      } catch (error) {
        console.warn(
          "[Axios tokenCall] Failed to get session from Supabase:",
          error,
        );
      }
    } else {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (session?.access_token && !error && session.access_token !== token) {
          const currentUserId = getUserIdFromToken(token);
          const sessionUserId = getUserIdFromToken(session.access_token);
          // Only overwrite with Supabase session when it's the same user (e.g. token refresh)
          if (currentUserId && sessionUserId && currentUserId === sessionUserId) {
            token = session.access_token;
            setAccessToken(token);
          } else if (sessionUserId && currentUserId && sessionUserId !== currentUserId) {
            // Stale Supabase session for a different user — clear it to prevent wrong-account login
            void supabase.auth.signOut();
          }
        }
      } catch (_) { }
    }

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
            error.config._retry = true;
            error.config.headers.Authorization = `Bearer ${data.session.access_token}`;
            return tokenCall.request(error.config);
          }
        }
      } catch (refreshErr) {
        console.warn("[Axios tokenCall] Session refresh failed:", refreshErr);
      }
    }

    if (isUnauthorizedOrBadRequest) {
      removeAccessToken();
    }
    return Promise.reject(error);
  },
);

normalCall.interceptors.request.use(
  async (req) => {
    const url = req.url || "";
    const isAuthEndpoint =
      url.includes("/auth/signin") || url.includes("/auth/signup");
    const isBetaStatus = url.includes("/beta/status");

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

    if (isBetaStatus) {
      if (req.headers) {
        delete req.headers.Authorization;
        delete req.headers.authorization;
      }
      return req;
    }

    let token: string | null = null;

    token = getAccessToken();

    if (!token) {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (session?.access_token && !error) {
          token = session.access_token;
          setAccessToken(token);
        }
      } catch (error) {
        console.warn(
          "[Axios] Failed to get session from Supabase, using localStorage token:",
          error,
        );
      }
    } else {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (session?.access_token && !error && session.access_token !== token) {
          const currentUserId = getUserIdFromToken(token);
          const sessionUserId = getUserIdFromToken(session.access_token);
          if (currentUserId && sessionUserId && currentUserId === sessionUserId) {
            token = session.access_token;
            setAccessToken(token);
          } else if (sessionUserId && currentUserId && sessionUserId !== currentUserId) {
            void supabase.auth.signOut();
          }
        }
      } catch (error) { }
    }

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

    if (error.config?.url?.includes("/beta/status")) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401) {
      if (error.config?.url?.includes("/notifications/preferences")) {
        return Promise.reject(error);
      }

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