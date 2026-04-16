# Backend Handoff: Affiliate / Ambassador Endpoints

## Overview
Two endpoints for the kloudboard ambassador program. Uses the FirstPromoter API to manage promoters directly from the kloudboard dashboard — users never need to visit `kloudboard.firstpromoter.com` to sign up.

## Environment Variables Needed

- `FIRSTPROMOTER_API_KEY` — API key from FirstPromoter dashboard (Settings > Integrations > API)
- `FIRSTPROMOTER_ACCOUNT_ID` — Account ID from FirstPromoter dashboard

---

## 1. GET /api/affiliate/me

Returns the authenticated user's promoter status and stats.

```
GET /api/affiliate/me
Authorization: Bearer <access_token>
```

### Implementation

1. Extract the user's email from the JWT/session
2. Call FirstPromoter API:

```
GET https://v2.firstpromoter.com/api/v2/company/promoters?email={user_email}
Headers:
  Authorization: Bearer {FIRSTPROMOTER_API_KEY}
  Account-ID: {FIRSTPROMOTER_ACCOUNT_ID}
```

3. If found, return promoter data. If not found (404 or empty), return `{ "isPromoter": false }`.

### Response: User is a promoter
```json
{
  "isPromoter": true,
  "promoter": {
    "referral_link": "https://app.kloudboard.com?via=username",
    "clicks": 42,
    "signups": 12,
    "customers": 5,
    "commissions_total": 38400,
    "currency": "USD"
  }
}
```

Note: `commissions_total` is in **cents** (e.g. 38400 = $384.00).

### Response: User is not a promoter
```json
{
  "isPromoter": false
}
```

### FirstPromoter API Fields Mapping

From the FP promoter object (v2-first, with v1-compatible fallbacks):
- `referral_link` → `referral_link`
- `clicks_count` (fallback: `visitors_count`) → `clicks`
- `signups_count` (fallback: `leads_count`) → `signups`
- `customers_count` → `customers`
- `commissions_total` (fallbacks: `earnings_balance`, `earnings_total`) → `commissions_total`
- `default_currency` → `currency`

---

## 2. POST /api/affiliate/enroll

Creates the authenticated user as a FirstPromoter promoter. This is the "Become an Ambassador" action — one click, no external signup needed.

```
POST /api/affiliate/enroll
Authorization: Bearer <access_token>
```

No request body needed — the backend uses the authenticated user's profile.

### Implementation

1. Extract user's email, first_name, last_name from JWT/session/user profile
2. Check if already a promoter (call GET promoters?email=... first). If yes, return their existing data.
3. Create the promoter via FirstPromoter API:

```
POST https://v2.firstpromoter.com/api/v2/company/promoters
Headers:
  Authorization: Bearer {FIRSTPROMOTER_API_KEY}
  Account-ID: {FIRSTPROMOTER_ACCOUNT_ID}
  Content-Type: application/json
Body:
{
  "email": "user@example.com",
  "first_name": "Kristoffer",
  "last_name": "Solgren",
  "campaign_id": "<default_campaign_id>"
}
```

4. FirstPromoter automatically sends the new promoter a welcome email with their portal login credentials.
5. Return the new promoter data.

### Response: Success
```json
{
  "promoter": {
    "referral_link": "https://app.kloudboard.com?via=kristoffer45",
    "clicks": 0,
    "signups": 0,
    "customers": 0,
    "commissions_total": 0,
    "currency": "USD"
  }
}
```

### Response: Error
```json
{
  "error": "Failed to create promoter"
}
```
Status 500.

### Notes
- `campaign_id` is optional — if omitted, FP uses the default campaign
- The FP API returns the full promoter object on creation, including `referral_link`
- If the email already exists as a promoter, FP returns a 422 — handle this by fetching and returning existing data instead

---

## Caching

Cache `GET /api/affiliate/me` for 5-10 minutes per user to avoid hitting FP rate limits on every dashboard load. Invalidate after `POST /api/affiliate/enroll`.

## Error Handling

- FP API unreachable → `GET /me` returns `{ "isPromoter": false }`, `POST /enroll` returns 500
- FP API 401 → log error, check API key config
- FP API 422 on create (already exists) → fetch existing promoter and return it

## Implementation Notes

- Use FirstPromoter v2 company endpoints for affiliate status:
  - `GET https://v2.firstpromoter.com/api/v2/company/promoters?email={user_email}`
  - `POST https://v2.firstpromoter.com/api/v2/company/promoters`
- Required headers:
  - `Authorization: Bearer {FIRSTPROMOTER_API_KEY}`
  - `Account-ID: {FIRSTPROMOTER_ACCOUNT_ID}`
- Payload shape can vary (e.g., `{ data: [...] }`, `{ promoters: [...] }`, or direct object), so parsing should support all common wrappers before mapping fields.
