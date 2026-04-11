import { apiFetch } from "@/lib/api-client";
import type { PlanInterval } from "./prices";

interface CheckoutSessionResponse {
  url: string;
}

async function createSessionAndRedirect(
  endpoint: string,
  body: Record<string, unknown>,
): Promise<string> {
  const res = await apiFetch(endpoint, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: "Checkout failed" }));
    throw new Error(err.message ?? "Checkout failed");
  }
  const data: CheckoutSessionResponse = await res.json();
  window.location.href = data.url;
  return data.url;
}

/** Create Stripe Checkout for PRO subscription (per-seat, backend auto-counts seats) */
export async function createProCheckout(
  interval: PlanInterval,
  workspaceId?: string,
) {
  return createSessionAndRedirect("/api/stripe/create-checkout-session", {
    type: "pro",
    interval,
    ...(workspaceId ? { workspaceId } : {}),
  });
}

/** Create Stripe Checkout for extra storage add-on (requires PRO) */
export async function createStorageCheckout(storageTier: string) {
  return createSessionAndRedirect("/api/stripe/create-checkout-session", {
    type: "storage",
    tier: storageTier,
  });
}

/** Create one-time payment session for AI token top-up (any plan) */
export async function createTokenPurchase(tokenPack: string) {
  return createSessionAndRedirect("/api/stripe/create-token-purchase", {
    pack: tokenPack,
  });
}

/** Open Stripe Customer Portal for managing subscription / cancellation */
export async function openCustomerPortal() {
  return createSessionAndRedirect("/api/stripe/create-portal-session", {});
}
