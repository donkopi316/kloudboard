"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState } from "react";
import nextDynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";

import { apiFetch, getBackendUrl } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { Skeleton } from "@/components/ui/skeleton";

const FreelancerOnboardingModal = nextDynamic(
  () =>
    import("@/components/onboarding/freelancer/freelancer-onboarding-modal").then((m) => ({
      default: m.FreelancerOnboardingModal,
    })),
  { ssr: false, loading: () => <div className="min-h-[400px] flex items-center justify-center"><Skeleton className="h-[400px] w-full max-w-md rounded-xl" /></div> }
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
  const [memberStatus, setFreelancerStatus] = useState<FreelancerStatus | null>(null);
  const [autoAcceptMember, setAutoAcceptFreelancer] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const auth = useAuth();
  const queryClient = useQueryClient();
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
            try {
              sessionStorage.setItem("joinedProjectViaInvite", "1");
            } catch {
              // ignore
            }
            const uid = auth?.user?.id;
            if (uid) {
              void queryClient.invalidateQueries({ queryKey: ["projects", uid] });
            } else {
              void queryClient.invalidateQueries({ queryKey: ["projects"] });
            }
            if (inv.roleTier !== "guest") {
              try { localStorage.setItem("showDiscordHighlight", "true"); } catch { }
            }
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

      const isMember = inv.roleTier === "member";
      if (user && isMember) {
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

      if (user && justSignedUp && !isMember) {
        setTimeout(() => handleAccept(), 500);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [params, auth?.user, returnFromBank, queryClient, router]);

  // Auto-accept for just-signed-up freelancers who don't need onboarding
  useEffect(() => {
    if (!autoAcceptMember) return;
    setAutoAcceptFreelancer(false);
    handleAccept();
  }, [autoAcceptMember]);

  // Preload freelancer onboarding modal when invite is for freelancer so it opens fast after Accept
  useEffect(() => {
    if (invitation?.roleTier === "member") {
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

    if (invitation?.roleTier === "member" && memberStatus?.needsOnboarding !== false && !showOnboarding) {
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
        try {
          sessionStorage.setItem("joinedProjectViaInvite", "1");
        } catch {
          // ignore
        }
        const uid = auth?.user?.id;
        if (uid) {
          void queryClient.invalidateQueries({ queryKey: ["projects", uid] });
        } else {
          void queryClient.invalidateQueries({ queryKey: ["projects"] });
        }
        if (invitation?.roleTier !== "guest") {
          try { localStorage.setItem("showDiscordHighlight", "true"); } catch { }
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

  const pageBg = <div className="fixed inset-0 bg-[#f8f8f8] -z-10" />;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        {pageBg}
        <Skeleton className="h-[400px] w-full max-w-md rounded-2xl" />
      </div>
    );
  }

  if (status === "accepted") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        {pageBg}
        <div className="bg-white rounded-2xl shadow-sm border border-[#E4E7EB] px-10 py-12 max-w-md w-full text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
            <CheckCircle className="h-6 w-6 text-green-600" />
          </div>
          <h1 className="text-xl font-semibold text-gray-900">You&apos;re in!</h1>
          <p className="text-sm text-gray-500 mt-1.5">
            You&apos;ve joined {invitation?.projectName ? `"${invitation.projectName}"` : "the project"}. Redirecting...
          </p>
        </div>
      </div>
    );
  }

  if (status === "declined") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        {pageBg}
        <div className="bg-white rounded-2xl shadow-sm border border-[#E4E7EB] px-10 py-12 max-w-md w-full text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
            <XCircle className="h-6 w-6 text-gray-500" />
          </div>
          <h1 className="text-xl font-semibold text-gray-900">Invitation Declined</h1>
          <p className="text-sm text-gray-500 mt-1.5">Redirecting...</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        {pageBg}
        <div className="bg-white rounded-2xl shadow-sm border border-[#E4E7EB] px-10 py-12 max-w-md w-full text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <XCircle className="h-6 w-6 text-red-600" />
          </div>
          <h1 className="text-xl font-semibold text-gray-900">Something went wrong</h1>
          <p className="text-sm text-gray-500 mt-1.5">{errorMessage}</p>
          <Link href="/dashboard">
            <Button variant="dark" className="mt-6 rounded-xl">Go to Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  const showInviteCard = !(showOnboarding && invitation?.roleTier === "member");

  return (
    <div className="flex items-center justify-center min-h-screen p-4">
      {pageBg}
      {showOnboarding && invitation?.roleTier === "member" && (
        <FreelancerOnboardingModal
          open={showOnboarding}
          token={token}
          projectName={invitation?.projectName}
          initialStatus={memberStatus ?? DEFAULT_FREELANCER_STATUS}
          initialStep={initialOnboardingStep}
          onComplete={() => {
            onboardingJustCompletedRef.current = true;
            setFreelancerStatus((prev) => prev ? { ...prev, needsOnboarding: false } : prev);
            setShowOnboarding(false);
          }}
          onAcceptInvitation={handleAcceptFromOnboarding}
        />
      )}
      {showInviteCard && (
        <div className="bg-white rounded-2xl shadow-sm border border-[#E4E7EB] px-10 py-12 max-w-md w-full">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">
              Join {invitation?.projectName ? `"${invitation.projectName}"` : "a project"}
            </h1>
            <p className="text-sm text-gray-500 mt-1.5">
              You've been invited as <span className="font-medium text-gray-700">{invitation?.role || "a team member"}</span>
            </p>
          </div>

          {!auth?.user ? (
            <div className="text-center mb-6">
              <p className="text-sm text-gray-500 mb-4">Sign in or create an account to get started</p>
              <Button
                variant="dark"
                className="w-full h-11 text-[15px] font-medium rounded-xl"
                onClick={handleAccept}
              >
                Continue
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <Button
                variant="dark"
                className="w-full h-11 text-[15px] font-medium rounded-xl"
                onClick={handleAccept}
                disabled={accepting || declining}
              >
                {accepting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Joining...
                  </>
                ) : (
                  "Accept & Join"
                )}
              </Button>
              <Button
                variant="ghost"
                className="w-full h-11 text-[15px] font-medium rounded-xl text-red-600 hover:text-red-700 hover:bg-red-50"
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
            </div>
          )}

          <p className="text-xs text-gray-400 text-center mt-6">
            This invitation expires in 7 days
          </p>
        </div>
      )}
    </div>
  );
}
