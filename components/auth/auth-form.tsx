"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { authCall, clearPendingRequests } from "@/lib/axios";
import axios from "axios";
import MailChecker from "mailchecker";
import {
  setAccessToken,
  getAccessToken,
  clearAccessToken,
} from "@/lib/utils/token";
import posthog from "posthog-js";

export function AuthForm() {
  const searchParams = useSearchParams();
  const mode = searchParams?.get("mode");
  const [isSignUp, setIsSignUp] = useState(mode === "signup");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingAction, setLoadingAction] = useState<"google" | "email" | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const isSubmittingRef = useRef(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  const ensureBackendUrl = () => {
    if (!backendUrl) {
      throw new Error(
        "Backend URL is not configured. Please set NEXT_PUBLIC_BACKEND_URL.",
      );
    }
  };

  useEffect(() => {
    setIsSignUp(mode === "signup");
    setShowPassword(false);
    setPassword("");
  }, [mode]);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    if (!MailChecker.isValid(email)) {
      setEmailError("Please use a valid, non-disposable email address.");
      return;
    }
    setEmailError("");
    if (!showPassword) {
      // Before showing password field, check if email already exists (signup) or doesn't exist (login)
      try {
        const res = await authCall.post("/auth/check-email", { email: email.trim().toLowerCase() });
        const exists = res.data?.exists;
        if (isSignUp && exists) {
          setEmailError("An account with this email already exists. Please log in instead.");
          return;
        }
        if (!isSignUp && !exists) {
          setEmailError("No account found with this email. Please sign up first.");
          return;
        }
      } catch {
        // Don't block the flow if the check fails
      }
      setShowPassword(true);
      setTimeout(() => passwordInputRef.current?.focus(), 50);
      return;
    }
    if (isSignUp) {
      const err = validatePassword(password);
      if (err) {
        setPasswordError(err);
        return;
      }
    }
    setPasswordError("");
    handleEmailAuth();
  };

  function validatePassword(pw: string): string | null {
    if (pw.length < 8) return "At least 8 characters.";
    if (!/[A-Z]/.test(pw)) return "Include at least one uppercase letter.";
    if (!/[a-z]/.test(pw)) return "Include at least one lowercase letter.";
    if (!/[0-9]/.test(pw)) return "Include at least one number.";
    return null;
  }

  const getSignupRedirectPath = () => {
    try {
      const pendingToken = localStorage.getItem("pendingInvitation");
      if (pendingToken) return `/invite/${pendingToken}`;
    } catch {}
    // Support redirect query param (e.g. from /share/review links)
    try {
      const params = new URLSearchParams(window.location.search);
      const redirect = params.get("redirect");
      if (redirect?.startsWith("/")) return redirect;
    } catch {}
    return "/dashboard";
  };

  const handleEmailAuth = async () => {
    if (isSubmittingRef.current || loadingAction) {
      return;
    }

    isSubmittingRef.current = true;
    setLoadingAction("email");

    try {
      if (isSignUp) {
        const redirectPath = getSignupRedirectPath();
        const { data: signUpData, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${redirectPath}`,
          },
        });

        if (error) throw error;

        if (signUpData?.user && !signUpData?.session) {
          localStorage.setItem("justSignedUp", "true");
          // Track referral for FirstPromoter
          if (typeof window !== "undefined" && (window as any).fpr) {
            (window as any).fpr("referral", { email });
          }
          posthog.capture("user_signed_up", { method: "email", email_confirmed: false });
          toast({
            title: "Check your email",
            description:
              "We sent you a confirmation link to complete your signup. Please check your inbox.",
          });
        } else if (signUpData?.session) {
          localStorage.setItem("justSignedUp", "true");
          // Track referral for FirstPromoter
          if (typeof window !== "undefined" && (window as any).fpr) {
            (window as any).fpr("referral", { email });
          }
          posthog.identify(signUpData.session.user.id, { email });
          posthog.capture("user_signed_up", { method: "email", email_confirmed: true });
          toast({
            title: "Success",
            description: "Account created successfully! Redirecting...",
          });
          setTimeout(() => {
            router.push(redirectPath);
          }, 1000);
        }
      } else {
        ensureBackendUrl();
        const { data } = await authCall.post("/auth/signin", {
          email,
          password,
        });
        const accessToken = data.data.session?.access_token;
        const refreshToken = data.data.session?.refresh_token;

        if (!accessToken) {
          throw new Error("No access token received from server");
        }

        const { error: setSessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken || "",
        });

        if (setSessionError) {
          console.error("Error setting Supabase session:", setSessionError);
          throw new Error(
            "Failed to establish session: " + setSessionError.message,
          );
        }

        const expectedUserId = data.data.session?.user?.id;
        let verifySession = null;
        const backoffDelays = [100, 200, 400, 800, 1600];
        for (let i = 0; i < backoffDelays.length; i++) {
          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (
            session?.access_token === accessToken &&
            (!expectedUserId || session?.user?.id === expectedUserId)
          ) {
            verifySession = session;
            break;
          }

          if (i < backoffDelays.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, backoffDelays[i]));
          }
        }

        if (!verifySession || verifySession.access_token !== accessToken) {
          console.error("Session verification failed after retries");
          throw new Error(
            "Session verification failed - session not properly set",
          );
        }

        setAccessToken(accessToken);

        posthog.identify(expectedUserId || email, { email });
        posthog.capture("user_signed_in", { method: "email" });

        toast({
          title: "Success",
          description: "You've been successfully signed in!",
        });

        await new Promise((resolve) => setTimeout(resolve, 500));
        router.push(getSignupRedirectPath());
      }
    } catch (error: any) {
      if (
        axios.isCancel(error) ||
        (error.name === "CanceledError" &&
          error.message === "Duplicate request")
      ) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) {
          clearPendingRequests();
          await new Promise((resolve) => setTimeout(resolve, 100));
          try {
            if (isSignUp) {
              const retryRedirectPath = getSignupRedirectPath();
              const { data: signUpData, error: signUpError } =
                await supabase.auth.signUp({
                  email,
                  password,
                  options: {
                    emailRedirectTo: `${window.location.origin}/auth/callback?next=${retryRedirectPath}`,
                  },
                });

              if (signUpError) throw signUpError;

              if (signUpData?.user && !signUpData?.session) {
                localStorage.setItem("justSignedUp", "true");
                if (typeof window !== "undefined" && (window as any).fpr) {
                  (window as any).fpr("referral", { email });
                }
                toast({
                  title: "Check your email",
                  description:
                    "We sent you a confirmation link to complete your signup. Please check your inbox.",
                });
                return;
              } else if (signUpData?.session) {
                localStorage.setItem("justSignedUp", "true");
                if (typeof window !== "undefined" && (window as any).fpr) {
                  (window as any).fpr("referral", { email });
                }
                toast({
                  title: "Success",
                  description: "Account created successfully! Redirecting...",
                });
                setTimeout(() => {
                  router.push(retryRedirectPath);
                }, 1000);
                return;
              }
            } else {
              ensureBackendUrl();
              const { data } = await authCall.post("/auth/signin", {
                email,
                password,
              });
              const accessToken = data.data.session?.access_token;
              const refreshToken = data.data.session?.refresh_token;

              if (!accessToken) {
                throw new Error("No access token received from server");
              }

              const { error: setSessionError } = await supabase.auth.setSession(
                {
                  access_token: accessToken,
                  refresh_token: refreshToken || "",
                },
              );

              if (setSessionError) {
                throw new Error(
                  "Failed to establish session: " + setSessionError.message,
                );
              }

              setAccessToken(accessToken);
              toast({
                title: "Success",
                description: "You've been successfully signed in!",
              });

              await new Promise((resolve) => setTimeout(resolve, 500));
              router.push(getSignupRedirectPath());
              return;
            }
          } catch (retryError) {
            error = retryError;
          }
        } else {
          return;
        }
      }

      const data = error.response?.data;
      const rawMessage = data?.message ?? data?.error;
      const backendMessage = Array.isArray(rawMessage)
        ? rawMessage[0]
        : typeof rawMessage === "string"
          ? rawMessage
          : null;

      let errorMessage = "Failed to sign in. Please check your credentials.";

      if (error.response) {
        if (error.response.status === 401) {
          errorMessage =
            backendMessage ||
            "Invalid email or password. Please check your credentials.";
        } else if (error.response.status === 400) {
          errorMessage =
            backendMessage || "Invalid request. Please check your input.";
        } else if (error.response.status === 503) {
          errorMessage =
            backendMessage ||
            "Unable to connect to the authentication service. Please check your internet connection and try again.";
        } else if (backendMessage) {
          errorMessage = backendMessage;
        }
      } else if (error.request) {
        errorMessage =
          "Unable to connect to the server. Please check your internet connection.";
      } else if (error.message && !error.message.includes("status code 401")) {
        errorMessage = error.message;
      }

      toast({
        title: "Authentication Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoadingAction(null);
      isSubmittingRef.current = false;
    }
  };

  const initiateGoogleOAuth = async () => {
    setLoadingAction("google");

    try {
      console.log("[auth] Signing out before Google OAuth...");
      await supabase.auth.signOut();
      const redirectPath = getSignupRedirectPath();
      const redirectTo = `${window.location.origin}/auth/callback?next=${redirectPath}`;
      console.log("[auth] Starting Google OAuth, redirectTo:", redirectTo);
      if (isSignUp) {
        localStorage.setItem("justSignedUp", "true");
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      console.log("[auth] signInWithOAuth result:", { url: data?.url, error: error?.message });
      if (error) throw error;
    } catch (error: any) {
      console.error("[auth] Google OAuth failed:", error.message);
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      setLoadingAction(null);
    }
  };

  const handleGoogleSignIn = async () => {
    const token = getAccessToken();

    if (token) {
      try {
        await supabase.auth.signOut();
        clearAccessToken();
        clearPendingRequests();
      } catch (_) { }
    }

    posthog.capture("google_sign_in_clicked", { mode: isSignUp ? "signup" : "login" });
    await initiateGoogleOAuth();
  };

  return (
    <div className="w-full relative">
      <h1 className="text-[32px] font-semibold text-foreground tracking-tight mb-10">
        {isSignUp ? "Create your account" : "Log in"}
      </h1>

      <div className="space-y-7">
        <div className="space-y-3">
          <Button
            type="button"
            className={`w-full h-12 text-[15px] font-medium rounded-xl bg-[#2463eb] text-white hover:bg-[#1d5bd6] active:bg-[#1a4fc2] transition-colors ${loadingAction && loadingAction !== "google" ? "opacity-50 pointer-events-none" : ""}`}
            onClick={handleGoogleSignIn}
            disabled={loadingAction === "google"}
          >
            <svg
              className="mr-2.5 h-[18px] w-[18px]"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="currentColor"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="currentColor"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="currentColor"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="currentColor"
              />
            </svg>
            {loadingAction === "google" ? "Loading..." : "Continue with Google"}
          </Button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-3 text-gray-400 tracking-widest">
              OR
            </span>
          </div>
        </div>

        <form onSubmit={handleContinue} className="space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="email"
              className="block text-[15px] font-medium text-foreground"
            >
              Email
            </label>
            <Input
              id="email"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError("");
              }}
              required
              className={`h-12 text-[15px] rounded-xl px-4 focus-visible:ring-0 ${emailError
                ? "border-red-400 bg-red-50 focus-visible:border-red-500 focus-visible:bg-red-50"
                : email
                  ? "bg-blue-50 border-blue-300 text-blue-700 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                  : "border-gray-200 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                }`}
            />
            {emailError && (
              <p className="text-sm text-red-500 mt-1">{emailError}</p>
            )}
          </div>

          {showPassword && (
            <div className="space-y-2">
              <label
                htmlFor="password"
                className="block text-[15px] font-medium text-foreground"
              >
                Password
              </label>
              <Input
                ref={passwordInputRef}
                id="password"
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError("");
                }}
                required
                minLength={8}
                className={`h-12 text-[15px] rounded-xl px-4 focus-visible:ring-0 ${passwordError
                  ? "border-red-400 bg-red-50 focus-visible:border-red-500 focus-visible:bg-red-50"
                  : password
                    ? "bg-blue-50 border-blue-300 text-gray-900 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                    : "border-gray-200 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                  }`}
              />
              {isSignUp && (
                <div
                  className="grid grid-cols-4 gap-1.5 overflow-hidden transition-all duration-300 ease-out"
                  style={{
                    maxHeight: password.length > 0 ? "40px" : "0px",
                    opacity: password.length > 0 ? 1 : 0,
                    marginTop: password.length > 0 ? "6px" : "0px",
                  }}
                >
                  {[
                    { test: password.length >= 8, label: "8+ chars" },
                    { test: /[A-Z]/.test(password), label: "Uppercase" },
                    { test: /[a-z]/.test(password), label: "Lowercase" },
                    { test: /[0-9]/.test(password), label: "Number" },
                  ].map(({ test, label }) => (
                    <span
                      key={label}
                      className={`text-xs transition-colors duration-200 ${test ? "text-emerald-600" : "text-gray-400"}`}
                    >
                      {test ? "✓" : "○"} {label}
                    </span>
                  ))}
                </div>
              )}
              {passwordError && (
                <p className="text-sm text-red-500 mt-1">{passwordError}</p>
              )}
            </div>
          )}

          <Button
            type="submit"
            className={`w-full h-12 text-[15px] font-medium rounded-xl bg-[#2463eb] text-white hover:bg-[#1d5bd6] active:bg-[#1a4fc2] transition-colors ${loadingAction && loadingAction !== "email" ? "opacity-50 pointer-events-none" : ""}`}
            disabled={loadingAction === "email"}
          >
            {loadingAction === "email" ? "Loading..." : "Continue"}
          </Button>
        </form>

        <p className="text-center text-[15px] text-gray-500">
          {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
          <Link
            href={isSignUp ? "/login" : "/login?mode=signup"}
            className="underline underline-offset-2 hover:text-gray-900 transition-colors"
          >
            {isSignUp ? "Log in" : "Create your account"}
          </Link>
        </p>
      </div>

    </div>
  );
}
