import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { computeFamilyBioDosage, simulate24HourTwin } from "@/domain/physics/aeroTwin";
import { SlidingWindowRateLimiter, validateHouseholdInput } from "@/domain/security/guard";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";
import { generateTailoredPlan } from "@/services/genai/orchestrator";

const limiter = new SlidingWindowRateLimiter(30, 60_000);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const startTime = performance.now();
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local-client";
  const rateCheck = limiter.check(clientIp);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON request body." }, { status: 400 });
  }

  try {
    const validatedInput = validateHouseholdInput(body);
    const telemetry = await getEnvironmentalTelemetry(validatedInput.location);
    const hourlyCurve = simulate24HourTwin(telemetry, validatedInput);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, validatedInput);
    const planResult = await generateTailoredPlan(telemetry, validatedInput);
    const latencyMs = Math.round((performance.now() - startTime) * 100) / 100;

    return NextResponse.json(
      {
        telemetry,
        hourlyCurve,
        familyDosages,
        interventions: planResult.interventions,
        meta: {
          aiSource: planResult.aiSource,
          telemetrySource: telemetry.source,
          cacheHit: planResult.cacheHit,
          latencyMs
        }
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Invalid household configuration payload.",
          issues: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message
          }))
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Unable to process air quality plan request." },
      { status: 500 }
    );
  }
}
