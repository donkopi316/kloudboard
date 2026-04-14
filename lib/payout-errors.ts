/**
 * User-facing copy for economy payout toasts (matches backend-friendly messages and legacy errors).
 */
export const TITLE_PAYMENT_FAILED = "Couldn't send payment";
export const TITLE_APPROVE_PAYOUT_FAILED = "Couldn't approve payout";
export const TITLE_APPROVE_PAYOUTS_FAILED = "Couldn't approve payouts";
export const TITLE_DENY_FAILED = "Couldn't update payout";
export const TITLE_SIGN_IN = "Sign in required";
export const MSG_SIGN_IN_PAYOUT = "Please sign in and try again.";

export function describePayoutFailure(raw: string | undefined, fallback: string): string {
  const m = (raw ?? "").trim();
  if (!m) return fallback;
  if (/wallet balance is insufficient/i.test(m) && /funding_source|funding source/i.test(m)) {
    return (
      "There is not enough money in your payout account for this amount. " +
      "Add funds in your Dots dashboard, or set up bank (ACH) funding there so payouts can pull from your bank when the balance is low."
    );
  }
  if (/wallet balance is insufficient/i.test(m)) {
    return (
      "There is not enough money in your payout account for this amount. " +
      "Add funds in your Dots dashboard, then try again."
    );
  }
  return m.replace(/^Dots (create payout link|send payout|get payout link) failed \(\d+\):\s*/i, "").trim() || fallback;
}
