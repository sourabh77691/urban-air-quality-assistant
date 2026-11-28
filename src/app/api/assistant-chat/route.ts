import { NextResponse } from "next/server";
import { SlidingWindowRateLimiter } from "@/domain/security/guard";
import { executeWithGuard } from "@/lib/apiHandler";
import { askSmogAssistant, AssistantChatRequestSchema } from "@/services/genai/assistantChat";

const limiter = new SlidingWindowRateLimiter(30, 60_000);

export async function POST(request: Request): Promise<NextResponse> {
  return executeWithGuard(request, limiter, async () => {
    const rawBody: unknown = await request.json();
    const parsed = AssistantChatRequestSchema.parse(rawBody);
    const reply = await askSmogAssistant(parsed);
    return NextResponse.json({ reply }, { status: 200 });
  });
}
