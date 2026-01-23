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
import { setAccessToken } from "@/lib/utils/token";

export function AuthForm() {
  const searchParams = useSearchParams();
  const mode = searchParams?.get("mode");
  const [isSignUp, setIsSignUp] = useState(mode === "signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const isSubmittingRef = useRef(false);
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
  }, [mode]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmittingRef.current || loading) {
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);

    try {
      if (isSignUp) {
        const { data: signUpData, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/login`,
          },
        });

        if (error) throw error;

        if (signUpData?.user && !signUpData?.session) {
          toast({
            title: "Check your email",
            description:
              "We sent you a confirmation link to complete your signup. Please check your inbox.",
          });
        } else if (signUpData?.session) {
          toast({
            title: "Success",
            description: "Account created successfully! Redirecting...",
          });
          setTimeout(() => {
            router.push("/dashboard");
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

        let verifySession = null;
        let retries = 5;
        while (retries > 0) {
          const {
            data: { session },
            error: verifyError,
          } = await supabase.auth.getSession();

          if (session?.access_token === accessToken) {
            verifySession = session;
            break;
          }

          if (retries > 1) {
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
          retries--;
        }

        if (!verifySession || verifySession.access_token !== accessToken) {
          console.error("Session verification failed after retries");
          throw new Error(
            "Session verification failed - session not properly set",
          );
        }

        setAccessToken(accessToken);

        toast({
          title: "Success",
          description: "You've been successfully signed in!",
        });

        await new Promise((resolve) => setTimeout(resolve, 500));
        router.push("/dashboard");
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
              const { data: signUpData, error: signUpError } =
                await supabase.auth.signUp({
                  email,
                  password,
                  options: {
                    emailRedirectTo: `${window.location.origin}/auth/callback?next=/login`,
                  },
                });

              if (signUpError) throw signUpError;

              if (signUpData?.user && !signUpData?.session) {
                toast({
                  title: "Check your email",
                  description:
                    "We sent you a confirmation link to complete your signup. Please check your inbox.",
                });
                return;
              } else if (signUpData?.session) {
                toast({
                  title: "Success",
                  description: "Account created successfully! Redirecting...",
                });
                setTimeout(() => {
                  router.push("/dashboard");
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
              router.push("/dashboard");
              return;
            }
          } catch (retryError) {
            error = retryError;
          }
        } else {
          return;
        }
      }

      console.error("Auth error details:", error);

      let errorMessage = "Failed to sign in. Please check your credentials.";

      if (error.response) {
        if (error.response.status === 401) {
          errorMessage =
            error.response.data?.message ||
            error.response.data?.error ||
            "Invalid email or password. Please check your credentials.";
        } else if (error.response.status === 400) {
          errorMessage =
            error.response.data?.message ||
            error.response.data?.error ||
            "Invalid request. Please check your input.";
        } else if (error.response.status === 503) {
          errorMessage =
            error.response.data?.message ||
            "Unable to connect to the authentication service. Please check your internet connection and try again.";
        } else if (error.response.data?.message) {
          errorMessage = error.response.data.message;
        } else if (error.response.data?.error) {
          errorMessage = error.response.data.error;
        }
      } else if (error.request) {
        errorMessage =
          "Unable to connect to the server. Please check your internet connection.";
      } else if (error.message) {
        errorMessage = error.message;
      }

      toast({
        title: "Authentication Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        setAccessToken(session.access_token);
        // router.push("/dashboard");
      }

      if (error) throw error;
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      setLoading(false);
    }
  };

  return (
    <div className="w-full relative">
      <h1 className="text-2xl font-semibold text-foreground mb-8">
        {isSignUp ? "Create your account" : "Log in"}
      </h1>

      <div className="space-y-6">
        <div className="space-y-2.5">
          <Button
            type="button"
            variant="outline"
            className="w-full h-10 text-sm font-medium border-gray-300 text-gray-900 hover:bg-gray-50 hover:border-gray-400"
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            <svg
              className="mr-2 h-4 w-4"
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
            Continue with Google
          </Button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span
              className="w-full border-t"
              style={{ borderColor: "#65758b", borderTopWidth: 1 }}
            />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2" style={{ color: "#65758b" }}>
              OR
            </span>
          </div>
        </div>

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-sm font-medium text-foreground"
            >
              Email
            </label>
            <Input
              id="email"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={`h-9 text-sm focus-visible:ring-0 ${
                email
                  ? "bg-blue-50 border-blue-300 text-blue-700 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                  : "focus-visible:bg-blue-50 focus-visible:border-blue-600"
              }`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-foreground"
            >
              Password
            </label>
            <Input
              id="password"
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className={`h-9 text-sm focus-visible:ring-0 ${
                password
                  ? "bg-blue-50 border-blue-300 text-gray-900 focus-visible:bg-blue-50 focus-visible:border-blue-600"
                  : "focus-visible:bg-blue-50 focus-visible:border-blue-600"
              }`}
            />
          </div>

          <Button
            type="submit"
            className="w-full h-9 text-sm font-medium bg-[#2463eb] text-white hover:bg-[#4a7cf5] active:bg-[#1d4ed8]"
            disabled={loading}
          >
            {loading ? "Loading..." : "Continue"}
          </Button>
        </form>

        <p
          className="text-center text-sm text-muted-foreground"
          style={{ color: "#65759c" }}
        >
          {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
          <Link
            href={isSignUp ? "/login" : "/login?mode=signup"}
            className="underline"
          >
            {isSignUp ? "Log in" : "Create your account"}
          </Link>
        </p>
      </div>
    </div>
  );
}
