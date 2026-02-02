"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarClock, Users, TrendingUp } from "lucide-react";

interface RecurringCost {
  id: string;
  member_id: string;
  member_name: string;
  member_email: string;
  member_avatar?: string;
  type: 'recurring' | 'per_item' | 'per_hour';
  amount: number;
  frequency?: 'weekly' | 'biweekly' | 'monthly';
  monthly_cost: number;
  next_payment_date?: string;
}

interface UpcomingCostsCardProps {
  projectId: string;
}

export function UpcomingCostsCard({ projectId }: UpcomingCostsCardProps) {
  const [loading, setLoading] = useState(true);
  const [costs, setCosts] = useState<RecurringCost[]>([]);
  const [summary, setSummary] = useState({
    total_monthly_recurring: 0,
    recurring_count: 0,
    per_item_count: 0,
    per_hour_count: 0,
  });

  useEffect(() => {
    async function fetchCosts() {
      try {
        const res = await apiFetch(`/api/projects/${projectId}/economy/recurring-costs`);
        if (res.ok) {
          const data = await res.json();
          setCosts(data.costs || []);
          setSummary(data.summary || {
            total_monthly_recurring: 0,
            recurring_count: 0,
            per_item_count: 0,
            per_hour_count: 0,
          });
        }
      } catch (error) {
        console.error("Error fetching recurring costs:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchCosts();
  }, [projectId]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getFrequencyLabel = (freq?: string) => {
    switch (freq) {
      case 'weekly': return '/week';
      case 'biweekly': return '/2 weeks';
      case 'monthly': return '/month';
      default: return '';
    }
  };

  const getInitials = (name: string, email: string) => {
    if (name && name !== 'Unknown') {
      return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    }
    return email[0]?.toUpperCase() || '?';
  };

  if (loading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-60" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-12 w-full mb-4" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const recurringCosts = costs.filter(c => c.type === 'recurring');

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-4 w-4" />
          Scheduled Payouts
        </CardTitle>
        <CardDescription>
          Recurring wages and scheduled payments
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        { }
        <div className="p-4 rounded-lg bg-muted/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Est. Monthly Cost</p>
              <p className="text-2xl font-bold">{formatCurrency(summary.total_monthly_recurring)}</p>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              <p>{summary.recurring_count} recurring</p>
              {summary.per_item_count > 0 && <p>{summary.per_item_count} per-project</p>}
              {summary.per_hour_count > 0 && <p>{summary.per_hour_count} hourly</p>}
            </div>
          </div>
        </div>

        { }
        {recurringCosts.length === 0 ? (
          <div className="text-center py-4 text-muted-foreground text-sm">
            <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No recurring wages configured</p>
          </div>
        ) : (
          <div className="space-y-2">
            {recurringCosts.slice(0, 5).map((cost) => (
              <div
                key={cost.id}
                className="flex items-center justify-between p-2 rounded-lg hover:bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-8 w-8">
                    {cost.member_avatar && <AvatarImage src={cost.member_avatar} />}
                    <AvatarFallback className="text-xs">
                      {getInitials(cost.member_name, cost.member_email)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium">{cost.member_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCurrency(cost.amount)}{getFrequencyLabel(cost.frequency)}
                    </p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">
                  {formatCurrency(cost.monthly_cost)}/mo
                </Badge>
              </div>
            ))}
            {recurringCosts.length > 5 && (
              <p className="text-xs text-muted-foreground text-center pt-2">
                +{recurringCosts.length - 5} more
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
