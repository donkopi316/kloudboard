"use client";

import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Loader2 } from "lucide-react";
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
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Billing</h1>
        <p className="text-sm text-gray-500 mt-1">Subscription and usage</p>
      </div>

      {IS_BETA && (
        <div className="flex items-center gap-3 py-3 px-4 bg-green-50 border border-green-100 rounded-lg">
          <div className="h-2 w-2 bg-green-500 rounded-full" />
          <p className="text-sm text-green-800">
            <span className="font-medium">Beta Access</span> — Everything free, no credit card needed
          </p>
        </div>
      )}

      <div className="grid grid-cols-3 gap-px bg-gray-200 rounded-lg overflow-hidden border border-gray-200">
        <div className="bg-white p-5">
          <p className="text-2xl font-semibold text-gray-900">{teamMembers.length}</p>
          <p className="text-sm text-gray-500 mt-1">Team Members</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-2xl font-semibold text-gray-900">{freelancers.length}</p>
          <p className="text-sm text-gray-500 mt-1">Freelancers</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-2xl font-semibold text-gray-900">{guests.length}</p>
          <p className="text-sm text-gray-500 mt-1">Guests</p>
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-5">
        <div className="flex items-baseline gap-1 mb-4">
          <span className="text-2xl font-semibold text-gray-900">$0</span>
          <span className="text-gray-500">/month</span>
          <span className="text-xs text-gray-400 ml-2">{IS_BETA ? '(Beta)' : ''}</span>
        </div>
        <div className="space-y-2 text-sm">
          {[
            { label: 'Team members', value: IS_BETA ? 'Unlimited' : `${PRICING.FREE_TEAM_MEMBERS} included` },
            { label: 'Freelancers', value: IS_BETA ? 'Unlimited' : `${PRICING.FREE_FREELANCERS} included` },
            { label: 'Guests', value: 'Unlimited' },
          ].map(({ label, value }) => (
            <div key={label} className="flex justify-between">
              <span className="text-gray-500">{label}</span>
              <span className="text-gray-900 font-medium">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
