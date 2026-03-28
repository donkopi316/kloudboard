/**
 * Preset payment methods shared by income and expense modals. Missing names are
 * inserted into `payment_sources` when the user opens a form so pickers are useful out of the box.
 */
export const DEFAULT_PAYMENT_METHOD_NAMES: readonly string[] = [
  "Cash",
  "Debit card",
  "Credit card",
  "Bank transfer",
  "ACH / wire",
  "Apple Pay",
  "Google Pay",
  "PayPal",
  "Venmo",
  "Wise",
  "Revolut",
  "Company card",
  "Invoice / Net terms",
  "Check",
  "Buy now, pay later",
  "Cryptocurrency",
  "Other",
];
