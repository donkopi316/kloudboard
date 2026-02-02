"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, XCircle, Mail, Clock, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default function InvitationPage({ params }: PageProps) {
  const [token, setToken] = useState<string>("");
  const [invitation, setInvitation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [status, setStatus] = useState<"pending" | "accepted" | "declined" | "error">("pending");
  const [errorMessage, setErrorMessage] = useState("");
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const auth = useAuth();

  useEffect(() => {
    async function init() {
      const resolvedParams = await params;
      setToken(resolvedParams.token);
      
      const user = auth?.user;
      
      await loadInvitation(resolvedParams.token);
      
      if (user && localStorage.getItem("justSignedUp") === "true") {
        localStorage.removeItem("justSignedUp");
        setTimeout(() => {
          handleAccept();
        }, 500);
      }
    }
    
    init();
  }, [params, supabase, auth]);

  async function loadInvitation(inviteToken: string) {
    try {
      setLoading(false);
    } catch (error) {
      console.error("Error loading invitation:", error);
      setLoading(false);
      setStatus("error");
      setErrorMessage("Failed to load invitation");
    }
  }

  async function handleAccept() {
    const user = auth?.user;
    if (!user) {
      localStorage.setItem("pendingInvitation", token);
      
      toast({
        title: "Sign up required",
        description: "Please sign up or log in to accept this invitation",
      });
      router.push(`/login?message=Please sign up or log in to accept the invitation`);
      return;
    }

    setAccepting(true);
    try {
      const response = await apiFetch(`/api/invitations/${token}/accept`, {
        method: "POST",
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
  }

  async function handleDecline() {
    const user = auth?.user;
    if (!user) {
      router.push(`/login?redirect=/invite/${token}`);
      return;
    }

    setDeclining(true);
    try {
      const response = await apiFetch(`/api/invitations/${token}/decline`, {
        method: "POST",
      });

      if (response.ok) {
        setStatus("declined");
        toast({
          title: "Invitation declined",
          description: "You've declined the invitation",
        });
        
        setTimeout(() => {
          router.push("/dashboard");
        }, 2000);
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
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (status === "accepted") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <CardTitle>Invitation Accepted!</CardTitle>
            <CardDescription>
              You've been added to the project team. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (status === "declined") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
              <XCircle className="h-6 w-6 text-gray-600" />
            </div>
            <CardTitle>Invitation Declined</CardTitle>
            <CardDescription>
              You've declined the invitation. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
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
    <div className="flex items-center justify-center min-h-screen p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
            <Mail className="h-6 w-6 text-blue-600" />
          </div>
          <CardTitle>You've Been Invited!</CardTitle>
          <CardDescription>
            You've been invited to join a project team
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!auth?.user && (
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-center">
                Please log in or sign up to accept this invitation
              </p>
            </div>
          )}
          
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Shield className="h-4 w-4" />
              <span>This invitation grants you access to a project</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="h-4 w-4" />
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
