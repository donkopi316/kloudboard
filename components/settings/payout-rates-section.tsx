"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Loader2, DollarSign, Calendar, Clock, Pencil } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { getDisplayName, getUserInitials } from "@/lib/utils/user";

interface PayoutRatesSectionProps {
  projectId: string;
}

interface TeamMember {
  id: string;
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
  role: string;
  user_type: string;
  is_owner: boolean;
  payout_config?: PayoutConfig;
}

interface PayoutConfig {
  id?: string;
  type: 'recurring' | 'per_item' | 'per_hour' | 'none';
  amount: number;
  currency?: string;
  frequency?: 'weekly' | 'biweekly' | 'monthly' | 'custom';
  custom_days?: number;
  schedule_timing?: 'period_start' | 'period_end' | 'custom_day';
  schedule_day?: number;
}

const PAYOUT_TYPES = [
  { value: 'none', label: 'No automatic payout', description: 'Member will not receive automatic payouts' },
  { value: 'recurring', label: 'Recurring wage', description: 'Fixed amount paid on a schedule' },
  { value: 'per_item', label: 'Per completed item', description: 'Paid for each item marked complete' },
  { value: 'per_hour', label: 'Hourly rate', description: 'Paid based on tracked hours' },
];

const FREQUENCIES = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Bi-weekly (every 2 weeks)' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom interval' },
];

const SCHEDULE_TIMINGS = [
  { value: 'period_end', label: 'End of period', description: 'Pay at the end of each pay period' },
  { value: 'period_start', label: 'Start of period', description: 'Pay at the start of each pay period' },
  { value: 'custom_day', label: 'Specific day', description: 'Pay on a specific day of the month/week' },
];

function getInitials(member: { full_name?: string | null; email?: string }): string {
  return getUserInitials(getDisplayName(member));
}

export function PayoutRatesSection({ projectId }: PayoutRatesSectionProps) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [payoutConfig, setPayoutConfig] = useState<PayoutConfig>({
    type: 'none',
    amount: 0,
    frequency: 'monthly',
    schedule_timing: 'period_end',
  });
  const { toast } = useToast();

  useEffect(() => {
    loadMembers();
  }, [projectId]);

  async function loadMembers() {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`);
      if (response.ok) {
        const data = await response.json();
        const teamMembers = (data.members || []).filter((m: TeamMember) => !m.is_owner);

        const membersWithConfigs = await Promise.all(
          teamMembers.map(async (member: TeamMember) => {
            try {
              const configRes = await apiFetch(
                `/api/projects/${projectId}/team/${member.id}/payout-config`
              );
              if (configRes.ok) {
                const configData = await configRes.json();
                return { ...member, payout_config: configData.config };
              }
            } catch (e) {
              console.error("Error loading payout config:", e);
            }
            return member;
          })
        );

        setMembers(membersWithConfigs);
      }
    } catch (error) {
      console.error("Error loading members:", error);
    } finally {
      setLoading(false);
    }
  }

  function openEditDialog(member: TeamMember) {
    setEditingMember(member);
    setPayoutConfig(member.payout_config || {
      type: 'none',
      amount: 0,
      frequency: 'monthly',
      schedule_timing: 'period_end',
    });
  }

  async function handleSaveConfig() {
    if (!editingMember) return;

    setSaving(true);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/team/${editingMember.id}/payout-config`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ config: payoutConfig }),
        }
      );

      if (response.ok) {
        toast({
          title: "Payout configuration saved",
          description: `Updated payout settings for ${editingMember.email}`,
        });
        setEditingMember(null);
        loadMembers();
      } else {
        const error = await response.json();
        toast({
          title: "Failed to save",
          description: error.error || "Please try again",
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
      setSaving(false);
    }
  }

  function getPayoutSummary(config?: PayoutConfig): string {
    if (!config || config.type === 'none') return 'No payout configured';

    const amount = `$${config.amount.toFixed(2)}`;

    switch (config.type) {
      case 'recurring':
        const freq = config.frequency === 'custom'
          ? `every ${config.custom_days} days`
          : config.frequency;
        return `${amount} ${freq}`;
      case 'per_item':
        return `${amount} per item`;
      case 'per_hour':
        return `${amount} per hour`;
      default:
        return 'No payout configured';
    }
  }

  function getPayoutIcon(type?: string) {
    switch (type) {
      case 'recurring':
        return <Calendar className="h-4 w-4" />;
      case 'per_item':
        return <DollarSign className="h-4 w-4" />;
      case 'per_hour':
        return <Clock className="h-4 w-4" />;
      default:
        return <DollarSign className="h-4 w-4" />;
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-64" />
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      { }
      <div>
        <h1 className="text-xl font-semibold text-foreground">Payout Rates</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure payment rates for each team member
        </p>
      </div>

      { }
      <div className="space-y-4">
        <h2 className="text-sm font-medium text-muted-foreground">
          Team Members ({members.length})
        </h2>

        {members.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">No team members yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Invite members to configure their payouts.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between py-3 px-4 rounded-lg border border-gray-100 hover:bg-gray-50 transition-all duration-200 cursor-pointer"
                onClick={() => openEditDialog(member)}
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={member.avatar_url || undefined} />
                    <AvatarFallback className="text-sm bg-primary/10 text-primary">
                      {getInitials(member)}
                    </AvatarFallback>
                  </Avatar>

                  <div>
                    <p className="text-sm font-medium">{getDisplayName(member)}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.full_name ? member.email : (member.user_type?.replace('_', ' ') || 'Member')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`text-sm ${member.payout_config?.type && member.payout_config.type !== 'none'
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground'
                    }`}>
                    {getPayoutSummary(member.payout_config)}
                  </span>

                  <Pencil className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      { }
      <Dialog open={!!editingMember} onOpenChange={(open) => !open && setEditingMember(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Configure Payout</DialogTitle>
            <DialogDescription>
              Set up how {editingMember?.email} gets paid
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            { }
            <div className="space-y-3">
              <Label>Payout Type</Label>
              <div className="space-y-2">
                {PAYOUT_TYPES.map((type) => (
                  <label
                    key={type.value}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${payoutConfig.type === type.value
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:bg-muted/50'
                      }`}
                  >
                    <input
                      type="radio"
                      name="payoutType"
                      value={type.value}
                      checked={payoutConfig.type === type.value}
                      onChange={(e) => setPayoutConfig({ ...payoutConfig, type: e.target.value as PayoutConfig['type'] })}
                      className="mt-1"
                    />
                    <div>
                      <p className="font-medium">{type.label}</p>
                      <p className="text-sm text-muted-foreground">{type.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            { }
            {payoutConfig.type !== 'none' && (
              <>
                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="amount">
                    Amount (USD)
                    {payoutConfig.type === 'per_hour' && ' per hour'}
                    {payoutConfig.type === 'per_item' && ' per item'}
                  </Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="amount"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={payoutConfig.amount || ''}
                      onChange={(e) => setPayoutConfig({ ...payoutConfig, amount: parseFloat(e.target.value) || 0 })}
                      className="pl-9"
                    />
                  </div>
                </div>
              </>
            )}

            { }
            {payoutConfig.type === 'recurring' && (
              <div className="space-y-2">
                <Label>Payment Frequency</Label>
                <Select
                  value={payoutConfig.frequency}
                  onValueChange={(value) => setPayoutConfig({ ...payoutConfig, frequency: value as PayoutConfig['frequency'] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FREQUENCIES.map((freq) => (
                      <SelectItem key={freq.value} value={freq.value}>
                        {freq.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            { }
            {payoutConfig.type === 'recurring' && payoutConfig.frequency === 'custom' && (
              <div className="space-y-2">
                <Label htmlFor="customDays">Pay every X days</Label>
                <Input
                  id="customDays"
                  type="number"
                  min="1"
                  placeholder="14"
                  value={payoutConfig.custom_days || ''}
                  onChange={(e) => setPayoutConfig({ ...payoutConfig, custom_days: parseInt(e.target.value) || undefined })}
                />
              </div>
            )}

            { }
            {payoutConfig.type === 'recurring' && (
              <div className="space-y-2">
                <Label>When to Generate Payout</Label>
                <Select
                  value={payoutConfig.schedule_timing || 'period_end'}
                  onValueChange={(value) => setPayoutConfig({ ...payoutConfig, schedule_timing: value as PayoutConfig['schedule_timing'] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SCHEDULE_TIMINGS.map((timing) => (
                      <SelectItem key={timing.value} value={timing.value}>
                        {timing.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {SCHEDULE_TIMINGS.find(t => t.value === payoutConfig.schedule_timing)?.description}
                </p>
              </div>
            )}

            { }
            {payoutConfig.type === 'recurring' && payoutConfig.schedule_timing === 'custom_day' && (
              <div className="space-y-2">
                <Label htmlFor="scheduleDay">
                  {payoutConfig.frequency === 'weekly' ? 'Day of Week (1-7)' : 'Day of Month (1-28)'}
                </Label>
                <Input
                  id="scheduleDay"
                  type="number"
                  min="1"
                  max={payoutConfig.frequency === 'weekly' ? 7 : 28}
                  placeholder={payoutConfig.frequency === 'weekly' ? '1' : '15'}
                  value={payoutConfig.schedule_day || ''}
                  onChange={(e) => setPayoutConfig({ ...payoutConfig, schedule_day: parseInt(e.target.value) || undefined })}
                />
                <p className="text-xs text-muted-foreground">
                  {payoutConfig.frequency === 'weekly'
                    ? '1 = Monday, 7 = Sunday'
                    : 'Payouts will be generated on this day each month'}
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingMember(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSaveConfig} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Configuration'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
