/**
 * Shares one paid scrape between identical searches.
 *
 * Each Bright Data search is a paid snapshot that can run for minutes. Before
 * this, a second request for the same query while the first was still
 * running (a double tap, a retry after the 25 s mock fallback, two users)
 * started another snapshot. This wraps the fetch so that:
 *   - concurrent calls for the same normalized query share one promise, and
 *   - a non-empty result is reused for `ttlMs` (per server instance).
 * Failures and empty results are not cached, so the next call tries again.
 * No Next.js imports, so plain Node can unit-test it.
 */

export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface CoalescerOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

export function createSearchCoalescer<T>(
  fetcher: (query: string) => Promise<T[]>,
  { ttlMs = 10 * 60_000, maxEntries = 200, now = Date.now }: CoalescerOptions = {},
) {
  const inFlight = new Map<string, Promise<T[]>>();
  const cache = new Map<string, { at: number; value: T[] }>();

  function cached(key: string): T[] | undefined {
    const hit = cache.get(key);
    if (!hit) return undefined;
    if (now() - hit.at > ttlMs) {
      cache.delete(key);
      return undefined;
    }
    return hit.value;
  }

  function remember(key: string, value: T[]) {
    cache.delete(key); // re-insert so Map order tracks recency
    cache.set(key, { at: now(), value });
    while (cache.size > maxEntries) {
      const oldest = cache.keys().next().value as string;
      cache.delete(oldest);
    }
  }

  return {
    /** Returns the cached result if fresh, otherwise joins or starts a fetch. */
    get(query: string): Promise<T[]> {
      const key = normalizeQuery(query);
      const hit = cached(key);
      if (hit) return Promise.resolve(hit);
      const running = inFlight.get(key);
      if (running) return running;
      const p = fetcher(query)
        .then((value) => {
          if (value.length > 0) remember(key, value);
          return value;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, p);
      return p;
    },
    /** True if a fetch for this query is running now. */
    isPending(query: string): boolean {
      return inFlight.has(normalizeQuery(query));
    },
    stats() {
      return { inFlight: inFlight.size, cached: cache.size };
    },
  };
}
