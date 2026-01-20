export type PayoutType = 'recurring' | 'per_item' | 'per_hour' | 'none';
export type PayoutFrequency = 'weekly' | 'biweekly' | 'monthly' | 'custom';
export type ScheduleTiming = 'period_start' | 'period_end' | 'custom_day';

export interface PayoutConfig {
  type: PayoutType;
  amount: number;
  currency: string;
  frequency?: PayoutFrequency;
  customDays?: number;
}

export interface PayoutSchedule {
  timing: ScheduleTiming;
  customDay?: number;
  timezone?: string;
}

export interface MemberPayoutConfig {
  id: string;
  projectId: string;
  memberId: string;
  userId: string;
  payoutType: PayoutType;
  amount: number;
  currency: string;
  frequency: PayoutFrequency | null;
  customDays: number | null;
  scheduleTiming: ScheduleTiming;
  scheduleDay: number | null;
  memberJoinedAt: string;
  lastGeneratedAt: string | null;
  nextPayoutAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringPayoutPeriod {
  start: Date;
  end: Date;
  frequency: PayoutFrequency;
  customDays?: number;
}

export interface ProrationResult {
  originalAmount: number;
  proratedAmount: number;
  daysInPeriod: number;
  daysWorked: number;
  prorationFactor: number;
  isProrated: boolean;
}

export interface WageCalculationResult {
  baseAmount: number;
  proration: ProrationResult | null;
  bonuses: BonusCalculation[];
  grossAmount: number;
  netAmount: number;
  currency: string;
  periodStart: Date;
  periodEnd: Date;
  metadata: Record<string, unknown>;
}

export interface BonusConfig {
  id: string;
  name: string;
  type: 'flat' | 'percentage';
  amount: number;
  condition?: string;
}

export interface BonusCalculation {
  config: BonusConfig;
  calculatedAmount: number;
}

export interface GeneratePayoutInput {
  projectId: string;
  memberId: string;
  userId: string;
  userEmail: string;
  userName: string | null;
  config: MemberPayoutConfig;
  periodStart: Date;
  periodEnd: Date;
  memberJoinedAt?: Date;
  bonuses?: BonusConfig[];
}

export interface GeneratedPayoutLine {
  project_id: string;
  video_id: null;
  contributor_id: null;
  freelancer_user_id: string;
  video_title: null;
  freelancer_email: string;
  freelancer_name: string | null;
  amount: number;
  currency: string;
  rate_source: 'profile';
  payment_profile_id: null;
  status: 'pending_approval';
  needs_rate: false;
  created_at: string;
  completed_at: null;
  metadata: {
    payout_type: 'recurring';
    period_start: string;
    period_end: string;
    frequency: PayoutFrequency;
    base_amount: number;
    is_prorated: boolean;
    proration_factor?: number;
    days_worked?: number;
    days_in_period?: number;
  };
}

export interface NextPayoutInfo {
  date: Date;
  periodStart: Date;
  periodEnd: Date;
}

export interface PayoutDueResult {
  isDue: boolean;
  nextPayout: NextPayoutInfo | null;
  overdueByDays?: number;
}

export interface MemberPayoutConfigRow {
  id: string;
  project_id: string;
  member_id: string;
  payout_type: PayoutType;
  amount: number;
  currency: string;
  frequency: PayoutFrequency | null;
  custom_days: number | null;
  schedule_timing: ScheduleTiming;
  schedule_day: number | null;
  last_generated_at: string | null;
  next_payout_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayoutGenerationLogRow {
  id: string;
  project_id: string;
  member_id: string;
  user_id: string;
  payout_line_id: string | null;
  period_start: string;
  period_end: string;
  base_amount: number;
  final_amount: number;
  was_prorated: boolean;
  proration_factor: number | null;
  status: 'success' | 'failed' | 'skipped';
  error_message: string | null;
  generated_at: string;
}

export function toMemberPayoutConfig(row: MemberPayoutConfigRow & { user_id?: string; member_joined_at?: string }): MemberPayoutConfig {
  return {
    id: row.id,
    projectId: row.project_id,
    memberId: row.member_id,
    userId: row.user_id || '',
    payoutType: row.payout_type,
    amount: row.amount,
    currency: row.currency || 'USD',
    frequency: row.frequency,
    customDays: row.custom_days,
    scheduleTiming: row.schedule_timing || 'period_end',
    scheduleDay: row.schedule_day,
    memberJoinedAt: row.member_joined_at || row.created_at,
    lastGeneratedAt: row.last_generated_at,
    nextPayoutAt: row.next_payout_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
