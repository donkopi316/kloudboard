/**
 * Rejects if the async work does not settle within `ms`. Accepts `PromiseLike` so Supabase
 * `PostgrestFilterBuilder` (thenable) works. Prevents hung queries from blocking React Query.
 */
export function withTimeout<T>(promiseLike: PromiseLike<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`${label}_timeout_after_${ms}ms`)), ms);
    Promise.resolve(promiseLike).then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

/** Default for large `social_channel_stats` reads from the browser Supabase client. */
export const SOCIAL_CHANNEL_STATS_QUERY_TIMEOUT_MS = 25_000;

export const SOCIAL_TIKTOK_VIDEOS_QUERY_TIMEOUT_MS = 20_000;
