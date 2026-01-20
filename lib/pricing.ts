
export const IS_BETA = true;

export const PRICING = {
  FREE_TEAM_MEMBERS: IS_BETA ? Infinity : 2,
  FREE_FREELANCERS: IS_BETA ? Infinity : 5,
  
  TEAM_MEMBER_MONTHLY: 20,
  FREELANCER_MONTHLY: 5,
  GUEST_MONTHLY: 0,
  
  TEAM_MEMBER_ANNUAL: 200,
  FREELANCER_ANNUAL: 50,
  GUEST_ANNUAL: 0,
} as const;


export function calculateBilling(
  adminCount: number,
  freelancerCount: number,
  planType: 'monthly' | 'annual' = 'monthly'
): {
  adminCount: number;
  freelancerCount: number;
  billableAdmins: number;
  billableFreelancers: number;
  isWithinFreeTier: boolean;
  exceedsAdminLimit: boolean;
  exceedsFreelancerLimit: boolean;
  adminPrice: number;
  freelancerPrice: number;
  totalMonthly: number;
  totalAnnual: number;
} {
  const exceedsAdminLimit = adminCount > PRICING.FREE_TEAM_MEMBERS;
  const exceedsFreelancerLimit = freelancerCount > PRICING.FREE_FREELANCERS;
  const isWithinFreeTier = !exceedsAdminLimit && !exceedsFreelancerLimit;
  
  const billableAdmins = exceedsAdminLimit ? adminCount : 0;
  const billableFreelancers = exceedsFreelancerLimit ? freelancerCount : 0;
  
  const adminMonthlyTotal = billableAdmins * PRICING.TEAM_MEMBER_MONTHLY;
  const freelancerMonthlyTotal = billableFreelancers * PRICING.FREELANCER_MONTHLY;
  
  const adminAnnualTotal = billableAdmins * PRICING.TEAM_MEMBER_ANNUAL;
  const freelancerAnnualTotal = billableFreelancers * PRICING.FREELANCER_ANNUAL;
  
  return {
    adminCount,
    freelancerCount,
    billableAdmins,
    billableFreelancers,
    isWithinFreeTier,
    exceedsAdminLimit,
    exceedsFreelancerLimit,
    adminPrice: planType === 'annual' ? PRICING.TEAM_MEMBER_ANNUAL : PRICING.TEAM_MEMBER_MONTHLY,
    freelancerPrice: planType === 'annual' ? PRICING.FREELANCER_ANNUAL : PRICING.FREELANCER_MONTHLY,
    totalMonthly: adminMonthlyTotal + freelancerMonthlyTotal,
    totalAnnual: adminAnnualTotal + freelancerAnnualTotal,
  };
}


export function getBillingSummary(
  adminCount: number,
  freelancerCount: number,
  planType: 'monthly' | 'annual' = 'monthly'
): string {
  const billing = calculateBilling(adminCount, freelancerCount, planType);
  
  if (billing.isWithinFreeTier) {
    return 'Free tier - No charge';
  }
  
  const parts: string[] = [];
  
  if (billing.exceedsAdminLimit) {
    parts.push(`${billing.adminCount} team members × $${billing.adminPrice}`);
  }
  
  if (billing.exceedsFreelancerLimit) {
    parts.push(`${billing.freelancerCount} freelancers × $${billing.freelancerPrice}`);
  }
  
  const total = planType === 'annual' ? billing.totalAnnual : billing.totalMonthly;
  const period = planType === 'annual' ? '/year' : '/month';
  
  return `${parts.join(' + ')} = $${total}${period}`;
}
