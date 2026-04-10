<wizard-report>
# PostHog post-wizard report

The wizard has completed a deep integration of PostHog analytics into kloudboard. PostHog is initialized via `instrumentation-client.ts` (the correct approach for Next.js 16 / 15.3+), with a reverse proxy through `/ingest` for ad-blocker bypass. The existing `PostHogProvider` was refactored to remove the duplicate `posthog.init` call while retaining React context and automatic page view tracking. A server-side PostHog client (`lib/posthog-server.ts`) was added for API route tracking. Users are identified on sign-in and sign-up, and reset on sign-out.

| Event | Description | File |
|---|---|---|
| `user_signed_up` | User completes email sign-up or receives confirmation email | `components/auth/auth-form.tsx` |
| `user_signed_in` | User successfully signs in with email and password | `components/auth/auth-form.tsx` |
| `google_sign_in_clicked` | User clicks "Continue with Google" | `components/auth/auth-form.tsx` |
| `user_signed_out` | User signs out of the app | `contexts/auth-context.tsx` |
| `project_created` | User successfully creates a new project | `components/dashboard/create-project-dialog.tsx`, `components/onboarding/onboarding-modal-refactored.tsx` |
| `onboarding_completed` | User finishes the first-project onboarding flow | `components/onboarding/onboarding-modal-refactored.tsx` |
| `member_invited` | User sends a team/guest invitation | `components/team/invite-member-dialog.tsx` |
| `upgrade_plan_clicked` | User clicks to upgrade from the billing page | `app/(dashboard)/account/billing/page.tsx` |
| `billing_portal_opened` | User opens the Stripe customer portal | `app/(dashboard)/account/billing/page.tsx` |
| `cancel_subscription_clicked` | User clicks "Cancel Subscription" | `app/(dashboard)/account/billing/page.tsx` |
| `checkout_started` | User initiates Stripe checkout on the pricing page | `app/pricing/page.tsx` |
| `invitation_accepted` | Server-side: user accepts a workspace invitation | `app/api/invitations/[token]/accept/route.ts` |

## Next steps

We've built some insights and a dashboard for you to keep an eye on user behavior, based on the events we just instrumented:

- **Dashboard**: https://eu.posthog.com/project/154345/dashboard/606446
- **Sign-ups & Sign-ins (last 30 days)**: https://eu.posthog.com/project/154345/insights/FuAGJIkD
- **Sign-up → Onboarding → First Project (activation funnel)**: https://eu.posthog.com/project/154345/insights/jRyBwsaV
- **Sign-up → Checkout → Invitation accepted (revenue funnel)**: https://eu.posthog.com/project/154345/insights/otUS9haT
- **Member invitations by role type**: https://eu.posthog.com/project/154345/insights/gXZ1Mrjt
- **Checkout started vs cancellations (weekly)**: https://eu.posthog.com/project/154345/insights/KFAmnync

### Agent skill

We've left an agent skill folder in your project at `.claude/skills/integration-nextjs-app-router/`. You can use this context for further agent development when using Claude Code. This will help ensure the model provides the most up-to-date approaches for integrating PostHog.

</wizard-report>
