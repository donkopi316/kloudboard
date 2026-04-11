# Stripe Backend Implementation Handoff

The frontend is fully wired up and calls these NestJS endpoints. All endpoints require Bearer token auth (Supabase JWT). During beta (`IS_BETA = true`), the frontend guards prevent these calls — but the backend should be ready for when beta ends.

---

## Environment Variables (backend .env)

```bash
STRIPE_SECRET_KEY=sk_live_...          # or sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...        # from Stripe webhook dashboard

# kloudboard PRO (per-seat subscription)
STRIPE_PRO_MONTHLY_PRICE_ID=<price_id from prod_U7Lu56mJakzWef>
STRIPE_PRO_ANNUAL_PRICE_ID=<price_id from prod_U7M0terNrAgeOV>

# Extra Storage (monthly subscription add-on, requires PRO)
STRIPE_STORAGE_1TB_PRICE_ID=price_1T989pQLLa09rvaOWJmGUQcw
STRIPE_STORAGE_2TB_PRICE_ID=price_1T98E2QLLa09rvaOBpVLJ7Zh
STRIPE_STORAGE_3TB_PRICE_ID=price_1T98E1QLLa09rvaOplbr99pp
STRIPE_STORAGE_4TB_PRICE_ID=price_1T98E1QLLa09rvaOLck3Z7lV
STRIPE_STORAGE_5TB_PRICE_ID=price_1T98E1QLLa09rvaOByHODLrc
STRIPE_STORAGE_10TB_PRICE_ID=price_1T98E1QLLa09rvaOHyKyiTQy

# AI Token Top-ups (one-time)
STRIPE_TOKENS_10K_PRICE_ID=price_1T98FLQLLa09rvaOIloscjEg
STRIPE_TOKENS_50K_PRICE_ID=price_1T98JYQLLa09rvaO8ASEYncD
STRIPE_TOKENS_250K_PRICE_ID=price_1T98JYQLLa09rvaOVbxYuxpz
STRIPE_TOKENS_1M_PRICE_ID=price_1T98JYQLLa09rvaOjSXhBSnM
```

---

## Endpoint 1: POST `/api/stripe/create-checkout-session`

Creates a Stripe Checkout session and returns the hosted URL.

### Request body (PRO subscription)
```json
{
  "type": "pro",
  "interval": "monthly" | "annual",
  "workspaceId": "<uuid of the workspace being upgraded>"
}
```

> **Breaking change (per-workspace billing):** Pro is now billed per *workspace*, not
> per user. The frontend always includes `workspaceId` on this call. The backend must:
> 1. Accept `workspaceId` on the DTO (it is currently rejected by `forbidNonWhitelisted`
>    validation, which is the cause of 400 responses).
> 2. Verify the authenticated user is the owner of that workspace (403 otherwise).
> 3. Scope the Stripe subscription to the workspace (store `workspace_id` in
>    subscription metadata, not `user_id`).
> 4. Auto-count billable seats for that workspace (owner + non-guest members), no
>    `seatCount` input needed from the frontend.
> 5. On `customer.subscription.{created,updated,deleted}`, update
>    `projects.plan` (new column, `free | pro | enterprise`) for that workspace id.
> 6. Include `plan` on each project returned from `GET /api/projects` so the sidebar
>    PRO badge and the pricing-page workspace selector can filter correctly.

### Request body (Storage add-on)
```json
{
  "type": "storage",
  "tier": "1tb" | "2tb" | "3tb" | "4tb" | "5tb" | "10tb"
}
```

### Response
```json
{ "url": "https://checkout.stripe.com/c/pay/cs_..." }
```

### Implementation notes

**PRO subscription:**
```typescript
const session = await stripe.checkout.sessions.create({
  customer: stripeCustomerId,       // create customer first if none exists
  mode: 'subscription',
  line_items: [{
    price: interval === 'monthly'
      ? process.env.STRIPE_PRO_MONTHLY_PRICE_ID
      : process.env.STRIPE_PRO_ANNUAL_PRICE_ID,
    quantity: seatCount,            // number of seats
  }],
  success_url: `${frontendUrl}/dashboard?checkout=success`,
  cancel_url: `${frontendUrl}/pricing?checkout=cancelled`,
  subscription_data: {
    metadata: { user_id: userId },
  },
  metadata: { user_id: userId },
});
```

**Storage add-on:**
- Validate the user has an active PRO subscription first (return 403 if not)
- Map `tier` → env var: `STRIPE_STORAGE_${tier.toUpperCase()}_PRICE_ID`
- Use `mode: 'subscription'`
- If user already has a storage subscription, update it instead of creating a new one (use `stripe.subscriptions.update` with the new price)

```typescript
const tierToPriceId: Record<string, string> = {
  '1tb': process.env.STRIPE_STORAGE_1TB_PRICE_ID,
  '2tb': process.env.STRIPE_STORAGE_2TB_PRICE_ID,
  '3tb': process.env.STRIPE_STORAGE_3TB_PRICE_ID,
  '4tb': process.env.STRIPE_STORAGE_4TB_PRICE_ID,
  '5tb': process.env.STRIPE_STORAGE_5TB_PRICE_ID,
  '10tb': process.env.STRIPE_STORAGE_10TB_PRICE_ID,
};

const session = await stripe.checkout.sessions.create({
  customer: stripeCustomerId,
  mode: 'subscription',
  line_items: [{ price: tierToPriceId[tier], quantity: 1 }],
  success_url: `${frontendUrl}/dashboard?checkout=storage-success`,
  cancel_url: `${frontendUrl}/dashboard?checkout=cancelled`,
  metadata: { user_id: userId, type: 'storage', tier },
});
```

---

## Endpoint 2: POST `/api/stripe/create-token-purchase`

Creates a one-time Stripe Checkout session for AI token top-ups. Available on ANY plan (free or PRO).

### Request body
```json
{
  "pack": "10k" | "50k" | "250k" | "1m"
}
```

### Response
```json
{ "url": "https://checkout.stripe.com/c/pay/cs_..." }
```

### Implementation
```typescript
const packToPriceId: Record<string, string> = {
  '10k': process.env.STRIPE_TOKENS_10K_PRICE_ID,
  '50k': process.env.STRIPE_TOKENS_50K_PRICE_ID,
  '250k': process.env.STRIPE_TOKENS_250K_PRICE_ID,
  '1m': process.env.STRIPE_TOKENS_1M_PRICE_ID,
};

const packToTokenCount: Record<string, number> = {
  '10k': 10000,
  '50k': 50000,
  '250k': 250000,
  '1m': 1000000,
};

const session = await stripe.checkout.sessions.create({
  customer: stripeCustomerId,     // create if needed
  mode: 'payment',               // ONE-TIME, not subscription
  line_items: [{ price: packToPriceId[pack], quantity: 1 }],
  success_url: `${frontendUrl}/dashboard?checkout=tokens-success`,
  cancel_url: `${frontendUrl}/dashboard?checkout=cancelled`,
  metadata: {
    user_id: userId,
    type: 'token_topup',
    pack,
    token_count: packToTokenCount[pack].toString(),
  },
});
```

---

## Endpoint 3: POST `/api/stripe/create-portal-session`

Opens the Stripe Customer Portal for subscription management (upgrade, downgrade, cancel, update payment method).

### Request body
```json
{}
```

### Response
```json
{ "url": "https://billing.stripe.com/p/session/..." }
```

### Implementation
```typescript
const session = await stripe.billingPortal.sessions.create({
  customer: stripeCustomerId,
  return_url: `${frontendUrl}/account/billing`,
});
return { url: session.url };
```

**Stripe Dashboard setup required:** Configure the Customer Portal at https://dashboard.stripe.com/settings/billing/portal — enable cancellation, plan switching, and payment method updates.

---

## Webhook: POST `/api/stripe/webhook`

Handles Stripe events to keep the database in sync.

### Verification
```typescript
const sig = request.headers['stripe-signature'];
const event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
```

### Events to handle

| Event | Action |
|---|---|
| `checkout.session.completed` | Check metadata.type: create/update subscription or credit tokens |
| `customer.subscription.created` | Set `subscription_status = 'active'`, `subscription_plan`, `stripe_customer_id` on users table |
| `customer.subscription.updated` | Update `subscription_status`, `subscription_plan`, seat quantity |
| `customer.subscription.deleted` | Set `subscription_status = 'cancelled'`, clear plan fields |
| `invoice.payment_succeeded` | For token top-ups: add tokens to workspace pool |
| `invoice.payment_failed` | Mark subscription as `past_due`, notify user |

### Database updates

**Users table** (Supabase `users`):
```sql
-- Fields already exist:
subscription_status  TEXT    -- 'active', 'past_due', 'cancelled', null
subscription_plan    TEXT    -- 'monthly', 'annual', null
stripe_customer_id   TEXT    -- 'cus_...'
```

**New fields/tables needed:**

```sql
-- On users or workspaces table:
seat_count           INTEGER DEFAULT 0    -- current paid seat quantity
storage_tier         TEXT    DEFAULT null  -- '1tb', '2tb', etc. (null = no add-on)
storage_subscription_id TEXT DEFAULT null  -- Stripe sub ID for storage

-- New table: workspace_ai_tokens
CREATE TABLE workspace_ai_tokens (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES workspaces(id),
  balance       BIGINT NOT NULL DEFAULT 0,    -- current token pool
  total_purchased BIGINT NOT NULL DEFAULT 0,  -- lifetime purchased
  updated_at    TIMESTAMPTZ DEFAULT now()
);

-- New table: ai_token_transactions (audit log)
CREATE TABLE ai_token_transactions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES workspaces(id),
  amount        BIGINT NOT NULL,              -- positive = credit, negative = usage
  type          TEXT NOT NULL,                 -- 'purchase', 'usage', 'pro_monthly_credit'
  description   TEXT,
  stripe_session_id TEXT,                      -- links to Stripe checkout session
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

### Webhook handler pseudocode

```typescript
switch (event.type) {
  case 'checkout.session.completed': {
    const session = event.data.object;
    const userId = session.metadata.user_id;
    const type = session.metadata.type;

    if (type === 'token_topup') {
      const tokenCount = parseInt(session.metadata.token_count);
      // Add tokens to workspace pool
      await addTokensToWorkspace(userId, tokenCount, session.id);
    }
    // PRO and storage subscriptions handled by subscription.created
    break;
  }

  case 'customer.subscription.created':
  case 'customer.subscription.updated': {
    const sub = event.data.object;
    const userId = sub.metadata.user_id;
    const priceId = sub.items.data[0]?.price?.id;

    if (isProPrice(priceId)) {
      await updateUser(userId, {
        subscription_status: sub.status === 'active' ? 'active' : sub.status,
        subscription_plan: sub.items.data[0]?.price?.recurring?.interval === 'year' ? 'annual' : 'monthly',
        stripe_customer_id: sub.customer,
        seat_count: sub.items.data[0]?.quantity ?? 1,
      });
    } else if (isStoragePrice(priceId)) {
      const tier = priceIdToStorageTier(priceId);
      await updateUser(userId, {
        storage_tier: tier,
        storage_subscription_id: sub.id,
      });
    }
    break;
  }

  case 'customer.subscription.deleted': {
    const sub = event.data.object;
    const userId = sub.metadata.user_id;
    const priceId = sub.items.data[0]?.price?.id;

    if (isProPrice(priceId)) {
      await updateUser(userId, {
        subscription_status: 'cancelled',
        subscription_plan: null,
        seat_count: 0,
      });
    } else if (isStoragePrice(priceId)) {
      await updateUser(userId, {
        storage_tier: null,
        storage_subscription_id: null,
      });
    }
    break;
  }

  case 'invoice.payment_failed': {
    const invoice = event.data.object;
    const subId = invoice.subscription;
    // Mark subscription as past_due, send notification
    break;
  }
}
```

---

## Pricing Logic Summary

| Product | Model | When required | Price |
|---|---|---|---|
| **kloudboard PRO** | Per-seat subscription | >5 members OR want extra storage | $20/seat/month or $180/seat/year |
| **Extra Storage** | Monthly subscription | PRO required | $10-$100/month (1-10 TB) |
| **AI Token Top-up** | One-time payment | Any plan | $10-$1,000 (10K-1M tokens) |

**Key rules:**
- Free tier: 5 seats, 3 projects, 10 GB storage, 1,000 AI tokens
- PRO: ALL seats billed (not just overflow beyond 5)
- PRO per-seat perks: +50 GB storage/seat, +10,000 AI tokens/seat/month
- Storage add-on requires active PRO subscription
- Token top-ups available on any plan, added to workspace-level pool
- Guests are always free and don't count toward seat limits

## Seat quantity management

When a workspace adds/removes members, the backend should update the Stripe subscription quantity:

```typescript
// When a member is added to a PRO workspace:
await stripe.subscriptions.update(subscriptionId, {
  items: [{ id: subscriptionItemId, quantity: newSeatCount }],
  proration_behavior: 'create_prorations', // charge proportionally
});

// When a member is removed:
await stripe.subscriptions.update(subscriptionId, {
  items: [{ id: subscriptionItemId, quantity: newSeatCount }],
  proration_behavior: 'create_prorations', // credit back
});
```

---

## Frontend ↔ Backend contract

The frontend calls these exact paths via `apiFetch()` which prepends `NEXT_PUBLIC_BACKEND_URL` (default `http://localhost:5001/api`):

```
POST /api/stripe/create-checkout-session  → { url: string }
POST /api/stripe/create-token-purchase    → { url: string }
POST /api/stripe/create-portal-session    → { url: string }
```

All requests include `Authorization: Bearer <supabase_jwt>` and `Content-Type: application/json` automatically.

Error responses should return `{ message: string }` with appropriate HTTP status codes.
