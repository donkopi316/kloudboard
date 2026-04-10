export type PayoutLineStatus = 'pending_approval' | 'denied' | 'approved_unpaid' | 'pending_payout' | 'link_sent' | 'paid';
export type RateSource = 'profile' | 'override' | 'bonus';

export interface FreelancerPaymentProfile {
  id: string;
  project_id: string;
  user_id: string;
  default_rate_per_video: number;
  monthly_wage: number | null;
  currency: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CardContributor {
  id: string;
  video_id: string;
  user_id: string;
  user_email: string;
  user_full_name: string | null;
  role: string | null;
  created_at: string;
}

export interface PayoutLine {
  id: string;
  project_id: string;
  video_id: string | null;
  contributor_id: string | null;
  freelancer_user_id: string;
  video_title: string | null;
  freelancer_email: string;
  freelancer_name: string | null;
  amount: number;
  currency: string;
  rate_source: RateSource;
  payment_profile_id: string | null;
  status: PayoutLineStatus;
  needs_rate: boolean;
  created_at: string;
  completed_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  denied_at: string | null;
  denied_by: string | null;
  denial_reason: string | null;
  paid_at: string | null;
  paid_by: string | null;
  payout_batch_id: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
}

export interface PayoutLineWithDetails extends PayoutLine {
  video?: {
    id: string;
    title: string;
    status: string;
  };
  freelancer?: {
    id: string;
    email: string;
    full_name: string | null;
    avatar_url: string | null;
  };
  approver?: {
    id: string;
    email: string;
    full_name: string | null;
  };
  payer?: {
    id: string;
    email: string;
    full_name: string | null;
  };
}

export interface CompleteVideoRequest {
  contributors: {
    user_id: string;
    amount_override?: number;
  }[];
}

export interface CompleteVideoResponse {
  success: boolean;
  video_id: string;
  payout_lines: PayoutLine[];
  error?: string;
}

export interface ApprovePayoutRequest {
  payout_line_ids: string[];
  amount_override?: number;
}

export interface DenyPayoutRequest {
  payout_line_ids: string[];
  reason?: string;
}

export interface ExecutePayoutRequest {
  payout_line_ids: string[];
}

export interface PayoutBatchRequest {
  user_ids: string[];
  up_to_date?: string;
}

export interface EconomyOverview {
  total_cost_this_month: number;
  pending_approval_amount: number;
  approved_awaiting_payout: number;
  paid_this_month: number;
  currency: string;
}

export interface FreelancerWalletSummary {
  earned_this_month: number;
  pending_approval: number;
  approved_awaiting_payout: number;
  paid_this_month: number;
  total_lifetime_paid: number;
  currency: string;
  /** Optional: primary payout method associated with the freelancer account (e.g. bank, paypal, venmo, cashapp). */
  payout_method?: string | null;
  /** Optional: raw payout details payload from backend (shape may vary by method). */
  payout_details?: Record<string, unknown> | null;
}

export interface PayoutFilters {
  status?: PayoutLineStatus | PayoutLineStatus[];
  freelancer_user_id?: string;
  video_id?: string;
  date_from?: string;
  date_to?: string;
  needs_rate?: boolean;
}

export interface ContributorSelection {
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  default_rate: number;
  amount: number;
  role: string | null;
}

export interface EconomyPermissions {
  can_view_economy: boolean;
  can_view_wallet: boolean;
  can_approve_payouts: boolean;
  can_execute_payouts: boolean;
  can_complete_videos: boolean;
  is_owner: boolean;
}

export const VALID_STATUS_TRANSITIONS: Record<PayoutLineStatus, PayoutLineStatus[]> = {
  'pending_approval': ['approved_unpaid', 'denied'],
  'denied': [],
  'approved_unpaid': ['pending_payout', 'link_sent', 'paid'],
  'pending_payout': ['link_sent', 'paid'],
  'link_sent': ['paid'],
  'paid': [],
};

export function canTransitionStatus(from: PayoutLineStatus, to: PayoutLineStatus): boolean {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}
