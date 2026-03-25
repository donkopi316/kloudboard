"use client";

import { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw, Calendar, AlertCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow, format } from "date-fns";

interface UpcomingPayout {
  memberId: string;
  userId: string;
  userName: string | null;
  userEmail: string;
  userAvatar?: string | null;
  nextPayout: {
    date: string;
    periodStart: string;
    periodEnd: string;
  };
  estimatedAmount: number;
  isProrated: boolean;
  frequency: string;
}

interface UpcomingPayoutsProps {
  projectId: string;
  onGenerateClick?: () => void;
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

export function UpcomingPayouts({
  projectId,
  onGenerateClick,
}: UpcomingPayoutsProps) {
  const [upcoming, setUpcoming] = useState<UpcomingPayout[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadUpcoming();
  }, [projectId]);

  async function loadUpcoming() {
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
        setUpcoming([]);
        setLoading(false);
        return;
      }

      if (response.ok) {
        const data = await response.json();
        setUpcoming(data.upcoming || []);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.error || "Failed to load upcoming payouts");
      }
    } catch (err) {
      console.error("Error loading upcoming payouts:", err);
      setUpcoming([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    try {
      setGenerating(true);

      const baseUrl =
        process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `${baseUrl}/projects/${projectId}/economy/generate-recurring`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );

      if (response.ok) {
        const data = await response.json();
        if (data.generated > 0) {
          onGenerateClick?.();
        }
        await loadUpcoming();
      }
    } catch (err) {
      console.error("Error generating payouts:", err);
    } finally {
      setGenerating(false);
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

  const totalEstimated = upcoming.reduce(
    (sum, p) => sum + p.estimatedAmount,
    0,
  );
  const hasDuePayouts = upcoming.some(
    (p) => new Date(p.nextPayout.date) <= new Date(),
  );

  return (
    <div className="space-y-4">
      {}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-medium" style={{ color: "#657591" }}>
            Upcoming Recurring Payouts
          </h2>
          {upcoming.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              {upcoming.length} payout{upcoming.length !== 1 ? "s" : ""} in the
              next 30 days
            </p>
          )}
        </div>

        {hasDuePayouts && (
          <Button size="sm" onClick={handleGenerate} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-2" />
                Generate Due
              </>
            )}
          </Button>
        )}
      </div>

      {}
      {upcoming.length > 0 && (
        <div className="flex items-center gap-6 py-3 px-4 rounded-lg bg-gray-50">
          <div>
            <p className="text-xs text-muted-foreground">Estimated Total</p>
            <p className="text-lg font-semibold">
              {formatCurrency(totalEstimated)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Next Payout</p>
            <p className="text-sm font-medium">
              {upcoming[0] &&
                format(new Date(upcoming[0].nextPayout.date), "MMM d")}
            </p>
          </div>
        </div>
      )}

      {}
      {upcoming.length === 0 ? (
        <div className="text-center py-6">
          <Calendar
            className="h-8 w-8 mx-auto mb-2"
            style={{ color: "#8a7d8b" }}
          />
          <p className="text-sm" style={{ color: "#8a7d8b" }}>
            No upcoming recurring payouts
          </p>
          <p className="text-xs mt-1" style={{ color: "#8a7d8b" }}>
            Configure recurring rates in Payout Settings
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {upcoming.map((payout) => {
            const payoutDate = new Date(payout.nextPayout.date);
            const isDue = payoutDate <= new Date();

            return (
              <div
                key={payout.memberId}
                className={`flex items-center justify-between py-3 px-4 rounded-lg border transition-colors ${
                  isDue ? "border-primary/30 bg-primary/5" : "border-gray-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-8 w-8">
                    {payout.userAvatar && (
                      <AvatarImage src={payout.userAvatar} />
                    )}
                    <AvatarFallback className="text-xs bg-primary/10 text-primary">
                      {getInitials(payout.userEmail)}
                    </AvatarFallback>
                  </Avatar>

                  <div>
                    <p className="text-sm font-medium">
                      {payout.userName || payout.userEmail}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {getFrequencyLabel(payout.frequency)}
                      {payout.isProrated && (
                        <span className="ml-1 text-amber-600">(prorated)</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-sm font-medium">
                    {formatCurrency(payout.estimatedAmount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isDue ? (
                      <Badge
                        variant="secondary"
                        className="text-xs px-1.5 py-0"
                      >
                        Due now
                      </Badge>
                    ) : (
                      formatDistanceToNow(payoutDate, { addSuffix: true })
                    )}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
