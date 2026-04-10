export type PlanInterval = "monthly" | "annual";

export interface ProPlanPrice {
  priceId: string;
  interval: PlanInterval;
  amount: number;
  label: string;
}

export interface StorageTierPrice {
  priceId: string;
  tier: string;
  label: string;
  tbCount: number;
  monthlyPrice: number;
}

export interface TokenPackPrice {
  priceId: string;
  pack: string;
  tokenCount: number;
  label: string;
  price: number;
}

// kloudboard PRO subscription — per-seat pricing
// NOTE: .env must contain price_ IDs (not prod_ product IDs)
export const PRO_PRICES: Record<PlanInterval, ProPlanPrice> = {
  monthly: {
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRO_MONTHLY_PRICE_ID ?? "",
    interval: "monthly",
    amount: 20,
    label: "$20/seat/month",
  },
  annual: {
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRO_ANNUAL_PRICE_ID ?? "",
    interval: "annual",
    amount: 180,
    label: "$180/seat/year",
  },
};

// Extra storage add-on (monthly subscription, requires PRO)
export const STORAGE_TIER_PRICES: StorageTierPrice[] = [
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_1TB_PRICE_ID ?? "", tier: "1tb", label: "1 TB", tbCount: 1, monthlyPrice: 10 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_2TB_PRICE_ID ?? "", tier: "2tb", label: "2 TB", tbCount: 2, monthlyPrice: 20 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_3TB_PRICE_ID ?? "", tier: "3tb", label: "3 TB", tbCount: 3, monthlyPrice: 30 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_4TB_PRICE_ID ?? "", tier: "4tb", label: "4 TB", tbCount: 4, monthlyPrice: 40 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_5TB_PRICE_ID ?? "", tier: "5tb", label: "5 TB", tbCount: 5, monthlyPrice: 50 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_STORAGE_10TB_PRICE_ID ?? "", tier: "10tb", label: "10 TB", tbCount: 10, monthlyPrice: 100 },
];

// AI token top-ups (one-time purchase, available on any plan)
export const TOKEN_PACK_PRICES: TokenPackPrice[] = [
  { priceId: process.env.NEXT_PUBLIC_STRIPE_TOKENS_10K_PRICE_ID ?? "", pack: "10k", tokenCount: 10_000, label: "10,000", price: 10 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_TOKENS_50K_PRICE_ID ?? "", pack: "50k", tokenCount: 50_000, label: "50,000", price: 50 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_TOKENS_250K_PRICE_ID ?? "", pack: "250k", tokenCount: 250_000, label: "250,000", price: 250 },
  { priceId: process.env.NEXT_PUBLIC_STRIPE_TOKENS_1M_PRICE_ID ?? "", pack: "1m", tokenCount: 1_000_000, label: "1,000,000", price: 1000 },
];

export function getStorageTier(tier: string): StorageTierPrice | undefined {
  return STORAGE_TIER_PRICES.find((t) => t.tier === tier);
}

export function getTokenPack(pack: string): TokenPackPrice | undefined {
  return TOKEN_PACK_PRICES.find((t) => t.pack === pack);
}
