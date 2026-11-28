import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { SlidingWindowRateLimiter } from "@/domain/security/guard";

const MAX_PAYLOAD_BYTES = 5_000_000;

/**
 * Extracts a normalized client identifier from reverse-proxy forwarding headers.
 */
export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]!.trim();
    if (first) {
      return first.slice(0, 64);
    }
  }
  return "local-client";
}

/**
 * Builds a structured JSON error response with consistent HTTP status codes.
 */
export function jsonError(
  message: string,
  status: number,
  extraHeaders?: Record<string, string>
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status,
      ...(extraHeaders ? { headers: extraHeaders } : {})
    }
  );
}

/**
 * Wraps a Next.js Route Handler with CSRF origin checks, payload-size enforcement,
 * sliding-window rate limiting, and standardized Zod/JSON error formatting.
 */
export async function executeWithGuard(
  request: Request,
  limiter: SlidingWindowRateLimiter,
  handler: () => Promise<NextResponse>
): Promise<NextResponse> {
  if (request.method === "POST" && request.headers.get("sec-fetch-site") === "cross-site") {
    return jsonError("Cross-site POST requests are forbidden.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_PAYLOAD_BYTES) {
    return jsonError("Request payload exceeds maximum allowed size.", 413);
  }

  const ip = extractClientIp(request);
  const verdict = limiter.check(ip);
  if (!verdict.allowed) {
    return jsonError(
      `Rate limit exceeded. Retry after ${verdict.retryAfterSec}s.`,
      429,
      { "Retry-After": String(verdict.retryAfterSec) }
    );
  }

  try {
    return await handler();
  } catch (err: unknown) {
    if (err instanceof ZodError) {
      const detail = err.issues.map((i) => i.message).join("; ");
      return jsonError(`Validation failed: ${detail}`, 400);
    }
    if (err instanceof SyntaxError) {
      return jsonError("Malformed JSON request body.", 400);
    }
    return jsonError("Internal server error processing air quality request.", 500);
  }
}
