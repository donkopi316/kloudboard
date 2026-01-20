import {
  MemberPayoutConfig,
  GeneratedPayoutLine,
  GeneratePayoutInput,
  PayoutGenerationLogRow,
  NextPayoutInfo,
} from './types';
import {
  isPayoutDue,
  calculateProration,
  getPayoutPeriod,
} from './wage-calculator';

export function generatePayoutLine(input: GeneratePayoutInput): GeneratedPayoutLine {
  const {
    projectId,
    userId,
    userEmail,
    userName,
    config,
    periodStart,
    periodEnd,
    memberJoinedAt,
  } = input;

  let finalAmount = config.amount;
  let isProrated = false;
  let prorationFactor: number | undefined;
  let daysWorked: number | undefined;
  let daysInPeriod: number | undefined;

  if (memberJoinedAt) {
    const proration = calculateProration(config.amount, memberJoinedAt, periodStart, periodEnd);
    finalAmount = proration.proratedAmount;
    isProrated = proration.isProrated;
    prorationFactor = proration.prorationFactor;
    daysWorked = proration.daysWorked;
    daysInPeriod = proration.daysInPeriod;
  }

  const now = new Date().toISOString();

  return {
    project_id: projectId,
    video_id: null,
    contributor_id: null,
    freelancer_user_id: userId,
    video_title: null,
    freelancer_email: userEmail,
    freelancer_name: userName,
    amount: finalAmount,
    currency: config.currency,
    rate_source: 'profile',
    payment_profile_id: null,
    status: 'pending_approval',
    needs_rate: false,
    created_at: now,
    completed_at: null,
    metadata: {
      payout_type: 'recurring',
      period_start: periodStart.toISOString(),
      period_end: periodEnd.toISOString(),
      frequency: config.frequency!,
      base_amount: config.amount,
      is_prorated: isProrated,
      proration_factor: prorationFactor,
      days_worked: daysWorked,
      days_in_period: daysInPeriod,
    },
  };
}

export function createGenerationLog(
  projectId: string,
  memberId: string,
  userId: string,
  periodStart: Date,
  periodEnd: Date,
  baseAmount: number,
  finalAmount: number,
  wasProrated: boolean,
  prorationFactor: number | null,
  status: 'success' | 'failed' | 'skipped',
  payoutLineId: string | null,
  errorMessage: string | null = null
): Omit<PayoutGenerationLogRow, 'id'> {
  return {
    project_id: projectId,
    member_id: memberId,
    user_id: userId,
    payout_line_id: payoutLineId,
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    base_amount: baseAmount,
    final_amount: finalAmount,
    was_prorated: wasProrated,
    proration_factor: prorationFactor,
    status,
    error_message: errorMessage,
    generated_at: new Date().toISOString(),
  };
}

export interface ProcessRecurringResult {
  processed: number;
  generated: number;
  skipped: number;
  failed: number;
  payoutLines: GeneratedPayoutLine[];
  logs: Omit<PayoutGenerationLogRow, 'id'>[];
  errors: Array<{ memberId: string; error: string }>;
}

export function processRecurringConfigs(
  configs: Array<MemberPayoutConfig & { userEmail: string; userName: string | null }>,
  checkDate: Date = new Date()
): ProcessRecurringResult {
  const result: ProcessRecurringResult = {
    processed: 0,
    generated: 0,
    skipped: 0,
    failed: 0,
    payoutLines: [],
    logs: [],
    errors: [],
  };

  for (const config of configs) {
    result.processed++;

    if (config.payoutType !== 'recurring' || !config.frequency) {
      result.skipped++;
      continue;
    }

    if (config.amount <= 0) {
      result.skipped++;
      continue;
    }

    try {
      const dueResult = isPayoutDue(config, checkDate);

      if (!dueResult.isDue || !dueResult.nextPayout) {
        result.skipped++;
        continue;
      }

      const { periodStart, periodEnd } = dueResult.nextPayout;
      const memberJoinedAt = config.memberJoinedAt ? new Date(config.memberJoinedAt) : undefined;

      const payoutLine = generatePayoutLine({
        projectId: config.projectId,
        memberId: config.memberId,
        userId: config.userId,
        userEmail: config.userEmail,
        userName: config.userName,
        config,
        periodStart,
        periodEnd,
        memberJoinedAt,
      });

      if (payoutLine.amount <= 0) {
        result.skipped++;
        result.logs.push(
          createGenerationLog(
            config.projectId,
            config.memberId,
            config.userId,
            periodStart,
            periodEnd,
            config.amount,
            0,
            true,
            0,
            'skipped',
            null,
            'Prorated amount is 0 (member joined after period end)'
          )
        );
        continue;
      }

      result.payoutLines.push(payoutLine);
      result.generated++;

      result.logs.push(
        createGenerationLog(
          config.projectId,
          config.memberId,
          config.userId,
          periodStart,
          periodEnd,
          config.amount,
          payoutLine.amount,
          payoutLine.metadata.is_prorated,
          payoutLine.metadata.proration_factor || null,
          'success',
          null 
        )
      );
    } catch (error) {
      result.failed++;
      result.errors.push({
        memberId: config.memberId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      const period = getPayoutPeriod(checkDate, config.frequency, config.customDays || undefined);
      result.logs.push(
        createGenerationLog(
          config.projectId,
          config.memberId,
          config.userId,
          period.start,
          period.end,
          config.amount,
          0,
          false,
          null,
          'failed',
          null,
          error instanceof Error ? error.message : 'Unknown error'
        )
      );
    }
  }

  return result;
}

export function getUpcomingPayoutsSummary(
  configs: Array<MemberPayoutConfig & { userEmail: string; userName: string | null }>,
  lookAheadDays: number = 30
): Array<{
  memberId: string;
  userId: string;
  userName: string | null;
  userEmail: string;
  nextPayout: NextPayoutInfo;
  estimatedAmount: number;
  isProrated: boolean;
  frequency: string;
}> {
  const now = new Date();
  const cutoff = new Date(now.getTime() + lookAheadDays * 24 * 60 * 60 * 1000);
  const results: Array<{
    memberId: string;
    userId: string;
    userName: string | null;
    userEmail: string;
    nextPayout: NextPayoutInfo;
    estimatedAmount: number;
    isProrated: boolean;
    frequency: string;
  }> = [];

  for (const config of configs) {
    if (config.payoutType !== 'recurring' || !config.frequency) continue;

    const dueResult = isPayoutDue(config, now);
    if (!dueResult.nextPayout) continue;

    if (dueResult.nextPayout.date <= cutoff) {
      const memberJoined = config.memberJoinedAt ? new Date(config.memberJoinedAt) : undefined;
      let estimatedAmount = config.amount;
      let isProrated = false;

      if (memberJoined) {
        const proration = calculateProration(
          config.amount,
          memberJoined,
          dueResult.nextPayout.periodStart,
          dueResult.nextPayout.periodEnd
        );
        estimatedAmount = proration.proratedAmount;
        isProrated = proration.isProrated;
      }

      results.push({
        memberId: config.memberId,
        userId: config.userId,
        userName: config.userName,
        userEmail: config.userEmail,
        nextPayout: dueResult.nextPayout,
        estimatedAmount,
        isProrated,
        frequency: config.frequency,
      });
    }
  }

  return results.sort((a, b) => a.nextPayout.date.getTime() - b.nextPayout.date.getTime());
}
