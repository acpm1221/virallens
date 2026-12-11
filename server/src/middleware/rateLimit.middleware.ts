import { NextFunction, Request, Response } from "express";

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface AuthRateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  maxByIp: number;
  maxByTarget?: number;
  extractTargets?: (req: Request) => string[];
}

const getClientIp = (req: Request): string => {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || "unknown";
};

export const createAuthRateLimiter = (options: AuthRateLimitOptions) => {
  const buckets = new Map<string, RateBucket>();

  const consumeKey = (
    key: string,
    maxRequests: number,
    now: number
  ): { allowed: boolean; retryAfterSeconds: number } => {
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((existing.resetAt - now) / 1000)
        ),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.DISABLE_RATE_LIMIT === "true") {
      next();
      return;
    }

    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const ip = getClientIp(req);
    const ipResult = consumeKey(
      `${options.keyPrefix}:ip:${ip}`,
      options.maxByIp,
      now
    );

    if (!ipResult.allowed) {
      res.setHeader("Retry-After", String(ipResult.retryAfterSeconds));
      res.status(429).json({
        success: false,
        message: "Too many authentication attempts. Please try again shortly.",
        retryAfterSeconds: ipResult.retryAfterSeconds,
      });
      return;
    }

    if (options.maxByTarget && options.extractTargets) {
      const targets = options.extractTargets(req);
      for (const target of targets) {
        if (!target) continue;
        const targetResult = consumeKey(
          `${options.keyPrefix}:target:${target}`,
          options.maxByTarget,
          now
        );
        if (!targetResult.allowed) {
          res.setHeader("Retry-After", String(targetResult.retryAfterSeconds));
          res.status(429).json({
            success: false,
            message:
              "Too many requests for this account or destination. Please try again shortly.",
            retryAfterSeconds: targetResult.retryAfterSeconds,
          });
          return;
        }
      }
    }

    next();
  };
};
