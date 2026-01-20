import {
  PayoutFrequency,
  ScheduleTiming,
  RecurringPayoutPeriod,
  ProrationResult,
  NextPayoutInfo,
  PayoutDueResult,
  MemberPayoutConfig,
  BonusConfig,
  BonusCalculation,
  WageCalculationResult,
} from './types';

export function getDaysInFrequency(frequency: PayoutFrequency, customDays?: number): number {
  switch (frequency) {
    case 'weekly':
      return 7;
    case 'biweekly':
      return 14;
    case 'monthly':
      return 30; 
    case 'custom':
      return customDays || 30;
    default:
      return 30;
  }
}

export function getPayoutPeriod(
  referenceDate: Date,
  frequency: PayoutFrequency,
  customDays?: number
): RecurringPayoutPeriod {
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);

  let start: Date;
  let end: Date;

  switch (frequency) {
    case 'weekly': {
      const dayOfWeek = ref.getDay();
      const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      start = new Date(ref);
      start.setDate(ref.getDate() - daysToMonday);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      break;
    }
    case 'biweekly': {
      const epoch = new Date('2024-01-01');
      const daysSinceEpoch = Math.floor((ref.getTime() - epoch.getTime()) / (1000 * 60 * 60 * 24));
      const periodNumber = Math.floor(daysSinceEpoch / 14);
      start = new Date(epoch);
      start.setDate(epoch.getDate() + periodNumber * 14);
      end = new Date(start);
      end.setDate(start.getDate() + 13);
      break;
    }
    case 'monthly': {
      start = new Date(ref.getFullYear(), ref.getMonth(), 1);
      end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
      break;
    }
    case 'custom': {
      const days = customDays || 30;
      const epoch = new Date('2024-01-01');
      const daysSinceEpoch = Math.floor((ref.getTime() - epoch.getTime()) / (1000 * 60 * 60 * 24));
      const periodNumber = Math.floor(daysSinceEpoch / days);
      start = new Date(epoch);
      start.setDate(epoch.getDate() + periodNumber * days);
      end = new Date(start);
      end.setDate(start.getDate() + days - 1);
      break;
    }
    default:
      start = new Date(ref.getFullYear(), ref.getMonth(), 1);
      end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  }

  return { start, end, frequency, customDays };
}

export function getNextPayoutDate(
  period: RecurringPayoutPeriod,
  timing: ScheduleTiming,
  customDay?: number
): Date {
  const payoutDate = new Date(period.start);

  switch (timing) {
    case 'period_start':
      return new Date(period.start);
    case 'period_end':
      return new Date(period.end);
    case 'custom_day':
      if (period.frequency === 'monthly' && customDay) {
        const day = Math.min(customDay, 28);
        payoutDate.setDate(day);
        if (payoutDate < period.start) {
          payoutDate.setMonth(payoutDate.getMonth() + 1);
        }
        return payoutDate;
      } else if (period.frequency === 'weekly' && customDay) {
        const targetDay = customDay % 7;
        const currentDay = period.start.getDay();
        const diff = targetDay - currentDay;
        payoutDate.setDate(period.start.getDate() + diff);
        return payoutDate;
      }
      return new Date(period.end);
    default:
      return new Date(period.end);
  }
}

export function isPayoutDue(
  config: MemberPayoutConfig,
  checkDate: Date = new Date()
): PayoutDueResult {
  if (config.payoutType !== 'recurring' || !config.frequency) {
    return { isDue: false, nextPayout: null };
  }

  const period = getPayoutPeriod(checkDate, config.frequency, config.customDays || undefined);
  const payoutDate = getNextPayoutDate(period, config.scheduleTiming, config.scheduleDay || undefined);

  const nextPayout: NextPayoutInfo = {
    date: payoutDate,
    periodStart: period.start,
    periodEnd: period.end,
  };

  if (config.lastGeneratedAt) {
    const lastGenerated = new Date(config.lastGeneratedAt);
    if (lastGenerated >= period.start && lastGenerated <= period.end) {
      const nextPeriod = getPayoutPeriod(
        new Date(period.end.getTime() + 24 * 60 * 60 * 1000),
        config.frequency,
        config.customDays || undefined
      );
      const nextPayoutDate = getNextPayoutDate(nextPeriod, config.scheduleTiming, config.scheduleDay || undefined);
      return {
        isDue: false,
        nextPayout: {
          date: nextPayoutDate,
          periodStart: nextPeriod.start,
          periodEnd: nextPeriod.end,
        },
      };
    }
  }

  const isDue = checkDate >= payoutDate;
  const overdueByDays = isDue ? Math.floor((checkDate.getTime() - payoutDate.getTime()) / (1000 * 60 * 60 * 24)) : undefined;

  return { isDue, nextPayout, overdueByDays };
}

export function calculateProration(
  amount: number,
  memberJoinedAt: Date,
  periodStart: Date,
  periodEnd: Date
): ProrationResult {
  const joinDate = new Date(memberJoinedAt);
  joinDate.setHours(0, 0, 0, 0);

  const start = new Date(periodStart);
  start.setHours(0, 0, 0, 0);

  const end = new Date(periodEnd);
  end.setHours(23, 59, 59, 999);

  const daysInPeriod = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

  if (joinDate <= start) {
    return {
      originalAmount: amount,
      proratedAmount: amount,
      daysInPeriod,
      daysWorked: daysInPeriod,
      prorationFactor: 1,
      isProrated: false,
    };
  }

  if (joinDate > end) {
    return {
      originalAmount: amount,
      proratedAmount: 0,
      daysInPeriod,
      daysWorked: 0,
      prorationFactor: 0,
      isProrated: true,
    };
  }

  const daysWorked = Math.ceil((end.getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const prorationFactor = daysWorked / daysInPeriod;
  const proratedAmount = Math.round(amount * prorationFactor * 100) / 100;

  return {
    originalAmount: amount,
    proratedAmount,
    daysInPeriod,
    daysWorked,
    prorationFactor: Math.round(prorationFactor * 10000) / 10000,
    isProrated: true,
  };
}

export function calculateBonuses(baseAmount: number, bonuses: BonusConfig[]): BonusCalculation[] {
  return bonuses.map((config) => {
    let calculatedAmount: number;
    
    if (config.type === 'flat') {
      calculatedAmount = config.amount;
    } else {
      calculatedAmount = Math.round(baseAmount * (config.amount / 100) * 100) / 100;
    }

    return { config, calculatedAmount };
  });
}

export function calculateWage(
  config: MemberPayoutConfig,
  periodStart: Date,
  periodEnd: Date,
  memberJoinedAt?: Date,
  bonuses: BonusConfig[] = []
): WageCalculationResult {
  const baseAmount = config.amount;
  
  let proration: ProrationResult | null = null;
  let effectiveAmount = baseAmount;
  
  if (memberJoinedAt) {
    proration = calculateProration(baseAmount, memberJoinedAt, periodStart, periodEnd);
    effectiveAmount = proration.proratedAmount;
  }

  const bonusCalculations = calculateBonuses(baseAmount, bonuses);
  const totalBonuses = bonusCalculations.reduce((sum, b) => sum + b.calculatedAmount, 0);

  const grossAmount = effectiveAmount + totalBonuses;
  
  const netAmount = grossAmount;

  return {
    baseAmount,
    proration,
    bonuses: bonusCalculations,
    grossAmount,
    netAmount,
    currency: config.currency,
    periodStart,
    periodEnd,
    metadata: {
      payoutType: config.payoutType,
      frequency: config.frequency,
    },
  };
}

export function formatCurrency(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount);
}

export function getFrequencyLabel(frequency: PayoutFrequency, customDays?: number): string {
  switch (frequency) {
    case 'weekly':
      return 'Weekly';
    case 'biweekly':
      return 'Bi-weekly';
    case 'monthly':
      return 'Monthly';
    case 'custom':
      return `Every ${customDays || 30} days`;
    default:
      return frequency;
  }
}

export function getScheduleTimingLabel(timing: ScheduleTiming, customDay?: number): string {
  switch (timing) {
    case 'period_start':
      return 'Start of period';
    case 'period_end':
      return 'End of period';
    case 'custom_day':
      return customDay ? `Day ${customDay}` : 'Custom day';
    default:
      return timing;
  }
}

export function getUpcomingPayouts(
  configs: MemberPayoutConfig[],
  lookAheadDays: number = 30
): Array<{ config: MemberPayoutConfig; nextPayout: NextPayoutInfo; estimatedAmount: number }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() + lookAheadDays * 24 * 60 * 60 * 1000);
  const results: Array<{ config: MemberPayoutConfig; nextPayout: NextPayoutInfo; estimatedAmount: number }> = [];

  for (const config of configs) {
    if (config.payoutType !== 'recurring' || !config.frequency) continue;

    const dueResult = isPayoutDue(config, now);
    if (!dueResult.nextPayout) continue;

    if (dueResult.nextPayout.date <= cutoff) {
      const memberJoined = config.memberJoinedAt ? new Date(config.memberJoinedAt) : undefined;
      const proration = memberJoined 
        ? calculateProration(config.amount, memberJoined, dueResult.nextPayout.periodStart, dueResult.nextPayout.periodEnd)
        : null;

      results.push({
        config,
        nextPayout: dueResult.nextPayout,
        estimatedAmount: proration?.proratedAmount ?? config.amount,
      });
    }
  }

  return results.sort((a, b) => a.nextPayout.date.getTime() - b.nextPayout.date.getTime());
}
