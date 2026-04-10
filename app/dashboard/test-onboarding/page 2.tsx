"use client";

import { useState } from "react";
import { ProfileOnboardingModal } from "@/components/profile-onboarding/profile-onboarding-modal";
import { OnboardingModal } from "@/components/onboarding/onboarding-modal-refactored";

export default function TestOnboardingPage() {
  const [activeFlow, setActiveFlow] = useState<
    "none" | "direct-signup" | "invited-user" | "new-project"
  >("none");

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 p-8">
      <h1 className="text-2xl font-bold text-gray-900">Onboarding Flow Tester</h1>
      <p className="text-sm text-gray-500 max-w-md text-center">
        Click a button to preview each onboarding flow.
      </p>

      <div className="flex flex-col gap-3 w-full max-w-sm">
        <button
          onClick={() => setActiveFlow("direct-signup")}
          className="px-6 py-4 rounded-xl border-2 border-gray-900 bg-gray-900 text-white text-left hover:bg-gray-800 transition-colors"
        >
          <span className="text-sm font-semibold">Flow 1: Direct Signup</span>
          <span className="block text-xs text-gray-300 mt-1">
            9 steps: name/pfp, timezone/availability, then project setup (name, usage, team, tools, platforms, formats, payment)
          </span>
        </button>

        <button
          onClick={() => setActiveFlow("invited-user")}
          className="px-6 py-4 rounded-xl border-2 border-[#E4E7EB] bg-white text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-semibold text-gray-900">Flow 2: Invited User</span>
          <span className="block text-xs text-gray-500 mt-1">
            3 steps: name/pfp, timezone/availability, bank details — then accept invite
          </span>
        </button>

        <button
          onClick={() => setActiveFlow("new-project")}
          className="px-6 py-4 rounded-xl border-2 border-[#E4E7EB] bg-white text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm font-semibold text-gray-900">Flow 3: Create New Project</span>
          <span className="block text-xs text-gray-500 mt-1">
            For existing users adding another project (1 step: project name only)
          </span>
        </button>
      </div>

      {activeFlow === "direct-signup" && (
        <ProfileOnboardingModal
          open={true}
          onComplete={(projectId) => {
            setActiveFlow("none");
            alert(`Direct signup completed! Project ID: ${projectId}`);
          }}
          isInvitedUser={false}
        />
      )}

      {activeFlow === "invited-user" && (
        <ProfileOnboardingModal
          open={true}
          onComplete={() => {
            setActiveFlow("none");
            alert("Invited user onboarding completed! Next: redirect to accept invite.");
          }}
          isInvitedUser={true}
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
    </div>
  );
}
