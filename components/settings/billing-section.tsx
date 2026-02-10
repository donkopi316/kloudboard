"use client";

import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Loader2, CreditCard } from "lucide-react";
import { PRICING, IS_BETA } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/client";

interface BillingSectionProps {
  projectId: string;
}

interface TeamMember {
  id: string;
  user_id: string;
  email: string;
  role: string;
  user_type: string;
  role_tier: string;
  is_owner: boolean;
  joined_at: string;
}

export function BillingSection({ projectId }: BillingSectionProps) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;

      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.error("Error refreshing session:", refreshError);
        } else {
          currentSession = data.session ?? currentSession;
        }
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) {
        headers.Authorization = `Bearer ${currentSession.access_token}`;
      } else if (error) {
        console.error("Error getting session:", error);
      }
      return headers;
    } catch (error) {
      console.error("Error in getAuthHeaders:", error);
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await apiFetch(`/api/projects/${projectId}/team`, {
        headers,
        credentials: "include",
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        setMembers(data.members || []);
      } else {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("Failed to load billing data:", response.status, response.statusText, errorData);
      }
    } catch (error) {
      console.error("Error loading members:", error);
    } finally {
      setLoading(false);
    }
  }, [projectId, getAuthHeaders]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const teamMembers = members.filter(m => m.role_tier === 'admin' && !m.is_owner);
  const freelancers = members.filter(m => m.role_tier === 'freelancer');
  const guests = members.filter(m => m.role_tier === 'guest');

  if (loading) {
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
          <div className="w-44 flex-shrink-0 pt-0.5">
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
          <div className="w-44 flex-shrink-0 pt-0.5">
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
