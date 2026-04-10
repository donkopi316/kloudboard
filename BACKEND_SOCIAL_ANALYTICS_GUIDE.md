# Backend Implementation Guide: Daily Social Analytics

## Problem

The current stats fetching stores **cumulative lifetime totals** (total subscribers, total views, total revenue) as a single snapshot each time the API is called. `period_start` is never populated — always NULL.

This causes two issues:

1. **Graph shows flat lines or misleading jumps** — instead of "gained 500 subscribers on March 10", the chart shows "had 12,000 total subscribers when we last checked". No daily/weekly trends.
2. **Revenue is one lump sum** — the Economy page divides `estimated_revenue` by 12 to fake monthly entries. There's no actual monthly payout breakdown.

## Goal

Fetch **daily analytics data** from YouTube and Twitter APIs, store each day as a separate row with `period_start` set, so the frontend chart and economy page can show real time-series data.

---

## Database Changes

### No schema changes needed

The existing `social_channel_stats` table already has `period_start` and `period_end` columns. They just need to be populated.

### New index (recommended)

```sql
CREATE INDEX idx_social_channel_stats_period_start
  ON public.social_channel_stats (connection_id, period_start DESC)
  WHERE period_start IS NOT NULL;
```

### Data semantics going forward

| Column              | Meaning                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| `period_start`      | The date this row covers (e.g. `2026-03-22T00:00:00Z` for March 22)             |
| `period_end`        | End of period (same as `period_start` for daily rows, end-of-month for monthly) |
| `fetched_at`        | When the API was called (metadata only, not used for charting)                  |
| `subscribers_count` | **Daily delta** — subscribers gained/lost on this day (not cumulative total)    |
| `total_views`       | **Daily delta** — views on this day                                             |
| `likes_count`       | **Daily delta** — likes on this day                                             |
| `total_watch_hours` | **Daily delta** — watch hours on this day                                       |
| `estimated_revenue` | **Daily delta** — revenue earned on this day                                    |
| `ad_revenue`        | **Daily delta** — ad revenue on this day                                        |

**Important**: The current rows (where `period_start` IS NULL) store **cumulative totals**. New rows (where `period_start` IS NOT NULL) store **daily deltas**. The frontend chart already filters on `period_start IS NOT NULL` when building time-series, so old rows won't interfere.

### Migration for existing data

No migration needed for existing rows. They'll continue to work for the "latest stats" display (channel breakdown card). Only the chart and economy page use time-series data, and they filter on `period_start IS NOT NULL`.

---

## YouTube Analytics API

### Authentication

YouTube Analytics requires the `https://www.googleapis.com/auth/yt-analytics.readonly` scope. Make sure this scope is requested during OAuth. If it's not currently requested, you'll need to add it and re-auth users.

Additionally, for revenue data, you need the `https://www.googleapis.com/auth/yt-analytics-monetary.readonly` scope.

### Endpoint: Daily channel analytics

```
GET https://youtubeanalytics.googleapis.com/v2/reports
```

**Parameters:**

| Parameter    | Value                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| `ids`        | `channel==MINE`                                                                                         |
| `startDate`  | `2025-01-01` (YYYY-MM-DD format)                                                                        |
| `endDate`    | `2026-03-23` (today)                                                                                    |
| `dimensions` | `day`                                                                                                   |
| `metrics`    | `views,subscribersGained,subscribersLost,likes,estimatedRevenue,estimatedAdRevenue,averageViewDuration` |
| `sort`       | `day`                                                                                                   |

**Headers:**

```
Authorization: Bearer {access_token}
```

**Response shape:**

```json
{
  "kind": "youtubeAnalytics#resultTable",
  "columnHeaders": [
    { "name": "day", "dataType": "STRING" },
    { "name": "views", "dataType": "INTEGER" },
    { "name": "subscribersGained", "dataType": "INTEGER" },
    { "name": "subscribersLost", "dataType": "INTEGER" },
    { "name": "likes", "dataType": "INTEGER" },
    { "name": "estimatedRevenue", "dataType": "FLOAT" },
    { "name": "estimatedAdRevenue", "dataType": "FLOAT" },
    { "name": "averageViewDuration", "dataType": "INTEGER" }
  ],
  "rows": [
    ["2026-03-01", 1234, 50, 5, 300, 12.50, 10.20, 245],
    ["2026-03-02", 1567, 62, 3, 410, 15.75, 12.80, 260],
    ...
  ]
}
```

### Mapping YouTube response -> social_channel_stats rows

For each row in `response.rows`:

```typescript
{
  connection_id: connection.id,
  period_start: `${row[0]}T00:00:00Z`,   // "2026-03-01" -> timestamptz
  period_end: `${row[0]}T23:59:59Z`,
  fetched_at: new Date().toISOString(),

  // Daily deltas
  total_views: row[1],                     // views
  subscribers_count: row[2] - row[3],      // subscribersGained - subscribersLost (net)
  likes_count: row[4],                     // likes
  estimated_revenue: row[5],               // estimatedRevenue
  ad_revenue: row[6],                      // estimatedAdRevenue
  total_watch_hours: (row[1] * row[7]) / 3600, // views * avgViewDuration(seconds) / 3600

  // Not available per-day from this endpoint
  total_videos: 0,
  comments_count: 0,
  shares_count: 0,
}
```

### Watch hours calculation note

YouTube Analytics doesn't return `watchTimeMinutes` directly in the daily breakdown. Use `estimatedMinutesWatched` if available, or calculate from `views * averageViewDuration / 3600`. Alternatively, add `estimatedMinutesWatched` to the metrics parameter:

```
metrics=views,subscribersGained,subscribersLost,likes,estimatedRevenue,estimatedAdRevenue,estimatedMinutesWatched
```

Then: `total_watch_hours = estimatedMinutesWatched / 60`

### Revenue scope caveat

`estimatedRevenue` and `estimatedAdRevenue` require the channel to be in the YouTube Partner Program (monetized). For non-monetized channels, these fields return 0. The OAuth scope `yt-analytics-monetary.readonly` must also be granted. If not available, the API returns a 403 for those metrics — handle by retrying without revenue metrics.

### Rate limits

YouTube Analytics API: 200 queries per day per project. Each call can fetch up to 18 months of daily data in one request, so one call per connection per day is enough.

---

## Twitter (X) Analytics API

### Current state

Twitter's free/basic API tiers do **not** provide analytics data. The analytics endpoints require:

- **X Premium API** ($5,000/mo) for full analytics
- Or scraping from the Twitter Analytics dashboard (against ToS)

### What's available on Basic tier ($200/mo)

- `GET /2/users/:id` — returns `public_metrics`: followers, following, tweet count, listed count
- `GET /2/tweets` — returns per-tweet metrics: likes, retweets, replies, impressions, views

### Recommended approach for Twitter

Since daily analytics aren't available through the API at affordable tiers:

1. **Continue storing cumulative snapshots** for Twitter (current approach)
2. **Calculate daily deltas on the backend** by diffing consecutive snapshots:
   ```
   day_N_subscribers = snapshot_N.subscribers_count - snapshot_N-1.subscribers_count
   ```
3. **Store the delta as a daily row** with `period_start` set

This requires fetching Twitter stats **at least daily** via a cron job. The more frequently you fetch, the more accurate the daily breakdown.

### Implementation

```typescript
// Pseudocode for Twitter daily delta calculation
async function processTwitterDailyStats(connection: SocialConnection) {
  // 1. Fetch current cumulative totals from Twitter API
  const currentStats = await fetchTwitterUserMetrics(connection);

  // 2. Get the most recent cumulative snapshot from DB
  const lastSnapshot = await db.query(`
    SELECT * FROM social_channel_stats
    WHERE connection_id = $1 AND period_start IS NULL
    ORDER BY fetched_at DESC LIMIT 1
  `, [connection.id]);

  // 3. Calculate deltas
  const today = new Date().toISOString().slice(0, 10);
  const delta = {
    connection_id: connection.id,
    period_start: `${today}T00:00:00Z`,
    period_end: `${today}T23:59:59Z`,
    fetched_at: new Date().toISOString(),
    subscribers_count: currentStats.followers - (lastSnapshot?.subscribers_count ?? 0),
    total_views: 0, // Not available
    likes_count: 0,  // Would need per-tweet aggregation
    total_watch_hours: 0,
    estimated_revenue: 0, // Not available from Twitter
    ad_revenue: 0,
    total_videos: 0,
    comments_count: 0,
    shares_count: 0,
  };

  // 4. Upsert daily row
  await db.query(`
    INSERT INTO social_channel_stats (connection_id, period_start, period_end, fetched_at, subscribers_count, ...)
    VALUES ($1, $2, $3, $4, $5, ...)
    ON CONFLICT (connection_id, period_start) DO UPDATE SET ...
  `, [delta.connection_id, delta.period_start, ...]);

  // 5. Also update the cumulative snapshot (existing behavior)
  await db.query(`
    INSERT INTO social_channel_stats (connection_id, subscribers_count, total_views, ..., fetched_at)
    VALUES ($1, $2, $3, ..., now())
  `, [connection.id, currentStats.followers, currentStats.totalTweets, ...]);
}
```

### Unique constraint needed for upserts

```sql
ALTER TABLE public.social_channel_stats
  ADD CONSTRAINT uq_social_channel_stats_connection_period
  UNIQUE (connection_id, period_start);
```

This allows `ON CONFLICT` upserts to prevent duplicate daily rows.

---

## Implementation Plan

### Step 1: Add YouTube Analytics scope to OAuth

In the YouTube OAuth flow, add scopes:

```
https://www.googleapis.com/auth/yt-analytics.readonly
https://www.googleapis.com/auth/yt-analytics-monetary.readonly
```

Existing users will need to re-authorize. Consider prompting them on next visit.

### Step 2: Create a daily stats fetching service

```typescript
// services/social-analytics.service.ts

@Injectable()
export class SocialAnalyticsService {
  // Called by cron job daily, or on manual refresh
  async fetchDailyAnalytics(connectionId: string): Promise<void> {
    const connection = await this.getConnection(connectionId);

    // Find the last daily row we have for this connection
    const lastDaily = await this.getLastDailyRow(connectionId);
    const startDate = lastDaily
      ? addDays(new Date(lastDaily.period_start), 1) // day after last stored
      : subMonths(new Date(), 18); // backfill 18 months
    const endDate = subDays(new Date(), 1); // yesterday (today may be incomplete)

    if (startDate > endDate) return; // Already up to date

    switch (connection.platform) {
      case "youtube":
        await this.fetchYouTubeDailyAnalytics(connection, startDate, endDate);
        break;
      case "twitter":
        await this.fetchTwitterDailyDelta(connection);
        break;
    }
  }

  private async fetchYouTubeDailyAnalytics(
    connection: SocialConnection,
    startDate: Date,
    endDate: Date,
  ): Promise<void> {
    const accessToken = await this.refreshTokenIfNeeded(connection);

    const params = new URLSearchParams({
      ids: "channel==MINE",
      startDate: format(startDate, "yyyy-MM-dd"),
      endDate: format(endDate, "yyyy-MM-dd"),
      dimensions: "day",
      metrics:
        "views,subscribersGained,subscribersLost,likes,estimatedMinutesWatched,estimatedRevenue,estimatedAdRevenue",
      sort: "day",
    });

    const response = await fetch(
      `https://youtubeanalytics.googleapis.com/v2/reports?${params}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    if (!response.ok) {
      // If 403 on revenue metrics, retry without them
      if (response.status === 403) {
        return this.fetchYouTubeDailyAnalyticsNoRevenue(
          connection,
          startDate,
          endDate,
        );
      }
      throw new Error(`YouTube Analytics API error: ${response.status}`);
    }

    const data = await response.json();

    // Batch insert all daily rows
    const rows = (data.rows ?? []).map((row: any[]) => ({
      connection_id: connection.id,
      period_start: `${row[0]}T00:00:00Z`,
      period_end: `${row[0]}T23:59:59Z`,
      fetched_at: new Date().toISOString(),
      total_views: row[1],
      subscribers_count: row[2] - row[3], // gained - lost
      likes_count: row[4],
      total_watch_hours: row[5] / 60, // minutes -> hours
      estimated_revenue: row[6] ?? 0,
      ad_revenue: row[7] ?? 0,
      total_videos: 0,
      comments_count: 0,
      shares_count: 0,
    }));

    // Upsert in batches of 100
    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100);
      await this.upsertDailyRows(batch);
    }
  }
}
```

### Step 3: Set up a cron job

Run daily at ~2:00 AM UTC (after YouTube finalizes previous day's analytics):

```typescript
@Cron('0 2 * * *')
async handleDailyAnalyticsFetch() {
  const connections = await this.socialConnectionsRepo.find({
    where: { is_connected: true },
  });

  for (const connection of connections) {
    try {
      await this.socialAnalyticsService.fetchDailyAnalytics(connection.id);
    } catch (error) {
      this.logger.error(`Failed to fetch analytics for ${connection.id}:`, error);
      // Continue with other connections
    }
  }
}
```

### Step 4: Keep existing cumulative snapshot behavior

The current `POST /api/social/stats/{platform}` endpoint should **continue** storing cumulative snapshots (with `period_start = NULL`). These are used for:

- The "Channel Breakdown" card (latest subscriber count, total views)
- Quick stats display

The daily analytics rows are separate and used only for the chart and economy page.

### Step 5: Backfill historical data

On first run (or when a user reconnects), backfill up to 18 months of daily YouTube data. The YouTube Analytics API supports historical queries, so this is one API call.

For Twitter, no backfill is possible — daily deltas start from the first cron run.

---

## Frontend Impact

### Chart (no changes needed)

`platform-analytics-chart.tsx` already:

- Filters stats where `period_start` exists
- Buckets by day/week/month based on time range
- Gap-fills missing periods
- Takes max value per platform per bucket

Once `period_start` is populated with real dates and values are daily deltas, the chart will show proper trends.

### Economy page (minor change needed)

Currently the economy page divides `estimated_revenue / 12` to fake monthly entries. Once daily rows exist, the frontend should instead:

```typescript
// Group daily rows by month and sum estimated_revenue
const monthlyRevenue = dailyStats.reduce(
  (acc, stat) => {
    if (!stat.period_start) return acc;
    const monthKey = stat.period_start.slice(0, 7); // "2026-03"
    acc[monthKey] = (acc[monthKey] ?? 0) + stat.estimated_revenue;
    return acc;
  },
  {} as Record<string, number>,
);
```

This gives real monthly revenue that matches what YouTube Studio shows.

### Channel Breakdown (no changes needed)

The channel breakdown card uses `stats` (latest cumulative snapshot per connection), which is separate from the time-series data. No changes needed.

---

## API Endpoint Summary

| Endpoint                                        | Method | Purpose                                           | Trigger                    |
| ----------------------------------------------- | ------ | ------------------------------------------------- | -------------------------- |
| `/api/social/stats/{platform}`                  | POST   | Fetch cumulative snapshot (existing)              | Manual refresh, on connect |
| `/api/social/analytics/sync`                    | POST   | Trigger daily analytics fetch for all connections | Cron job (daily 2am UTC)   |
| `/api/social/analytics/backfill/{connectionId}` | POST   | Backfill 18mo of daily data for one connection    | On first connect, manual   |

---

## Testing Checklist

- [ ] YouTube daily analytics fetch returns rows with correct `period_start`
- [ ] Backfill for new connection populates 18 months of data
- [ ] Revenue metrics gracefully degrade for non-monetized channels (no 403 crash)
- [ ] Twitter delta calculation produces reasonable daily subscriber changes
- [ ] Cron job runs daily without failures
- [ ] Unique constraint prevents duplicate daily rows on re-fetch
- [ ] Frontend chart shows proper time-series after data is populated
- [ ] Economy page shows real monthly revenue breakdown
- [ ] Old cumulative snapshots (`period_start IS NULL`) still work for channel breakdown card
