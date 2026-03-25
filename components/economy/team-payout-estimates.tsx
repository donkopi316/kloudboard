"use client";

import { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AlertCircle, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface UpcomingPayout {
  memberId: string;
  userId: string;
  userName: string | null;
  userEmail: string;
  userAvatar?: string | null;
  estimatedAmount: number;
  frequency: string;
}

interface TeamPayoutEstimatesProps {
  projectId: string;
}

function getInitials(email: string): string {
  return email.substring(0, 2).toUpperCase();
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function getFrequencyLabel(frequency: string): string {
  switch (frequency) {
    case "weekly":
      return "Weekly";
    case "biweekly":
      return "Bi-weekly";
    case "monthly":
      return "Monthly";
    default:
      return frequency;
  }
}

function getMonthlyMultiplier(frequency: string): number {
  switch (frequency) {
    case "weekly":
      return 4.33;
    case "biweekly":
      return 2.17;
    case "monthly":
      return 1;
    default:
      return 1;
  }
}

interface MemberEstimate {
  userId: string;
  userName: string | null;
  userEmail: string;
  userAvatar?: string | null;
  frequency: string;
  estimatedMonthly: number;
}

export function TeamPayoutEstimates({ projectId }: TeamPayoutEstimatesProps) {
  const [estimates, setEstimates] = useState<MemberEstimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadEstimates();
  }, [projectId]);

  async function loadEstimates() {
    try {
      setLoading(true);
      setError(null);

      const baseUrl =
        process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `${baseUrl}/projects/${projectId}/economy/generate-recurring?days=30`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );

      if (response.status === 404) {
        setEstimates([]);
        setLoading(false);
        return;
      }

      if (response.ok) {
        const data = await response.json();
        const upcoming: UpcomingPayout[] = data.upcoming || [];

        // Group by member and calculate monthly estimate
        const memberMap = new Map<string, MemberEstimate>();
        upcoming.forEach((payout) => {
          const existing = memberMap.get(payout.userId);
          const monthlyAmount = payout.estimatedAmount * getMonthlyMultiplier(payout.frequency);
          if (existing) {
            existing.estimatedMonthly += monthlyAmount;
          } else {
            memberMap.set(payout.userId, {
              userId: payout.userId,
              userName: payout.userName,
              userEmail: payout.userEmail,
              userAvatar: payout.userAvatar,
              frequency: payout.frequency,
              estimatedMonthly: monthlyAmount,
            });
          }
        });

        setEstimates(Array.from(memberMap.values()).sort((a, b) => b.estimatedMonthly - a.estimatedMonthly));
      } else {
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.error || "Failed to load estimates");
      }
    } catch (err) {
      console.error("Error loading team payout estimates:", err);
      setEstimates([]);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3 py-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <AlertCircle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  if (estimates.length === 0) {
    return (
      <div className="text-center py-6">
        <Users className="h-8 w-8 mx-auto mb-2" style={{ color: "#8a7d8b" }} />
        <p className="text-sm" style={{ color: "#8a7d8b" }}>
          No team members with recurring rates
        </p>
        <p className="text-xs mt-1" style={{ color: "#8a7d8b" }}>
          Configure rates in Payout Settings to see estimates
        </p>
      </div>
    );
  }

  const totalMonthly = estimates.reduce((sum, e) => sum + e.estimatedMonthly, 0);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-medium" style={{ color: "#657591" }}>
          Estimated Monthly Payouts
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          {estimates.length} team member{estimates.length !== 1 ? "s" : ""} with recurring rates
        </p>
      </div>

      <div className="space-y-2">
        {estimates.map((member) => (
          <div
            key={member.userId}
            className="flex items-center justify-between py-3 px-4 rounded-lg border border-gray-100"
          >
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8">
                {member.userAvatar && (
                  <AvatarImage src={member.userAvatar} />
                )}
                <AvatarFallback className="text-xs bg-primary/10 text-primary">
                  {getInitials(member.userEmail)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm font-medium">
                  {member.userName || member.userEmail}
                </p>
                <p className="text-xs text-muted-foreground">
                  {getFrequencyLabel(member.frequency)}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium">
                {formatCurrency(member.estimatedMonthly)}
              </p>
              <p className="text-xs text-muted-foreground">per month</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between py-3 px-4 rounded-lg bg-gray-50">
        <p className="text-sm font-medium text-gray-600">Total Monthly Cost</p>
        <p className="text-lg font-semibold">{formatCurrency(totalMonthly)}</p>
      </div>
    </div>
  );
}
