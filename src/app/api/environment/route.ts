import { NextResponse } from "next/server";
import { sanitizeUserText, SlidingWindowRateLimiter } from "@/domain/security/guard";
import { executeWithGuard, jsonError } from "@/lib/apiHandler";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";

const limiter = new SlidingWindowRateLimiter(30, 60_000);

export async function GET(request: Request): Promise<NextResponse> {
  return executeWithGuard(request, limiter, async () => {
    const { searchParams } = new URL(request.url);
    const rawLocation = searchParams.get("location") ?? "New Delhi";
    const location = sanitizeUserText(rawLocation, 100);

    if (location.length < 2) {
      return jsonError("Location query must contain at least 2 valid characters.", 400);
    }

    const telemetry = await getEnvironmentalTelemetry(location);
    return NextResponse.json({ telemetry });
  });
}
