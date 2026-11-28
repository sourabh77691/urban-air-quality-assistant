import { NextResponse } from "next/server";
import { SlidingWindowRateLimiter, VisionAuditRequestSchema } from "@/domain/security/guard";
import { executeWithGuard } from "@/lib/apiHandler";
import { runMultimodalVisionAudit } from "@/services/genai/orchestrator";

const limiter = new SlidingWindowRateLimiter(15, 60_000);

export async function POST(request: Request): Promise<NextResponse> {
  return executeWithGuard(request, limiter, async () => {
    const rawBody: unknown = await request.json();
    const parsed = VisionAuditRequestSchema.parse(rawBody);

    const audit = await runMultimodalVisionAudit({
      imageBase64: parsed.imageBase64,
      mimeType: parsed.mimeType,
      ...(parsed.contextNote ? { contextNote: parsed.contextNote } : {})
    });

    return NextResponse.json({
      result: audit.result,
      cacheHit: audit.cacheHit
    });
  });
}
