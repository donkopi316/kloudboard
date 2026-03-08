"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState } from "react";
import nextDynamic from "next/dynamic";

import { apiFetch, getBackendUrl } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, XCircle, Mail, Clock, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";

const FreelancerOnboardingModal = nextDynamic(
  () =>
    import("@/components/onboarding/freelancer/freelancer-onboarding-modal").then((m) => ({
      default: m.FreelancerOnboardingModal,
    })),
  { ssr: false, loading: () => <div className="min-h-[400px] flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div> }
);

interface PageProps {
  params: Promise<{ token: string }>;
}

interface FreelancerStatus {
  needsOnboarding: boolean;
  steps: { name: boolean; avatar: boolean; bankDetails: boolean };
  invitationToken?: string;
}

const DEFAULT_FREELANCER_STATUS: FreelancerStatus = {
  needsOnboarding: true,
  steps: { name: false, avatar: false, bankDetails: false },
};

export default function InvitationPage({ params }: PageProps) {
  const [token, setToken] = useState<string>("");
  const [invitation, setInvitation] = useState<{
    projectName?: string | null;
    role?: string | null;
    roleTier?: string | null;
    status?: string;
    expiresAt?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [status, setStatus] = useState<"pending" | "accepted" | "declined" | "error">("pending");
  const [errorMessage, setErrorMessage] = useState("");
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [freelancerStatus, setFreelancerStatus] = useState<FreelancerStatus | null>(null);
  const [acceptCooldownRemaining, setAcceptCooldownRemaining] = useState(0);
  const [autoAcceptFreelancer, setAutoAcceptFreelancer] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const auth = useAuth();
  const acceptTriggeredFromCardRef = useRef(false);
  const onboardingJustCompletedRef = useRef(false);

  // When returning from Dots bank flow we redirect to /invite/[token]?step=3 — open modal at step 3
  const returnStep = searchParams.get("step");
  const initialOnboardingStep = returnStep === "3" ? 3 : undefined;
  const returnFromBank = searchParams.get("return_from_bank") === "1";

  // Drop ?step=3 from URL after applying it so a refresh doesn't force step 3 again
  useEffect(() => {
    if (returnStep === "3" && token) {
      router.replace(`/invite/${token}`, { scroll: false });
    }
  }, [returnStep, token, router]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const resolvedParams = await params;
      const inviteToken = resolvedParams.token;
      setToken(inviteToken);

      const inv = await loadInvitation(inviteToken);
      if (cancelled) return;

      const user = auth?.user;
      const justSignedUp = localStorage.getItem("justSignedUp") === "true";
      if (justSignedUp && user) localStorage.removeItem("justSignedUp");

      if (!inv || inv.status !== "pending") return;

      // After Dots bank flow we redirect with ?return_from_bank=1 — accept and show "Invitation Accepted!" instead of modal
      if (returnFromBank && user) {
        try {
          const response = await apiFetch(`/api/invitations/${inviteToken}/accept`, { method: "POST" });
          const data = await response.json().catch(() => ({}));
          if (cancelled) return;
          if (response.ok) {
            setStatus("accepted");
            if (data.project?.id) localStorage.setItem("selectedProjectId", data.project.id);
            router.replace(`/invite/${inviteToken}`, { scroll: false });
            setTimeout(() => router.push("/dashboard"), 2000);
          } else {
            setStatus("error");
            setErrorMessage(data.error || data.message || "Failed to accept invitation");
          }
        } catch {
          if (!cancelled) setStatus("error");
        }
        return;
      }

      const isFreelancer = inv.roleTier === "freelancer";
      if (user && isFreelancer) {
        apiFetch(`/api/onboarding/freelancer-status?token=${encodeURIComponent(inviteToken)}`)
          .then((res) => res.json().catch(() => ({})))
          .then((data) => {
            if (cancelled) return;
            if (data?.needsOnboarding !== undefined) setFreelancerStatus(data);
            if (data && !data.needsOnboarding && justSignedUp) {
              setAutoAcceptFreelancer(true);
            }
          })
          .catch(() => {
            if (!cancelled) setFreelancerStatus(null);
          });
      }

      if (user && justSignedUp && !isFreelancer) {
        setTimeout(() => handleAccept(), 500);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [params, auth?.user, returnFromBank]);

  // 5-second cooldown for freelancer invites before Accept can be pressed
  useEffect(() => {
    if (!invitation || invitation.roleTier !== "freelancer") return;
    setAcceptCooldownRemaining(5);
    const t = setInterval(() => {
      setAcceptCooldownRemaining((n) => (n <= 1 ? 0 : n - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [invitation]);

  // Auto-accept for just-signed-up freelancers who don't need onboarding
  useEffect(() => {
    if (!autoAcceptFreelancer) return;
    setAutoAcceptFreelancer(false);
    handleAccept();
  }, [autoAcceptFreelancer]);

  // Preload freelancer onboarding modal when invite is for freelancer so it opens fast after Accept
  useEffect(() => {
    if (invitation?.roleTier === "freelancer") {
      import("@/components/onboarding/freelancer/freelancer-onboarding-modal");
    }
  }, [invitation?.roleTier]);

  async function loadInvitation(inviteToken: string): Promise<typeof invitation> {
    try {
      const base = getBackendUrl();
      const url = `${base}/api/invitations/by-token/${encodeURIComponent(inviteToken)}`;
      const response = await fetch(url, { method: "GET", headers: { "Content-Type": "application/json" } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus("error");
        setErrorMessage(data.error || data.message || "Failed to load invitation");
        setInvitation(null);
        setLoading(false);
        return null;
      }
      setInvitation(data);
      setLoading(false);
      return data;
    } catch (error) {
      console.error("Error loading invitation:", error);
      setStatus("error");
      setErrorMessage("Failed to load invitation");
      setInvitation(null);
      setLoading(false);
      return null;
    }
  }

  /** Accept invitation when user is on the invite card (may open onboarding for freelancers). */
  async function handleAccept() {
    acceptTriggeredFromCardRef.current = true;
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

    if (invitation?.roleTier === "freelancer" && freelancerStatus?.needsOnboarding !== false) {
      setShowOnboarding(true);
      return;
    }

    await performAccept();
  }

  /** Accept invitation (API call + success state + redirect). Used from card or after onboarding. */
  async function performAccept() {
    setAccepting(true);
    try {
      const response = await apiFetch(`/api/invitations/${token}/accept`, {
        method: "POST",
      });

      let data: any;
      try {
        data = await response.json();
      } catch {
        throw new Error("Invalid response from server");
      }

      if (response.ok) {
        if (!data || typeof data !== "object" || !data.project?.id) {
          setStatus("error");
          setErrorMessage("Invitation was accepted but the server returned an unexpected response. Please go to the dashboard.");
          toast({
            title: "Warning",
            description: "Invitation accepted but received unexpected data",
            variant: "destructive",
          });
          return;
        }

        setStatus("accepted");
        setShowOnboarding(false);
        toast({
          title: "Invitation accepted",
          description: "You've been added to the project team",
        });

        if (data.project?.id) {
          localStorage.setItem("selectedProjectId", data.project.id);
        }
        // Prevent dashboard from showing "Create New Project" modal when we just joined via invite
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem("joinedProjectViaInvite", "1");
        }
        setTimeout(() => {
          router.push("/dashboard");
        }, 2000);
      } else {
        setStatus("error");
        setErrorMessage(data?.error || "Failed to accept invitation");
        toast({
          title: "Error",
          description: data?.error || "Failed to accept invitation",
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

  /** Called when user clicks "Join project" in the onboarding modal. Accepts then shows "Invitation Accepted!" screen. */
  async function handleAcceptFromOnboarding() {
    await performAccept();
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

  const showInviteCard = !(showOnboarding && invitation?.roleTier === "freelancer");

  return (
    <div className="flex items-center justify-center min-h-screen p-4">
      {showOnboarding && invitation?.roleTier === "freelancer" && (
        <FreelancerOnboardingModal
          open={showOnboarding}
          token={token}
          projectName={invitation?.projectName}
          initialStatus={freelancerStatus ?? DEFAULT_FREELANCER_STATUS}
          initialStep={initialOnboardingStep}
          onComplete={() => {
            onboardingJustCompletedRef.current = true;
            setShowOnboarding(false);
          }}
          onAcceptInvitation={handleAcceptFromOnboarding}
        />
      )}
      {showInviteCard && (
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
              <Mail className="h-6 w-6 text-blue-600" />
            </div>
            <CardTitle>You've Been Invited!</CardTitle>
            <CardDescription>
              {invitation?.projectName
                ? `You've been invited to join "${invitation.projectName}"`
                : "You've been invited to join a project team"}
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
            {invitation?.roleTier === "freelancer" && (
              <p className="text-sm font-medium text-red-600 text-center">
                Please wait {acceptCooldownRemaining > 0 ? `${acceptCooldownRemaining} second${acceptCooldownRemaining === 1 ? "" : "s"} ` : ""}before pressing the Accept Invitation button.
              </p>
            )}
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
              variant="dark"
              className="flex-1"
              onClick={handleAccept}
              disabled={accepting || declining || acceptCooldownRemaining > 0}
            >
              {accepting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Accepting...
                </>
              ) : acceptCooldownRemaining > 0 ? (
                `Accept Invitation (${acceptCooldownRemaining}s)`
              ) : (
                "Accept Invitation"
              )}
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
