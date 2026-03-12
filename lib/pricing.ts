
export const IS_BETA = true;

export const PLAN_LIMITS = {
  free: {
    seats: 5,
    projects: 3,
    storageGB: 10,
    aiTokens: 1_000,
  },
  pro: {
    seats: Infinity,
    projects: Infinity,
    storageGBPerSeat: 50,
    aiTokensPerSeat: 10_000,
  },
} as const;

export const PRICING = {
  FREE_MEMBERS: IS_BETA ? Infinity : PLAN_LIMITS.free.seats,

  MEMBER_MONTHLY: 20,
  GUEST_MONTHLY: 0,

  MEMBER_ANNUAL: 180,
  GUEST_ANNUAL: 0,
} as const;


export function calculateBilling(
  memberCount: number,
  planType: 'monthly' | 'annual' = 'monthly'
): {
  memberCount: number;
  billableMembers: number;
  isWithinFreeTier: boolean;
  exceedsMemberLimit: boolean;
  memberPrice: number;
  totalMonthly: number;
  totalAnnual: number;
} {
  const exceedsMemberLimit = memberCount > PRICING.FREE_MEMBERS;
  const isWithinFreeTier = !exceedsMemberLimit;

  const billableMembers = exceedsMemberLimit ? memberCount : 0;

  const memberMonthlyTotal = billableMembers * PRICING.MEMBER_MONTHLY;
  const memberAnnualTotal = billableMembers * PRICING.MEMBER_ANNUAL;

  return {
    memberCount,
    billableMembers,
    isWithinFreeTier,
    exceedsMemberLimit,
    memberPrice: planType === 'annual' ? PRICING.MEMBER_ANNUAL : PRICING.MEMBER_MONTHLY,
    totalMonthly: memberMonthlyTotal,
    totalAnnual: memberAnnualTotal,
  };
}


export function getBillingSummary(
  memberCount: number,
  planType: 'monthly' | 'annual' = 'monthly'
): string {
  const billing = calculateBilling(memberCount, planType);

  if (billing.isWithinFreeTier) {
    return 'Free tier - No charge';
  }

  const total = planType === 'annual' ? billing.totalAnnual : billing.totalMonthly;
  const period = planType === 'annual' ? '/year' : '/month';

  return `${billing.memberCount} members × $${billing.memberPrice} = $${total}${period}`;
}
