"use client";

import { Loader2 } from "lucide-react";
import { PRICING, IS_BETA } from "@/lib/pricing";
import { useProjectTeamFull } from "@/hooks/use-project-team";

interface BillingSectionProps {
  projectId: string;
}

export function BillingSection({ projectId }: BillingSectionProps) {
  const {
    data: members = [],
    isLoading,
  } = useProjectTeamFull(projectId);

  const teamMembers = members.filter(
    (m) => m.role_tier === "admin" && !m.is_owner
  );
  const freelancers = members.filter((m) => m.role_tier === "freelancer");
  const guests = members.filter((m) => m.role_tier === "guest");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      {IS_BETA && (
        <div className="flex items-center gap-3 py-3 px-4 bg-green-50 border border-green-100 rounded-xl mb-6">
          <div className="h-2 w-2 bg-green-500 rounded-full" />
          <p className="text-sm text-green-800">
            <span className="font-medium">Beta Access</span> — Everything free, no credit card needed
          </p>
        </div>
      )}

      {/* Current Plan */}
      <div className="py-6">
        <div className="flex gap-8">
          <div className="w-44 shrink-0 pt-0.5">
            <h3 className="text-sm font-medium text-foreground">Current Plan</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Your current subscription
            </p>
          </div>
          <div className="flex-1">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-gray-900">$0</span>
              <span className="text-muted-foreground text-sm">/month</span>
              {IS_BETA && (
                <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wide bg-green-100 text-green-700">Beta</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200" />

      {/* Usage */}
      <div className="py-6">
        <div className="flex gap-8">
          <div className="w-44 shrink-0 pt-0.5">
            <h3 className="text-sm font-medium text-foreground">Usage</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Current seat usage
            </p>
          </div>
          <div className="flex-1">
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              {[
                { label: 'Team Members', count: teamMembers.length, limit: IS_BETA ? 'Unlimited' : `${PRICING.FREE_TEAM_MEMBERS} included` },
                { label: 'Freelancers', count: freelancers.length, limit: IS_BETA ? 'Unlimited' : `${PRICING.FREE_FREELANCERS} included` },
                { label: 'Guests', count: guests.length, limit: 'Unlimited' },
              ].map(({ label, count, limit }, index) => (
                <div key={label} className={`flex items-center justify-between py-3.5 px-4 ${index < 2 ? 'border-b border-gray-100' : ''}`}>
                  <div>
                    <p className="text-sm font-medium text-gray-900">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{limit}</p>
                  </div>
                  <span className="text-lg font-semibold text-gray-900 tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
