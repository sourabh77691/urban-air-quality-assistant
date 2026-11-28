import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeUserText, SlidingWindowRateLimiter } from "@/domain/security/guard";
import { executeWithGuard } from "@/lib/apiHandler";
import { createCommunityPost, listCommunityPosts } from "@/services/community/repository";

const limiter = new SlidingWindowRateLimiter(40, 60_000);

const CreatePostSchema = z.object({
  neighborhood: z
    .string()
    .min(2)
    .max(80)
    .transform((v) => sanitizeUserText(v, 80)),
  category: z.enum(["carpool_pool", "clean_air_shelter", "smog_alert", "bulk_delivery_pool"]),
  title: z
    .string()
    .min(4)
    .max(120)
    .transform((v) => sanitizeUserText(v, 120)),
  schedule: z
    .string()
    .min(3)
    .max(80)
    .transform((v) => sanitizeUserText(v, 80)),
  estimatedCo2SavedKg: z.number().min(0.5).max(500)
});

export async function GET(): Promise<NextResponse> {
  const posts = await listCommunityPosts();
  return NextResponse.json({ posts }, { status: 200 });
}

export async function POST(request: Request): Promise<NextResponse> {
  return executeWithGuard(request, limiter, async () => {
    const rawBody: unknown = await request.json();
    const parsed = CreatePostSchema.parse(rawBody);
    const created = await createCommunityPost(parsed);
    return NextResponse.json(created, { status: 201 });
  });
}
