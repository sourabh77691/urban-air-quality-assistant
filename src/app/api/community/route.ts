import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { SlidingWindowRateLimiter, sanitizeUserText } from "@/domain/security/guard";
import type { CommunityMicroGridPost } from "@/domain/types";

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

const communityPosts: CommunityMicroGridPost[] = [
  {
    id: "grid-1",
    neighborhood: "Sector 14 / Pitampura North",
    category: "clean_air_shelter",
    title: "HEPA-Filtered Community Library Study & Senior Refuge",
    schedule: "Daily 07:00 – 11:30 & 18:30 – 21:30",
    estimatedCo2SavedKg: 18.4,
    participantsCount: 24
  },
  {
    id: "grid-2",
    neighborhood: "Rajouri – Connaught Place Corridor",
    category: "carpool_pool",
    title: "EV & Filtered-Cabin Morning Commute Pool (4 Seats)",
    schedule: "Weekdays 08:15 Departure",
    estimatedCo2SavedKg: 14.2,
    participantsCount: 9
  },
  {
    id: "grid-3",
    neighborhood: "Green Park Block C",
    category: "bulk_delivery_pool",
    title: "Consolidated Evening Grocery & Pharmacy Drop Slot",
    schedule: "Tue & Fri 15:00 Window",
    estimatedCo2SavedKg: 11.6,
    participantsCount: 31
  }
];

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ posts: communityPosts }, { status: 200 });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local-client";
  const rateCheck = limiter.check(clientIp);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Too many community submissions." },
      { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body." }, { status: 400 });
  }

  try {
    const parsed = CreatePostSchema.parse(body);
    const created: CommunityMicroGridPost = {
      id: `grid-${Date.now()}`,
      neighborhood: parsed.neighborhood,
      category: parsed.category,
      title: parsed.title,
      schedule: parsed.schedule,
      estimatedCo2SavedKg: parsed.estimatedCo2SavedKg,
      participantsCount: 1
    };
    communityPosts.unshift(created);
    return NextResponse.json({ post: created, posts: communityPosts }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Invalid community post payload.",
          issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Unable to publish post." }, { status: 500 });
  }
}
