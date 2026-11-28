import { NextResponse } from "next/server";
import {
  computeFamilyBioDosage,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import { SlidingWindowRateLimiter, validateHouseholdInput } from "@/domain/security/guard";
import { executeWithGuard } from "@/lib/apiHandler";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";
import { generateTailoredPlan } from "@/services/genai/orchestrator";

const limiter = new SlidingWindowRateLimiter(20, 60_000);

export async function POST(request: Request): Promise<NextResponse> {
  return executeWithGuard(request, limiter, async () => {
    const startMs = performance.now();
    const rawBody: unknown = await request.json();
    const validatedInput = validateHouseholdInput(rawBody);

    const telemetry = await getEnvironmentalTelemetry(validatedInput.location);
    const hourlyCurve = simulate24HourTwin(telemetry, validatedInput);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, validatedInput);
    const planResult = await generateTailoredPlan(telemetry, validatedInput);

    const latencyMs = Math.round((performance.now() - startMs) * 10) / 10;

    return NextResponse.json({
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
    });
  });
}
