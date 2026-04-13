# Backend Handoff: 20% Referral Discount for Affiliate Signups

## Overview
Users who sign up via an affiliate referral link get 20% off their first 3 months of any paid subscription. This is configured via Stripe coupons and applied automatically at checkout.

## Stripe Setup (one-time)

### 1. Create the Stripe Coupon
In Stripe Dashboard (or via API):

```
POST https://api.stripe.com/v1/coupons
  id: "REFERRAL_20_3MO"
  percent_off: 20
  duration: "repeating"
  duration_in_months: 3
  name: "Referral Discount - 20% off 3 months"
```

This coupon can be reused across all referred customers.

### 2. Configure in FirstPromoter
In FirstPromoter dashboard → Campaigns → kloudboard Affiliate Program → Rewards:
- Under "FOR YOUR REFERRALS", the 20% discount for 3 months is already showing
- Make sure it's linked to the Stripe coupon `REFERRAL_20_3MO`
- FirstPromoter can auto-apply coupons via the Stripe integration, OR you can apply it manually at checkout (see below)

## Backend Implementation

### Option A: FirstPromoter auto-applies coupon (preferred)
If you've connected FirstPromoter to Stripe (via FP dashboard → Integrations → Stripe), FP can automatically apply the coupon to referred customers when they subscribe. No backend code needed — FP handles it.

**Verify this is working by:**
1. Creating a test referral link
2. Signing up as a new user via that link
3. Subscribing — the 20% discount should auto-apply at Stripe Checkout

### Option B: Manual coupon application at checkout
If FP auto-apply isn't working, apply the coupon in your `POST /api/stripe/create-checkout-session` endpoint:

1. Check if the user was referred by looking up their email in FirstPromoter:
   ```
   GET https://v2.firstpromoter.com/api/v2/company/leads?email={user_email}
   ```
   If found, they were referred.

2. When creating the Stripe Checkout Session, add the coupon:
   ```typescript
   const session = await stripe.checkout.sessions.create({
     // ... existing params
     discounts: isReferred ? [{ coupon: "REFERRAL_20_3MO" }] : undefined,
     // Note: discounts and allow_promotion_codes are mutually exclusive
   });
   ```

3. This applies the 20% discount automatically — the user sees it on the Stripe Checkout page.

### Environment Variables
- `STRIPE_REFERRAL_COUPON_ID` — defaults to `"REFERRAL_20_3MO"`, the Stripe coupon ID to apply for referred users

## Frontend Behavior (already implemented)

- When a user lands on `/login?via=xxx`, a banner shows: "You've been referred! Sign up to get 20% off your first 3 months."
- `localStorage.setItem("kloudboard_referred", "true")` is set so the referred status persists through signup
- The discount is applied server-side at checkout — the frontend doesn't need to pass a coupon code

## Testing Checklist

1. Create Stripe coupon `REFERRAL_20_3MO` in test mode
2. Visit `kloudboard.com?via=testcode` → should redirect to `app.kloudboard.com/login?via=testcode`
3. Verify the referral banner shows on the login page
4. Sign up as a new user
5. Go to pricing → subscribe
6. On the Stripe Checkout page, verify the 20% discount is applied
7. Check FirstPromoter dashboard — the referral and conversion should both show
