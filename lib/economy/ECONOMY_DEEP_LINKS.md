# Economy / My Earnings deep links

Use these query parameters on **`/economy`** (and optionally **`/economy/wallet`**, which redirects to `/economy` when `projectId` is present) so notifications and emails open the right project and highlight a payout row.

| Parameter       | Required | Description |
|-----------------|----------|-------------|
| `projectId`     | Yes      | UUID of the project whose economy / wallet data should load. The app switches project context to this id. |
| `payoutLineId`  | No       | UUID of a `payout_lines` row. When present, the UI scrolls to that row and highlights it (admin pending list or freelancer payment history). |

**Example (path-only, used in `notification.link`):**

`/economy?projectId=<uuid>&payoutLineId=<uuid>`

**Implementation:**

- Frontend: `lib/economy/deep-links.ts` (`ECONOMY_DEEP_LINK`, `buildEconomyPath`)
- Backend: `src/economy/economy-deep-link.util.ts` (`buildEconomyPath`, `buildEconomyAbsoluteUrl`)

Keep query names in sync between these files and any email templates that build dashboard URLs.

**Claim URL API (freelancer, `link_sent` rows):**

`GET /api/projects/:projectId/economy/payout-lines/:payoutLineId/claim-url` — returns `{ url: string | null }` for the authenticated freelancer who owns the line.
