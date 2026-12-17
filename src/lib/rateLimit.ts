/**
 * Small fixed-window rate limiter for API routes.
 *
 * Counts requests per key (usually the client's IP) inside a window and says
 * when the next request is allowed. State lives in memory, so on serverless
 * it is per instance: a best-effort guard against one client burning paid
 * Bright Data snapshots or LiveKit tokens, not a hard global quota.
 */

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSec: number };

export type RateLimiterOptions = {
  /** Requests allowed per key in one window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Most keys kept at once; expired keys go first, then the oldest. */
  maxKeys?: number;
  /** Clock, for tests. */
  now?: () => number;
};

export type RateLimiter = {
  check(key: string): RateLimitResult;
  size(): number;
};

export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 5000,
  now = Date.now,
}: RateLimiterOptions): RateLimiter {
  if (!(limit >= 1) || !(windowMs > 0)) {
    throw new Error('limit must be >= 1 and windowMs > 0');
  }
  const windows = new Map<string, { start: number; count: number }>();

  function evict(t: number) {
    for (const [key, w] of windows) {
      if (t - w.start >= windowMs) windows.delete(key);
    }
    // Still full: drop the oldest entries (Map keeps insertion order).
    while (windows.size >= maxKeys) {
      const oldest = windows.keys().next().value;
      if (oldest === undefined) break;
      windows.delete(oldest);
    }
  }

  return {
    check(key: string): RateLimitResult {
      const t = now();
      let w = windows.get(key);
      if (!w || t - w.start >= windowMs) {
        if (w) windows.delete(key);
        else if (windows.size >= maxKeys) evict(t);
        w = { start: t, count: 0 };
        windows.set(key, w);
      }
      if (w.count >= limit) {
        const retryAfterSec = Math.max(1, Math.ceil((w.start + windowMs - t) / 1000));
        return { ok: false, retryAfterSec };
      }
      w.count++;
      return { ok: true, remaining: limit - w.count };
    },
    size: () => windows.size,
  };
}

/**
 * The client's address as the platform reports it. On Vercel the first
 * x-forwarded-for entry is the real client; anything unparseable shares one
 * "unknown" bucket rather than skipping the limit.
 */
export function clientKey(headers: Pick<Headers, 'get'>): string {
  const forwarded = headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  if (first) return first.slice(0, 64);
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return 'unknown';
}
