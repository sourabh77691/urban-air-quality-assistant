import { NextRequest, NextResponse } from "next/server";
import { SlidingWindowRateLimiter, sanitizeUserText } from "@/domain/security/guard";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";

const limiter = new SlidingWindowRateLimiter(60, 60_000);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local-client";
  const rateCheck = limiter.check(clientIp);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please retry shortly." },
      { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
    );
  }

  const rawLocation = request.nextUrl.searchParams.get("location") ?? "New Delhi";
  const location = sanitizeUserText(rawLocation, 100);
  if (location.length < 2) {
    return NextResponse.json(
      { error: "Location query must contain at least 2 valid characters." },
      { status: 400 }
    );
  }

  const telemetry = await getEnvironmentalTelemetry(location);
  return NextResponse.json({ telemetry }, { status: 200 });
}
