import { NextRequest } from "next/server";

type RateLimitEntry = {
  count: number;
  windowStart: number;
};

export type RateLimitResult = {
  allowed: boolean;
  retryAfter: number;
};

export function createRateLimiter(
  maxRequests = 10,
  windowMs = 60_000
): (key: string, now?: number) => RateLimitResult {
  const entries = new Map<string, RateLimitEntry>();
  let lastCleanup = Date.now();

  return (key: string, now = Date.now()) => {
    if (now - lastCleanup >= windowMs) {
      for (const [entryKey, entry] of entries) {
        if (now - entry.windowStart >= windowMs) {
          entries.delete(entryKey);
        }
      }
      lastCleanup = now;
    }

    const entry = entries.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      entries.set(key, { count: 1, windowStart: now });
      return { allowed: true, retryAfter: 0 };
    }

    if (entry.count >= maxRequests) {
      const retryAfter = Math.max(
        1,
        Math.ceil((entry.windowStart + windowMs - now) / 1000)
      );
      return { allowed: false, retryAfter };
    }

    entry.count += 1;
    return { allowed: true, retryAfter: 0 };
  };
}

export function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwardedFor || request.headers.get("x-real-ip")?.trim() || "unknown";
}

// This limiter is per-instance and in-memory.
const limiter = createRateLimiter();

export function rateLimit(request: NextRequest): RateLimitResult {
  return limiter(getClientIp(request));
}
