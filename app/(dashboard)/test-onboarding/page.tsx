"use client";

import { useState } from "react";
import { OnboardingModal } from "@/components/onboarding/onboarding-modal-refactored";
import { ProfileOnboardingModal } from "@/components/profile-onboarding/profile-onboarding-modal";
import { useToast } from "@/hooks/use-toast";

export default function TestOnboardingPage() {
  const [activeFlow, setActiveFlow] = useState<
    "none" | "owner-signup" | "new-project" | "invited-member"
  >("none");
  const { toast } = useToast();

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 p-8">
      <h1 className="text-2xl font-bold text-gray-900">Onboarding Flow Tester</h1>
      <p className="text-sm text-gray-500 max-w-md text-center">
        Click a button to preview each onboarding flow.
      </p>

      <div className="flex flex-col gap-3 w-full max-w-sm">
        <button
          onClick={() => setActiveFlow("owner-signup")}
          className="px-6 py-4 rounded-xl border-2 border-gray-900 bg-gray-900 text-white text-left hover:bg-gray-800 transition-colors"
        >
          <span className="text-sm font-semibold">Flow 1: Owner Signup</span>
          <span className="block text-xs text-gray-300 mt-1">
            4 steps: about you, schedule, project setup, workflow
          </span>
        </button>

        <button
          onClick={() => setActiveFlow("new-project")}
          className="px-6 py-4 rounded-xl border-2 border-[#E4E7EB] bg-white text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-semibold text-gray-900">Flow 2: Create New Project</span>
          <span className="block text-xs text-gray-500 mt-1">
            For existing users adding another project (1 step: project name only)
          </span>
        </button>

        <button
          onClick={() => setActiveFlow("invited-member")}
          className="px-6 py-4 rounded-xl border-2 border-[#E4E7EB] bg-white text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-semibold text-gray-900">Flow 3: Invited Member</span>
          <span className="block text-xs text-gray-500 mt-1">
            3 steps: profile, availability, bank details (preview without API calls)
          </span>
        </button>

        <button
          onClick={() => {
            toast({
              title: "Guest flow",
              description: "Guests auto-accept the invite with no onboarding UI. There's nothing to preview.",
            });
          }}
          className="px-6 py-4 rounded-xl border-2 border-[#E4E7EB] bg-white text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-semibold text-gray-900">Flow 4: Invited Guest</span>
          <span className="block text-xs text-gray-500 mt-1">
            No onboarding — auto-accepts invite immediately
          </span>
        </button>
      </div>

      {activeFlow === "owner-signup" && (
        <OnboardingModal
          open={true}
          onComplete={(projectId) => {
            setActiveFlow("none");
            alert(`Owner signup completed! Project ID: ${projectId}`);
          }}
          isFirstProject={true}
        />
      )}

      {activeFlow === "new-project" && (
        <OnboardingModal
          open={true}
          onClose={() => setActiveFlow("none")}
          onComplete={(projectId) => {
            setActiveFlow("none");
            alert(`New project created! ID: ${projectId}`);
          }}
          isFirstProject={false}
        />
      )}

      {activeFlow === "invited-member" && (
        <ProfileOnboardingModal
          open={true}
          onComplete={() => {
            setActiveFlow("none");
            alert("Invited member onboarding completed!");
          }}
          isInvitedUser={true}
        />
      )}
    </div>
  );
}
