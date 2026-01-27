"use client";

export const dynamic = "force-dynamic";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  CheckCircle,
  XCircle,
  Mail,
  Clock,
  Shield,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { getAccessToken } from "@/lib/utils/token";

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const { data: { session } } = await createClient().auth.getSession();
  const token = session?.access_token ?? getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

interface PageProps {
  params: Promise<{ token: string }>;
}

export default function InvitationPage({ params }: PageProps) {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [status, setStatus] = useState<
    "pending" | "accepted" | "declined" | "error"
  >("pending");
  const [errorMessage, setErrorMessage] = useState("");
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      const { data: { user: u } } = await supabase.auth.getUser();
      setUser(u ?? null);
      setAuthLoading(false);
    })();
  }, [supabase]);

  useEffect(() => {
    async function init() {
      const resolvedParams = await params;
      const inviteToken = resolvedParams.token;
      setToken(inviteToken);

      try {
        await loadInvitation(inviteToken);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [params]);

  async function loadInvitation(_inviteToken: string) {
    try {
    } catch (error) {
      console.error("Error loading invitation:", error);
      setStatus("error");
      setErrorMessage("Failed to load invitation");
    }
  }

  const handleAccept = useCallback(async () => {
    if (!user) {
      localStorage.setItem("pendingInvitation", token);
      toast({
        title: "Sign up required",
        description: "Please sign up or log in to accept this invitation",
      });
      router.push(
        `/login?message=Please sign up or log in to accept the invitation`
      );
      return;
    }

    setAccepting(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers.Authorization) {
        toast({
          title: "Session expired",
          description: "Please log in again to accept this invitation",
          variant: "destructive",
        });
        router.push(`/login?redirect=/invite/${token}`);
        return;
      }

      const response = await fetch(`/api/invitations/${token}/accept`, {
        method: "POST",
        credentials: "include",
        headers,
      });

      const data = await response.json();

      if (response.ok) {
        setStatus("accepted");
        toast({
          title: "Invitation accepted",
          description: "You've been added to the project team",
        });
        setTimeout(() => {
          if (data.project?.id) {
            router.push(`/project/${data.project.id}`);
          } else {
            router.push("/dashboard");
          }
        }, 2000);
      } else {
        setStatus("error");
        setErrorMessage(data.error || "Failed to accept invitation");
        toast({
          title: "Error",
          description: data.error || "Failed to accept invitation",
          variant: "destructive",
        });
      }
    } catch (error) {
      setStatus("error");
      setErrorMessage("An error occurred");
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setAccepting(false);
    }
  }, [user, token, router, toast]);

  const handleDecline = useCallback(async () => {
    if (!user) {
      router.push(`/login?redirect=/invite/${token}`);
      return;
    }

    setDeclining(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers.Authorization) {
        toast({
          title: "Session expired",
          description: "Please log in again to decline this invitation",
          variant: "destructive",
        });
        router.push(`/login?redirect=/invite/${token}`);
        return;
      }

      const response = await fetch(`/api/invitations/${token}/decline`, {
        method: "POST",
        credentials: "include",
        headers,
      });

      if (response.ok) {
        setStatus("declined");
        toast({
          title: "Invitation declined",
          description: "You've declined the invitation",
        });
        setTimeout(() => router.push("/dashboard"), 2000);
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data.error || "Failed to decline invitation",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setDeclining(false);
    }
  }, [user, token, router, toast]);

  useEffect(() => {
    if (authLoading || loading || !user || status !== "pending") return;
    if (localStorage.getItem("justSignedUp") !== "true") return;

    localStorage.removeItem("justSignedUp");
    const t = setTimeout(handleAccept, 500);
    return () => clearTimeout(t);
  }, [authLoading, loading, user, status, handleAccept]);

  if (loading || authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (status === "accepted") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <CardTitle>Invitation Accepted!</CardTitle>
            <CardDescription>
              You&apos;ve been added to the project team. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (status === "declined") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
              <XCircle className="h-6 w-6 text-gray-600" />
            </div>
            <CardTitle>Invitation Declined</CardTitle>
            <CardDescription>
              You&apos;ve declined the invitation. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
              <XCircle className="h-6 w-6 text-red-600" />
            </div>
            <CardTitle>Error</CardTitle>
            <CardDescription>{errorMessage}</CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center">
            <Link href="/dashboard">
              <Button>Go to Dashboard</Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
            <Mail className="h-6 w-6 text-blue-600" />
          </div>
          <CardTitle>You&apos;ve Been Invited!</CardTitle>
          <CardDescription>
            You&apos;ve been invited to join a project team
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!user && (
            <div className="rounded-lg bg-muted p-4 space-y-2">
              <p className="text-center text-sm">
                Please log in or sign up to accept this invitation
              </p>
              <div className="flex justify-center">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/login?redirect=/invite/${token}`}>
                    Log in
                  </Link>
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2 text-sm">
            <div className="flex gap-2 text-muted-foreground">
              <Shield className="h-4 w-4 shrink-0" />
              <span>This invitation grants you access to a project</span>
            </div>
            <div className="flex gap-2 text-muted-foreground">
              <Clock className="h-4 w-4 shrink-0" />
              <span>Invitations expire after 7 days</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={handleDecline}
            disabled={accepting || declining}
          >
            {declining ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Declining...
              </>
            ) : (
              "Decline"
            )}
          </Button>
          <Button
            className="flex-1"
            onClick={handleAccept}
            disabled={accepting || declining}
          >
            {accepting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Accepting...
              </>
            ) : (
              "Accept Invitation"
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
