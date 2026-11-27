import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { SlidingWindowRateLimiter, VisionAuditRequestSchema } from "@/domain/security/guard";
import { runMultimodalVisionAudit } from "@/services/genai/orchestrator";

const limiter = new SlidingWindowRateLimiter(20, 60_000);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local-client";
  const rateCheck = limiter.check(clientIp);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Vision audit rate limit exceeded." },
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
    const parsed = VisionAuditRequestSchema.parse(body);
    const audit = await runMultimodalVisionAudit({
      imageBase64: parsed.imageBase64,
      mimeType: parsed.mimeType,
      contextNote: parsed.contextNote
    });
    return NextResponse.json(audit, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Invalid vision audit request.",
          issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Vision audit failed." }, { status: 500 });
  }
}
